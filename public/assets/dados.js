// Camada de dados do Chamados TI, ligada ao Supabase.
// Quem vê e muda o quê é decidido pelas regras do banco (RLS): aqui só pedimos os dados.

import { CONFIG } from './config.js';

export const sb = window.supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.chave, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'chamados-ti-sessao' },
  realtime: { params: { eventsPerSecond: 10 } },
});

function falhou(error) {
  if (!error) return;
  const msg = error.message || String(error);
  throw new Error(msg);
}

// ---------- login ----------

export function emailDoUsuario(usuario) {
  const u = String(usuario || '').trim().toLowerCase();
  return u.includes('@') ? u : `${u}@${CONFIG.dominioLogin}`;
}

export async function entrar(usuario, senha) {
  const { error } = await sb.auth.signInWithPassword({ email: emailDoUsuario(usuario), password: senha });
  if (error) {
    if (/invalid login/i.test(error.message)) throw new Error('Usuário ou senha incorretos.');
    falhou(error);
  }
}

export async function sair() { await sb.auth.signOut(); }

export async function sessaoAtual() {
  const { data } = await sb.auth.getSession();
  return data.session;
}

export async function trocarSenha(nova) {
  const { error } = await sb.auth.updateUser({ password: nova });
  if (error) {
    if (/should be different/i.test(error.message)) throw new Error('A nova senha precisa ser diferente da atual.');
    falhou(error);
  }
  const { error: e2 } = await sb.rpc('senha_trocada');
  falhou(e2);
}

// ---------- cadastros ----------

export async function carregarBase(userId) {
  const [eu, pessoas, categorias, setores, empresas, prazos] = await Promise.all([
    sb.from('perfis').select('*').eq('user_id', userId).maybeSingle(),
    sb.from('perfis').select('id,nome,email,cargo,perfil,setor_id,empresa_id,ativo,trocar_senha').order('nome'),
    sb.from('categorias').select('*').eq('ativa', true).order('ordem'),
    sb.from('setores').select('*').order('nome'),
    sb.from('empresas').select('*').order('nome'),
    sb.from('prazos').select('*'),
  ]);
  for (const r of [eu, pessoas, categorias, setores, empresas, prazos]) falhou(r.error);
  if (!eu.data) throw new Error('Seu login não está ligado a um cadastro ativo. Fale com a TI.');
  return {
    eu: eu.data, pessoas: pessoas.data, categorias: categorias.data,
    setores: setores.data, empresas: empresas.data, prazos: prazos.data,
  };
}

export async function atualizarPessoa(id, campos) {
  const { error } = await sb.from('perfis').update(campos).eq('id', id);
  falhou(error);
}

// ---------- chamados ----------

export async function listarChamados() {
  const { data, error } = await sb.from('chamados').select('*').order('atualizado_em', { ascending: false }).limit(1000);
  falhou(error);
  return data;
}

export async function contarNaoLidas(meuId) {
  const { data, error } = await sb.from('mensagens').select('chamado_id').is('lida_em', null).neq('autor_id', meuId).limit(2000);
  falhou(error);
  const m = new Map();
  for (const r of data) m.set(r.chamado_id, (m.get(r.chamado_id) || 0) + 1);
  return m;
}

export async function abrirChamado(campos) {
  const { data, error } = await sb.from('chamados').insert(campos).select('*').single();
  falhou(error);
  return data;
}

export async function atualizarChamado(id, campos) {
  const { data, error } = await sb.from('chamados').update(campos).eq('id', id).select('*').single();
  falhou(error);
  return data;
}

export async function conversaDoChamado(id) {
  const [m, e, a] = await Promise.all([
    sb.from('mensagens').select('*').eq('chamado_id', id).order('criada_em'),
    sb.from('eventos').select('*').eq('chamado_id', id).order('criado_em'),
    sb.from('anexos').select('*').eq('chamado_id', id).order('criado_em'),
  ]);
  for (const r of [m, e, a]) falhou(r.error);
  return { mensagens: m.data, eventos: e.data, anexos: a.data };
}

export async function marcarLidas(id) {
  const { error } = await sb.rpc('marcar_lidas', { p_chamado: id });
  falhou(error);
}

function nomeSeguro(nome) {
  return String(nome || 'arquivo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(-80);
}

export async function enviarAnexos(chamadoId, mensagemId, autorId, arquivos) {
  const feitos = [];
  for (const f of arquivos) {
    if (f.size > CONFIG.anexoMaxBytes) throw new Error(`${f.name} passa de 10 MB.`);
    const caminho = `${chamadoId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${nomeSeguro(f.name)}`;
    const up = await sb.storage.from('anexos').upload(caminho, f, { contentType: f.type || 'application/octet-stream' });
    falhou(up.error);
    const { data, error } = await sb.from('anexos').insert({
      chamado_id: chamadoId, mensagem_id: mensagemId, caminho, nome: f.name, tamanho: f.size, tipo: f.type, criado_por: autorId,
    }).select('*').single();
    falhou(error);
    feitos.push(data);
  }
  return feitos;
}

export async function enviarMensagem(chamadoId, autorId, texto, interna, arquivos = []) {
  const corpo = String(texto || '').trim() || (arquivos.length ? (arquivos.length > 1 ? 'Arquivos enviados' : 'Arquivo enviado') : '');
  if (!corpo) return null;
  const { data, error } = await sb.from('mensagens').insert({ chamado_id: chamadoId, autor_id: autorId, texto: corpo, interna: !!interna }).select('*').single();
  falhou(error);
  const anexos = arquivos.length ? await enviarAnexos(chamadoId, data.id, autorId, arquivos) : [];
  return { mensagem: data, anexos };
}

export async function linkDoAnexo(caminho) {
  const { data, error } = await sb.storage.from('anexos').createSignedUrl(caminho, 3600);
  falhou(error);
  return data.signedUrl;
}

// ---------- aprovação e compras ----------

export async function decidirAprovacao(id, aprovar, motivo = null) {
  const { error } = await sb.rpc('decidir_aprovacao', { p_chamado: id, p_aprovar: aprovar, p_motivo: motivo });
  falhou(error);
}

export async function marcarCompra(id) {
  const { error } = await sb.rpc('marcar_compra', { p_chamado: id });
  falhou(error);
}

export async function recarregarChamado(id) {
  const { data, error } = await sb.from('chamados').select('*').eq('id', id).maybeSingle();
  falhou(error);
  return data;
}

// ---------- notificações no celular ----------

export async function chavePushPublica() {
  const { data, error } = await sb.rpc('chave_push_publica');
  falhou(error);
  return data;
}

export async function salvarInscricao(perfilId, inscricao) {
  const j = inscricao.toJSON();
  const linha = { perfil_id: perfilId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, dispositivo: navigator.userAgent.slice(0, 160) };
  const { data: ja } = await sb.from('inscricoes_push').select('id').eq('endpoint', j.endpoint).maybeSingle();
  if (ja) return;
  const { error } = await sb.from('inscricoes_push').insert(linha);
  falhou(error);
}

// ---------- senhas (só TI) ----------

export async function gerarSenha(perfilId) {
  const { data, error } = await sb.functions.invoke('gerar-senha', { body: { perfil_id: perfilId } });
  if (error) {
    let msg = error.message;
    try { const b = await error.context.json(); if (b?.erro) msg = b.erro; } catch { /* mantém */ }
    throw new Error(msg);
  }
  if (data?.erro) throw new Error(data.erro);
  return data;
}

// ---------- tempo real ----------

export function ouvirMudancas({ chamado, mensagem, evento, anexo }) {
  const canal = sb.channel('chamados-ti')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chamados' }, (p) => chamado && chamado(p))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, (p) => mensagem && mensagem(p.new))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mensagens' }, (p) => mensagem && mensagem(p.new, true))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'eventos' }, (p) => evento && evento(p.new))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'anexos' }, (p) => anexo && anexo(p.new))
    .subscribe();
  return () => sb.removeChannel(canal);
}
