// Escalare Chamados: telas do funcionário, do líder, da diretoria e da TI.
// O mesmo código roda no .exe (Electron) e no celular do técnico (navegador).

import * as D from './dados.js';
import * as A from './animacoes.js';
import { esc, iniciais, primeiroNome, nomeCurto, quando, hora, duracao, STATUS, PRIORIDADE, ATIVOS, prazo, aviso, ICONE, iconeCategoria, curva } from './ui.js';

const raiz = document.getElementById('raiz');
const desktop = window.chamadosDesktop || null;
const TI = ['tecnico', 'dev', 'admin'];

const E = {
  eu: null, pessoas: [], categorias: [], setores: [], empresas: [],
  chamados: [], naoLidas: new Map(),
  visao: null, filtro: 'abertos', busca: '',
  sel: null, conversa: null, rascunho: '', arquivos: [], interna: false,
  pararEscuta: null,
};

const ehTI = () => TI.includes(E.eu?.perfil);
const ehDiretoria = () => ['diretoria', 'secretaria'].includes(E.eu?.perfil);
const ehLider = () => E.eu?.perfil === 'lider';
const pessoa = (id) => E.pessoas.find((p) => p.id === id);
const setor = (id) => E.setores.find((s) => s.id === id)?.nome || '';
const empresa = (id) => E.empresas.find((s) => s.id === id)?.nome || '';
const categoria = (id) => E.categorias.find((c) => c.id === id);
const chamado = (id) => E.chamados.find((c) => c.id === id);
const podeAprovar = (c) => c.aprovacao === 'pendente' && c.solicitante_id !== E.eu.id && ATIVOS.includes(c.status)
  && (ehDiretoria() || (ehLider() && c.setor_id === E.eu.setor_id));
const compraPendente = (c) => c.compra && c.aprovacao === 'aprovado' && !c.compra_feita_em && !['cancelado'].includes(c.status);
const podeComprar = () => ['secretaria', 'tecnico', 'admin', 'diretoria'].includes(E.eu?.perfil);
function seloStatus(c) {
  if (c.aprovacao === 'pendente' && ATIVOS.includes(c.status)) return '<span class="selo aguardando">Aguardando aprovação</span>';
  if (c.aprovacao === 'recusado') return '<span class="selo cancelado">Recusado</span>';
  if (c.status === 'aguardando' && c.solicitante_id === E.eu.id) return '<span class="selo aguardando">Esperando você</span>';
  return `<span class="selo ${c.status}">${STATUS[c.status]}</span>`;
}
const totalNaoLidas = () => [...E.naoLidas.values()].reduce((a, b) => a + b, 0);

// ---------------- início ----------------

async function iniciar() {
  A.montarFundo();
  A.abertura(ehTI() ? 'Área da TI' : 'Escritório SP');
  const s = await D.sessaoAtual();
  if (!s) return telaLogin();
  try {
    Object.assign(E, await D.carregarBase(s.user.id));
  } catch (e) {
    await D.sair();
    return telaLogin(e.message);
  }
  if (E.eu.trocar_senha) return telaTrocarSenha();
  await abrirApp();
}

async function abrirApp() {
  A.carregando(true);
  try { [E.chamados, E.naoLidas] = await Promise.all([D.listarChamados(), D.contarNaoLidas(E.eu.id)]); }
  finally { A.carregando(false); }
  E.visao = E.visao || (ehTI() ? 'fila' : 'inicio');
  if (E.pararEscuta) E.pararEscuta();
  E.pararEscuta = D.ouvirMudancas({ chamado: aoMudarChamado, mensagem: aoChegarMensagem, evento: aoChegarEvento, anexo: aoChegarAnexo });
  if (desktop && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  if (podePush() && Notification.permission === 'granted') assinarPush(true);
  montar();
  lerEndereco();
  if (!E.relogio) E.relogio = setInterval(() => { if (E.visao === 'fila') desenharPrincipal(); }, 60000);
}

// ---------------- notificações no celular ----------------

const podePush = () => !desktop && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:';
const pushDispensado = () => { try { return localStorage.getItem('push-dispensado') === '1'; } catch { return false; } };

function urlB64(b) {
  const pad = '='.repeat((4 - (b.length % 4)) % 4);
  const raw = atob((b + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function assinarPush(silencioso = false) {
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const chave = await D.chavePushPublica();
      if (!chave) throw new Error('Notificações ainda não configuradas.');
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(chave) });
    }
    await D.salvarInscricao(E.eu.id, sub);
    E.pushAtivo = true;
    if (!silencioso) aviso('Notificações ativadas neste aparelho.');
  } catch (e) {
    if (!silencioso) aviso(`Não deu para ativar as notificações: ${e.message}`, 'erro');
  }
  desenharPrincipal();
}

async function ativarPush(botao) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { aviso('As notificações foram bloqueadas. Libere nas configurações do celular.', 'erro'); return; }
  await assinarPush();
  if (botao) A.explodir(botao);
}

function faixaPush() {
  if (!podePush() || E.pushAtivo || pushDispensado()) return '';
  const ios = /iphone|ipad/i.test(navigator.userAgent);
  const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const texto = ios && !instalado
    ? 'No iPhone, as notificações só funcionam com o app na tela inicial: toque em compartilhar e depois em Adicionar à Tela de Início.'
    : 'Receba um aviso no celular quando chegar chamado ou mensagem, mesmo com o app fechado.';
  return `<section class="cartao faixa-push"><div style="flex:1"><b>Ativar notificações neste aparelho</b><div class="fraco" style="font-size:13px;margin-top:2px">${texto}</div></div>
    ${ios && !instalado ? '' : '<button class="btn prim redondo peq" data-acao="push">Ativar</button>'}<button class="btn redondo peq" data-acao="push-depois" style="background:transparent">Depois</button></section>`;
}

// ---------------- login ----------------

function telaLogin(erro = '') {
  raiz.innerHTML = `
  <main class="login">
    <form class="vidro" id="f-login" novalidate>
      <div class="marca"><i><img src="assets/escalare-simbolo.png" alt=""></i><div><b>ESCALARE CHAMADOS</b><span class="fraco">Escritório SP</span></div></div>
      <h1 class="titulo-grande">Entrar</h1>
      <label class="campo"><span>Usuário</span><input name="u" autocomplete="username" placeholder="nome.sobrenome" required autofocus></label>
      <label class="campo"><span>Senha</span><input name="s" type="password" autocomplete="current-password" required></label>
      <div class="erro-txt" role="alert">${esc(erro)}</div>
      <button class="btn prim">Entrar</button>
      <p class="fraco" style="margin:0">Esqueceu a senha? Fale com a TI.</p>
      <div class="assina"><img src="assets/escalare-logo.png" alt="Escalare Gestão Empresarial"></div>
    </form>
  </main>`;
  const f = document.getElementById('f-login');
  Array.from(f.children).forEach((c, i) => c.style.setProperty('--i', i));
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const b = f.querySelector('button'); b.disabled = true;
    f.querySelector('.erro-txt').textContent = '';
    try { await D.entrar(f.u.value, f.s.value); await iniciar(); }
    catch (e) { f.querySelector('.erro-txt').textContent = e.message; b.disabled = false; A.tremer(f); }
  };
}

function telaTrocarSenha() {
  raiz.innerHTML = `
  <main class="login">
    <form class="vidro" id="f-senha" novalidate>
      <div class="marca"><i><img src="assets/escalare-simbolo.png" alt=""></i><div><b>ESCALARE CHAMADOS</b><span class="fraco">Primeiro acesso</span></div></div>
      <h1 class="titulo-grande">Olá, ${esc(primeiroNome(E.eu.nome))}</h1>
      <p style="margin:0;color:var(--muted);font-size:14px">Crie a sua senha. A senha provisória que você recebeu deixa de valer.</p>
      <label class="campo"><span>Nova senha (mínimo 8 caracteres)</span><input name="a" type="password" autocomplete="new-password" minlength="8" required autofocus></label>
      <label class="campo"><span>Repita a nova senha</span><input name="b" type="password" autocomplete="new-password" minlength="8" required></label>
      <div class="erro-txt" role="alert"></div>
      <button class="btn prim">Salvar e entrar</button>
    </form>
  </main>`;
  const f = document.getElementById('f-senha');
  Array.from(f.children).forEach((c, i) => c.style.setProperty('--i', i));
  const err = f.querySelector('.erro-txt');
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    if (f.a.value.length < 8) { err.textContent = 'Use pelo menos 8 caracteres.'; A.tremer(f); return; }
    if (f.a.value !== f.b.value) { err.textContent = 'As duas senhas estão diferentes.'; A.tremer(f); return; }
    const b = f.querySelector('button'); b.disabled = true;
    try { await D.trocarSenha(f.a.value); E.eu.trocar_senha = false; A.explodir(b); aviso('Senha criada.'); await abrirApp(); }
    catch (e) { err.textContent = e.message; b.disabled = false; A.tremer(f); }
  };
}

// ---------------- estrutura ----------------

function itensMenu() {
  if (ehTI()) {
    const itens = [
      { id: 'fila', nome: 'Fila', icone: ICONE.lista, cont: E.chamados.filter((c) => ATIVOS.includes(c.status)).length },
      { id: 'conversas', nome: 'Conversas', icone: ICONE.conversa, cont: totalNaoLidas(), destaque: true },
      { id: 'painel', nome: 'Painel', icone: ICONE.grafico },
      { id: 'compras', nome: 'Compras', icone: ICONE.sacola, cont: E.chamados.filter(compraPendente).length },
      { id: 'inicio', nome: 'Meus chamados', icone: ICONE.casa },
    ];
    if (E.eu.perfil !== 'dev') itens.push({ id: 'pessoas', nome: 'Pessoas', icone: ICONE.pessoas });
    return itens;
  }
  const itens = [{ id: 'inicio', nome: 'Início', icone: ICONE.casa, cont: totalNaoLidas(), destaque: true }];
  if (ehLider() || ehDiretoria()) itens.push({ id: 'aprovacoes', nome: 'Aprovações', icone: ICONE.aprovar, cont: E.chamados.filter(podeAprovar).length, destaque: true });
  if (E.eu.perfil === 'secretaria') itens.push({ id: 'compras', nome: 'Compras', icone: ICONE.sacola, cont: E.chamados.filter(compraPendente).length, destaque: true });
  if (ehLider()) itens.push({ id: 'equipe', nome: `Chamados do ${setor(E.eu.setor_id)}`, icone: ICONE.grade });
  if (ehDiretoria()) { itens.push({ id: 'equipe', nome: 'Todos os chamados', icone: ICONE.grade }); itens.push({ id: 'painel', nome: 'Painel', icone: ICONE.grafico }); }
  return itens;
}

function montar() {
  raiz.innerHTML = `
  <div class="app">
    <nav class="menu vidro" aria-label="Menu"></nav>
    <main class="principal vidro" id="principal" tabindex="-1"></main>
    <aside class="lateral vidro" id="lateral" hidden></aside>
  </div>
  <nav class="barra" aria-label="Navegação"></nav>`;
  desenharMenu();
  desenharPrincipal(true);
}

function desenharMenu() {
  const m = raiz.querySelector('.menu'); if (!m) return;
  const topoAntes = m.querySelector('.indicador')?.style.top;
  const contAntes = new Map([...m.querySelectorAll('.nav[data-ir]')].map((n) => [n.dataset.ir, Number(n.querySelector('.cont')?.textContent || 0)]));
  m.innerHTML = `<span class="indicador" style="${topoAntes ? `top:${topoAntes}` : 'opacity:0'}"></span>
    <div class="marca"><i><img src="assets/escalare-simbolo.png" alt=""></i><div><b>ESCALARE CHAMADOS</b><span class="fraco">${ehTI() ? 'Área da TI' : 'Escritório SP'}</span></div></div>
    ${itensMenu().map((i) => `<button class="nav" data-ir="${i.id}" ${E.visao === i.id ? 'aria-current="page"' : ''}>${i.icone}<span>${esc(i.nome)}</span>${i.cont ? `<span class="cont">${i.cont}</span>` : ''}</button>`).join('')}
    <button class="nav" data-acao="novo">${ICONE.mais}<span>Novo chamado</span></button>
    <div class="eu"><span class="avatar">${esc(iniciais(E.eu.nome))}</span><div style="flex:1"><div style="font-size:14px;font-weight:600">${esc(nomeCurto(E.eu.nome))}</div><div class="fraco">${esc(setor(E.eu.setor_id))}</div></div>
      <button class="btn icone redondo" data-acao="sair" aria-label="Sair" title="Sair" style="background:transparent">${ICONE.sair}</button></div>`;
  const b = raiz.querySelector('.barra');
  const itens = itensMenu().slice(0, 2);
  b.innerHTML = `
    ${itens.map((i) => `<button data-ir="${i.id}" aria-label="${esc(i.nome)}" ${E.visao === i.id ? 'aria-current="page"' : ''}>${i.icone}${i.cont && i.destaque ? '<span class="ponto"></span>' : ''}</button>`).join('')}
    <button data-acao="novo" aria-label="Novo chamado"><span class="mais">${ICONE.mais}</span></button>
    ${ehTI() ? `<button data-ir="painel" aria-label="Painel" ${E.visao === 'painel' ? 'aria-current="page"' : ''}>${ICONE.grafico}</button>` : `<button data-ir="inicio" aria-label="Meus chamados">${ICONE.lista}</button>`}
    <button data-acao="sair" aria-label="Sair">${ICONE.sair}</button>`;
  if (desktop?.contador) desktop.contador(totalNaoLidas());
  for (const n of m.querySelectorAll('.nav[data-ir]')) {
    const agora = Number(n.querySelector('.cont')?.textContent || 0);
    if (contAntes.size && agora > (contAntes.get(n.dataset.ir) || 0)) A.pular(n.querySelector('.cont'));
  }
  requestAnimationFrame(() => A.moverIndicador(m));
}

function irPara(v) {
  if (E.visao === v) return;
  E.visao = v; E.filtro = v === 'fila' ? 'todos' : (v === 'compras' ? 'pendentes' : 'abertos'); E.busca = '';
  desenharMenu();
  const p = document.getElementById('principal');
  A.trocarTela(p, () => { desenharPrincipal(); p.scrollTo(0, 0); });
}

// ---------------- telas principais ----------------

function desenharPrincipal(animar = false) {
  const p = document.getElementById('principal'); if (!p) return;
  const foco = document.activeElement?.id;
  const t = { inicio: telaInicio, equipe: telaEquipe, fila: telaFila, conversas: telaConversas, painel: telaPainel, pessoas: telaPessoas, aprovacoes: telaAprovacoes, compras: telaCompras }[E.visao] || telaInicio;
  p.innerHTML = faixaPush() + t();
  if (foco === 'busca') { const b = document.getElementById('busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  if (animar) A.animar(p);
}

function cabecalho(titulo, texto, direita = '') {
  return `<header class="cabecalho"><div><div style="font-size:14px;color:var(--muted);font-weight:500">${esc(titulo)}</div>
    <h1 class="titulo-grande" style="margin-top:10px">Olá,<br>${esc(primeiroNome(E.eu.nome))}</h1>
    ${texto ? `<p>${esc(texto)}</p>` : ''}</div>${direita}</header>`;
}

function pilulas(opcoes) {
  return `<div class="pilulas" role="group" aria-label="Filtro">${opcoes.map(([id, nome]) => `<button class="pilula" data-filtro="${id}" aria-pressed="${E.filtro === id}">${esc(nome)}</button>`).join('')}</div>`;
}

function filtrar(lista) {
  const f = E.filtro; const eu = E.eu.id;
  let r = lista;
  if (f === 'abertos') r = r.filter((c) => ATIVOS.includes(c.status) || c.status === 'resolvido');
  else if (f === 'resolvidos') r = r.filter((c) => ['resolvido', 'fechado'].includes(c.status));
  else if (f === 'atrasados') r = r.filter((c) => prazo(c).estado === 'atrasado');
  else if (f === 'sem') r = r.filter((c) => ATIVOS.includes(c.status) && !c.tecnico_id);
  else if (f === 'meus') r = r.filter((c) => c.tecnico_id === eu && ATIVOS.includes(c.status));
  else if (f === 'msg') r = r.filter((c) => E.naoLidas.get(c.id));
  else if (f === 'ativos') r = r.filter((c) => ATIVOS.includes(c.status));
  if (E.busca) {
    const b = E.busca.toLowerCase();
    r = r.filter((c) => `${c.id} ${c.titulo} ${pessoa(c.solicitante_id)?.nome || ''} ${setor(c.setor_id)}`.toLowerCase().includes(b));
  }
  return r;
}

function linhaChamado(c) {
  const n = E.naoLidas.get(c.id);
  const pz = prazo(c);
  const tec = c.tecnico_id ? nomeCurto(pessoa(c.tecnico_id)?.nome) : 'Aguardando a TI';
  return `<button class="linha-ch" data-abrir="${c.id}" ${E.sel === c.id ? 'aria-current="true"' : ''}>
    <span class="tit"><span class="fraco">#${c.id} · ${esc(categoria(c.categoria_id)?.nome || 'Sem categoria').toUpperCase()}</span><b>${esc(c.titulo)}</b></span>
    ${seloStatus(c)}
    ${c.compra && c.aprovacao === 'aprovado' ? `<span class="selo ${c.compra_feita_em ? 'resolvido' : 'aguardando'}">${c.compra_feita_em ? 'Compra feita' : 'Compra pendente'}</span>` : ''}
    ${ATIVOS.includes(c.status) && c.aprovacao !== 'pendente' ? `<span class="fraco">${esc(tec)}${pz.estado !== 'fim' ? ` · <span class="${pz.classe}">${esc(pz.texto)}</span>` : ''}</span>` : ''}
    ${c.status === 'resolvido' && c.solicitante_id === E.eu.id && !c.nota ? '<span class="fraco" style="color:var(--azul-txt);font-weight:600">Avaliar</span>' : ''}
    ${n ? `<span class="selo nova">${n} ${n > 1 ? 'novas' : 'nova'}</span>` : ''}
  </button>`;
}

function telaInicio() {
  const meus = E.chamados.filter((c) => c.solicitante_id === E.eu.id);
  const abertos = meus.filter((c) => ATIVOS.includes(c.status)).length;
  const esperando = meus.filter((c) => c.status === 'aguardando').length;
  const texto = `${setor(E.eu.setor_id)} · ${empresa(E.eu.empresa_id)}. ${abertos ? `Você tem ${abertos} ${abertos > 1 ? 'chamados' : 'chamado'} em aberto` : 'Nenhum chamado em aberto'}${esperando ? ` e ${esperando} esperando sua resposta` : ''}.`;
  const lista = filtrar(meus);
  return `${cabecalho('Dashboard', texto)}
    <section aria-label="Abrir chamado" class="blocos">
      <button class="bloco destaque" data-acao="novo">${G_MAIS}<b>Novo chamado</b><small>descreva o problema</small></button>
      ${E.categorias.map((c) => `<button class="bloco" data-nova-cat="${c.id}">${iconeCategoria(c.nome)}<b>${esc(c.nome)}</b><small>${esc((c.exemplos || '').split(',').slice(0, 2).join(','))}</small></button>`).join('')}
    </section>
    ${pilulas([['abertos', 'Em aberto'], ['resolvidos', 'Resolvidos'], ['todos', 'Todos']])}
    <section class="lista" aria-label="Meus chamados">${lista.length ? lista.map(linhaChamado).join('') : '<div class="vazio cartao">Nenhum chamado aqui.</div>'}</section>`;
}
const G_MAIS = '<svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>';

function telaEquipe() {
  const todos = E.chamados.filter((c) => c.solicitante_id !== E.eu.id || ehDiretoria());
  const lista = filtrar(todos);
  const titulo = ehDiretoria() ? 'Todos os chamados' : `Chamados do ${setor(E.eu.setor_id)}`;
  return `<header class="cabecalho"><div><div style="font-size:14px;color:var(--muted);font-weight:500">${esc(titulo)}</div>
      <h1 class="titulo-grande" style="margin-top:10px">${todos.filter((c) => ATIVOS.includes(c.status)).length} em aberto</h1></div>
      ${campoBusca()}</header>
    ${pilulas([['abertos', 'Em aberto'], ['atrasados', 'Atrasados'], ['resolvidos', 'Resolvidos'], ['todos', 'Todos']])}
    ${tabela(lista, false)}`;
}

function campoBusca() {
  return `<label style="flex:0 1 280px"><span class="so-leitor">Buscar</span><input id="busca" type="search" value="${esc(E.busca)}" placeholder="Buscar chamado ou pessoa" style="width:100%;height:46px;padding:0 18px;border-radius:999px;border:0;background:#fff;box-shadow:var(--sombra);outline:none"></label>`;
}

const celular = () => window.matchMedia('(max-width: 760px)').matches;
window.matchMedia('(max-width: 760px)').addEventListener('change', () => desenharPrincipal());

function tabela(lista, comAcao) {
  if (!lista.length) return '<div class="vazio cartao">Nenhum chamado aqui.</div>';
  if (celular()) return `<section class="lista">${lista.map(linhaChamado).join('')}</section>`;
  return `<section class="cartao tabela-caixa"><table><thead><tr><th>Chamado</th><th>Solicitante</th><th>Categoria</th><th>Prazo</th><th>Status</th><th><span class="so-leitor">Ações</span></th></tr></thead><tbody>
    ${lista.map((c) => {
      const pz = prazo(c); const sol = pessoa(c.solicitante_id); const n = E.naoLidas.get(c.id);
      return `<tr data-abrir="${c.id}" ${E.sel === c.id ? 'aria-current="true"' : ''}>
        <td><div class="fraco">#${c.id} · ${esc(PRIORIDADE[c.prioridade])}</div><b style="font-weight:700">${esc(c.titulo)}</b></td>
        <td>${esc(nomeCurto(sol?.nome))}<div class="fraco">${esc(setor(c.setor_id))}</div></td>
        <td>${esc(categoria(c.categoria_id)?.nome || '—')}</td>
        <td><span class="${pz.classe}">${esc(pz.texto)}</span></td>
        <td>${seloStatus(c)}</td>
        <td>${n ? `<span class="selo nova">${n} ${n > 1 ? 'novas' : 'nova'}</span>` : (comAcao && !c.tecnico_id && ATIVOS.includes(c.status) && c.aprovacao !== 'pendente' ? `<button class="btn suave redondo peq" data-assumir="${c.id}">Assumir</button>` : (c.tecnico_id ? `<span class="fraco">${esc(primeiroNome(pessoa(c.tecnico_id)?.nome))}</span>` : ''))}</td>
      </tr>`;
    }).join('')}</tbody></table></section>`;
}

function medidorPrazo() {
  const ativos = E.chamados.filter((c) => ATIVOS.includes(c.status));
  const ok = ativos.filter((c) => ['ok', 'pausa'].includes(prazo(c).estado)).length;
  const risco = ativos.length - ok;
  const pct = ativos.length ? Math.round((ok / ativos.length) * 100) : 100;
  const circ = 2 * Math.PI * 64;
  return `<div class="cartao medidor"><div class="cap">No prazo agora</div>
    <div class="anel"><svg role="img" aria-label="${pct}% dos chamados abertos no prazo" width="150" height="150" viewBox="0 0 150 150"><defs><linearGradient id="anel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00CB79"/><stop offset="1" stop-color="#0086B8"/></linearGradient></defs><circle cx="75" cy="75" r="64" fill="none" stroke="#E6EFF2" stroke-width="7"/><circle class="progresso-anel" cx="75" cy="75" r="64" fill="none" stroke="url(#anel)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(circ * pct / 100).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 75 75)"/></svg><div class="centro"><span data-conta="${pct}" data-sufixo="%">${pct}%</span></div></div>
    <div class="fraco" style="text-align:center">${ok} no prazo · ${risco} em risco ou atrasados</div></div>`;
}

function graficoSemana() {
  const NOMES = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
  const dias = [6, 5, 4, 3, 2, 1, 0].map((n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d; });
  const cont = dias.map((d) => E.chamados.filter((c) => new Date(c.aberto_em).toDateString() === d.toDateString()).length);
  const total = cont.reduce((a, b) => a + b, 0); const max = Math.max(4, ...cont);
  const pts = cont.map((v, i) => [Math.round(i * 400 / 6), Math.round(130 - (v / max) * 110)]);
  const linha = curva(pts);
  return `<div class="cartao semana"><div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-size:30px;font-weight:700" data-conta="${total}">${total}</div><div class="cap">Chamados em 7 dias</div></div>
    <div class="fraco">abertos nos últimos 7 dias, incluindo hoje</div>
    <svg role="img" aria-label="Chamados por dia: ${cont.join(', ')}" viewBox="0 0 400 140" preserveAspectRatio="none" style="width:100%;height:140px;margin-top:8px"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0086B8"/><stop offset="1" stop-color="#00CB79" stop-opacity=".45"/></linearGradient><clipPath id="revela-area"><rect class="revela" x="0" y="0" width="400" height="140"/></clipPath></defs>
    <g clip-path="url(#revela-area)"><path d="${linha} L400 140 L0 140 Z" fill="url(#area)"/><path d="${linha}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/></g>
    <circle class="ponto-grafico" cx="${pts[6][0] - 4}" cy="${pts[6][1]}" r="5" fill="#0086B8" stroke="#fff" stroke-width="2.5"/></svg>
    <div class="dias">${dias.map((d, i) => `<span>${NOMES[d.getDay()]} ${cont[i]}</span>`).join('')}</div></div>`;
}

function telaFila() {
  const ativos = E.chamados.filter((c) => ATIVOS.includes(c.status));
  const atrasados = ativos.filter((c) => prazo(c).estado === 'atrasado').length;
  const sem = ativos.filter((c) => !c.tecnico_id).length;
  const lista = filtrar(E.chamados.filter((c) => E.filtro === 'todos' ? ATIVOS.includes(c.status) : true))
    .sort((a, b) => new Date(a.prazo_solucao) - new Date(b.prazo_solucao));
  const texto = `${ativos.length} ${ativos.length === 1 ? 'chamado aberto' : 'chamados abertos'}${atrasados ? `, ${atrasados} atrasado${atrasados > 1 ? 's' : ''}` : ''}${sem ? ` e ${sem} sem responsável` : ''}.`;
  return `${cabecalho('Dashboard', texto, campoBusca())}
    <div class="numeros">${medidorPrazo()}${graficoSemana()}</div>
    ${pilulas([['todos', `Todos · ${ativos.length}`], ['atrasados', `Atrasados · ${atrasados}`], ['sem', `Sem responsável · ${sem}`], ['meus', 'Meus'], ['msg', 'Com mensagem nova'], ['resolvidos', 'Resolvidos']])}
    ${tabela(lista, true)}`;
}

function telaAprovacoes() {
  const pend = E.chamados.filter(podeAprovar).sort((a, b) => new Date(a.aberto_em) - new Date(b.aberto_em));
  const decididos = E.chamados.filter((c) => c.aprovador_id === E.eu.id && c.solicitante_id !== E.eu.id)
    .sort((a, b) => new Date(b.aprovado_em) - new Date(a.aprovado_em)).slice(0, 10);
  const quem = ehDiretoria() ? 'dos setores sem líder e de todo o escritório' : `do ${setor(E.eu.setor_id)}`;
  return `<header class="cabecalho"><div><div style="font-size:14px;color:var(--muted);font-weight:500">Aprovações</div>
    <h1 class="titulo-grande" style="margin-top:10px">${pend.length} ${pend.length === 1 ? 'pedido' : 'pedidos'}</h1>
    <p>Pedidos de acesso, programa e equipamento ${esc(quem)}. A TI só começa depois da sua aprovação.</p></div></header>
    <section class="lista">${pend.length ? pend.map(linhaAprovacao).join('') : '<div class="vazio cartao">Nenhum pedido esperando você.</div>'}</section>
    ${decididos.length ? `<div class="cap" style="margin-top:8px">Decididos por você</div><section class="lista">${decididos.map(linhaChamado).join('')}</section>` : ''}`;
}

function linhaAprovacao(c) {
  const sol = pessoa(c.solicitante_id);
  return `<div class="cartao aprovacao-cartao" data-abrir="${c.id}" role="button" tabindex="0">
    <div style="flex:1 1 260px"><span class="fraco">#${c.id} · ${esc(nomeCurto(sol?.nome))} · ${esc(setor(c.setor_id))} · ${quando(c.aberto_em)}</span>
      <b style="display:block;font-size:16px;margin-top:2px">${esc(c.titulo)}</b>
      ${c.descricao ? `<div class="fraco" style="font-size:13px;margin-top:4px">${esc(c.descricao.slice(0, 160))}</div>` : ''}
      ${c.compra ? '<span class="selo aguardando" style="margin-top:8px">Envolve compra</span>' : ''}</div>
    <div class="acoes" style="margin:0"><button class="btn verde redondo peq" data-aprovar="${c.id}">Aprovar</button><button class="btn redondo peq" data-recusar="${c.id}">Recusar</button></div>
  </div>`;
}

function telaCompras() {
  const todas = E.chamados.filter((c) => c.compra && c.aprovacao === 'aprovado');
  const lista = (E.filtro === 'feitas' ? todas.filter((c) => c.compra_feita_em) : todas.filter(compraPendente))
    .sort((a, b) => new Date(b.aprovado_em) - new Date(a.aprovado_em));
  const pend = todas.filter(compraPendente).length;
  return `<header class="cabecalho"><div><div style="font-size:14px;color:var(--muted);font-weight:500">Compras</div>
    <h1 class="titulo-grande" style="margin-top:10px">${pend} para fazer</h1>
    <p>Pedidos aprovados que precisam de compra. Quando comprar, marque "Compra feita" no chamado.</p></div></header>
    ${pilulas([['pendentes', `Para fazer · ${pend}`], ['feitas', 'Feitas']])}
    <section class="lista">${lista.length ? lista.map(linhaChamado).join('') : '<div class="vazio cartao">Nada por aqui.</div>'}</section>`;
}

function telaConversas() {
  const lista = E.chamados.filter((c) => E.naoLidas.get(c.id) || (ATIVOS.includes(c.status) && c.tecnico_id === E.eu.id))
    .sort((a, b) => (E.naoLidas.get(b.id) || 0) - (E.naoLidas.get(a.id) || 0) || new Date(b.atualizado_em) - new Date(a.atualizado_em));
  return `<header class="cabecalho"><div><div style="font-size:14px;color:var(--muted);font-weight:500">Conversas</div>
    <h1 class="titulo-grande" style="margin-top:10px">${totalNaoLidas()} ${totalNaoLidas() === 1 ? 'mensagem nova' : 'mensagens novas'}</h1>
    <p>Chamados com mensagem não lida e os que estão com você.</p></div></header>
    <section class="lista">${lista.length ? lista.map(linhaChamado).join('') : '<div class="vazio cartao">Nada por aqui.</div>'}</section>`;
}

function telaPainel() {
  const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0, 0, 0, 0);
  const doMes = E.chamados.filter((c) => new Date(c.aberto_em) >= inicioMes);
  const resolvidos = doMes.filter((c) => c.resolvido_em);
  const resp = doMes.filter((c) => c.primeira_resposta_em).map((c) => new Date(c.primeira_resposta_em) - new Date(c.aberto_em));
  const media = resp.length ? resp.reduce((a, b) => a + b, 0) / resp.length : null;
  const notas = doMes.filter((c) => c.nota).map((c) => c.nota);
  const notaMedia = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1).replace('.', ',') : '—';
  const noPrazo = resolvidos.filter((c) => new Date(c.resolvido_em) <= new Date(c.prazo_solucao)).length;
  const barras = (titulo, grupos) => {
    const max = Math.max(1, ...grupos.map((g) => g[1]));
    return `<section class="cartao" style="padding:20px"><div class="cap" style="margin-bottom:12px">${esc(titulo)}</div>
      ${grupos.length ? grupos.map(([n, v]) => `<div style="display:flex;align-items:center;gap:10px;margin:8px 0"><span style="flex:0 0 170px;font-size:13px">${esc(n)}</span><span style="flex:1;height:10px;border-radius:9px;background:var(--campo)"><span class="barra-cheia" style="--i:${grupos.findIndex((g) => g[0] === n)};display:block;height:100%;width:${(v / max) * 100}%;border-radius:9px;background:var(--grad-h)"></span></span><b style="flex:0 0 28px;text-align:right;font-size:13px">${v}</b></div>`).join('') : '<div class="fraco">Sem chamados no mês.</div>'}</section>`;
  };
  const agrupar = (f) => Object.entries(doMes.reduce((a, c) => { const k = f(c) || 'Sem informação'; a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);
  return `<header class="cabecalho"><div><div style="font-size:14px;color:var(--muted);font-weight:500">Painel do mês</div>
    <h1 class="titulo-grande" style="margin-top:10px">${doMes.length} ${doMes.length === 1 ? 'chamado' : 'chamados'}</h1><p>Desde o dia 1º deste mês.</p></div></header>
    <div class="numeros">
      <div class="kpi destaque cartao"><div class="cap">Resolvidos</div><b data-conta="${resolvidos.length}">${resolvidos.length}</b></div>
      <div class="kpi cartao"><div class="cap">No prazo</div><b>${resolvidos.length ? Math.round((noPrazo / resolvidos.length) * 100) + '%' : '—'}</b></div>
      <div class="kpi cartao"><div class="cap">1ª resposta média</div><b>${media === null ? '—' : duracao(media)}</b></div>
      <div class="kpi cartao"><div class="cap">Nota média</div><b>${notaMedia}</b></div>
    </div>
    <div class="numeros" style="align-items:flex-start">
      <div style="flex:1 1 320px">${barras('Por categoria', agrupar((c) => categoria(c.categoria_id)?.nome))}</div>
      <div style="flex:1 1 320px">${barras('Por setor', agrupar((c) => setor(c.setor_id)))}</div>
    </div>`;
}

function telaPessoas() {
  const tipos = { funcionario: 'Funcionário', lider: 'Líder', secretaria: 'Secretaria', diretoria: 'Diretoria', tecnico: 'Técnico', dev: 'Desenvolvimento', admin: 'Administrador' };
  const b = (E.busca || '').toLowerCase();
  const lista = E.pessoas.filter((p) => !b || `${p.nome} ${p.email} ${setor(p.setor_id)}`.toLowerCase().includes(b));
  return `<header class="cabecalho"><div><div style="font-size:14px;color:var(--muted);font-weight:500">Pessoas</div>
    <h1 class="titulo-grande" style="margin-top:10px">${E.pessoas.filter((p) => p.ativo).length} ativas</h1>
    <p>Perfil, acesso e senha de cada pessoa do Escritório SP. A senha nova é provisória: a pessoa cria a dela no próximo acesso.</p></div>${campoBusca()}</header>
    <section class="cartao tabela-caixa"><table><thead><tr><th>Nome</th><th>Setor</th><th>Login</th><th>Perfil</th><th>Acesso</th><th>Senha</th></tr></thead><tbody>
    ${lista.map((p) => `<tr style="cursor:default"><td><b style="font-weight:600">${esc(p.nome)}</b><div class="fraco">${esc(p.cargo || '')}</div></td><td>${esc(setor(p.setor_id))}</td>
      <td class="fraco">${esc((p.email || '').replace('@chamadosti.app', ''))}${p.trocar_senha ? ' · <span style="color:var(--alerta)">nunca entrou</span>' : ''}</td>
      <td><label><span class="so-leitor">Perfil de ${esc(p.nome)}</span><select data-perfil="${p.id}" ${p.id === E.eu.id ? 'disabled' : ''} style="min-height:36px;border-radius:12px;border:1px solid var(--linha);padding:0 8px;background:#fff">${Object.entries(tipos).map(([k, v]) => `<option value="${k}" ${p.perfil === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></td>
      <td><button class="btn peq ${p.ativo ? 'suave' : ''} redondo" data-ativo="${p.id}" ${p.id === E.eu.id ? 'disabled' : ''}>${p.ativo ? 'Ativo' : 'Desativado'}</button></td>
      <td>${p.id === E.eu.id || !p.email ? '' : `<button class="btn peq redondo" data-senha="${p.id}">Nova senha</button>`}</td></tr>`).join('')}
    </tbody></table></section>`;
}

// ---------------- chamado aberto (lateral) ----------------

async function abrirChamadoLateral(id) {
  const c = chamado(id);
  if (!c) { aviso('Chamado não encontrado ou sem acesso.', 'erro'); return; }
  if (E.sel !== id) { E.rascunho = ''; E.arquivos = []; E.interna = false; }
  const lat = document.getElementById('lateral');
  const estavaFechada = !lat || lat.hidden;
  E.sel = id; E.conversa = null;
  if (location.hash !== `#/chamado/${id}`) history.replaceState(null, '', `#/chamado/${id}`);
  desenharLateral(); desenharPrincipal();
  if (estavaFechada && lat) {
    lat.querySelectorAll('.conversa-topo > *, .acoes > *').forEach((c, i) => c.style.setProperty('--i', i));
    lat.classList.remove('abrindo', 'fechando'); void lat.offsetWidth; lat.classList.add('abrindo');
    setTimeout(() => lat.classList.remove('abrindo'), 900);
  }
  try {
    E.conversa = await D.conversaDoChamado(id);
    if (E.sel !== id) return;
    desenharMensagens();
    if (E.naoLidas.get(id)) { await D.marcarLidas(id); E.naoLidas.delete(id); desenharMenu(); desenharPrincipal(); }
  } catch (e) { aviso(e.message, 'erro'); }
}

function fecharLateral() {
  E.sel = null; E.conversa = null;
  const l = document.getElementById('lateral');
  if (l && !l.hidden) {
    l.classList.remove('abrindo'); l.classList.add('fechando');
    setTimeout(() => { if (!E.sel) l.hidden = true; l.classList.remove('fechando'); }, 300);
  }
  history.replaceState(null, '', '#/');
  desenharPrincipal();
}

function cartaoAprovacao(c) {
  const partes = [];
  if (c.aprovacao === 'pendente' && ATIVOS.includes(c.status)) {
    if (podeAprovar(c)) {
      partes.push(`<div class="cartao aviso-cartao"><b>Este pedido precisa da sua aprovação</b><div class="fraco" style="font-size:13px">${c.compra ? 'Envolve compra. ' : ''}Depois de aprovado, vai para a TI${c.compra ? ' e para compras' : ''}.</div>
        <div class="acoes"><button class="btn verde redondo peq" data-aprovar="${c.id}">Aprovar</button><button class="btn redondo peq" data-recusar="${c.id}">Recusar</button></div></div>`);
    } else {
      const lideres = E.pessoas.filter((p) => p.perfil === 'lider' && p.setor_id === c.setor_id && p.ativo && p.id !== c.solicitante_id);
      const quem = lideres.length ? lideres.map((p) => primeiroNome(p.nome)).join(' ou ') : 'diretoria';
      partes.push(`<div class="cartao aviso-cartao"><b>Aguardando aprovação</b><div class="fraco" style="font-size:13px">Quem aprova: ${esc(quem)}. A TI começa depois disso.</div></div>`);
    }
  } else if (c.pedido && c.aprovador_id) {
    const ap = pessoa(c.aprovador_id);
    partes.push(`<div class="fraco" style="font-size:12.5px">${c.aprovacao === 'recusado' ? 'Recusado' : 'Aprovado'} por ${esc(nomeCurto(ap?.nome))}${c.aprovador_id === c.solicitante_id ? ' (aprovação automática)' : ''} · ${quando(c.aprovado_em)}</div>`);
  }
  if (c.compra && c.aprovacao === 'aprovado') {
    if (c.compra_feita_em) partes.push(`<div class="fraco" style="font-size:12.5px">Compra feita por ${esc(nomeCurto(pessoa(c.compra_por)?.nome))} · ${quando(c.compra_feita_em)}</div>`);
    else partes.push(`<div class="cartao aviso-cartao"><b>Compra pendente</b><div class="fraco" style="font-size:13px">Fica com compras (Ana Paula).</div>${podeComprar() ? `<div class="acoes"><button class="btn verde redondo peq" data-compra="${c.id}">Compra feita</button></div>` : ''}</div>`);
  }
  return partes.join('');
}

function botoesAcao(c) {
  const b = [];
  const meu = c.solicitante_id === E.eu.id;
  if (c.aprovacao === 'pendente' && ATIVOS.includes(c.status)) {
    if (meu || ehTI()) b.push(`<button class="btn redondo peq" data-st="cancelado">${meu ? 'Cancelar pedido' : 'Cancelar'}</button>`);
    return b.join('');
  }
  if (ehTI()) {
    if (ATIVOS.includes(c.status) && c.tecnico_id !== E.eu.id) b.push(`<button class="btn suave redondo peq" data-st="assumir">Assumir</button>`);
    if (c.status === 'em_atendimento') b.push(`<button class="btn redondo peq" data-st="aguardando">Pedir informação</button>`);
    if (c.status === 'aguardando') b.push(`<button class="btn redondo peq" data-st="em_atendimento">Retomar</button>`);
    if (ATIVOS.includes(c.status)) b.push(`<button class="btn verde redondo peq" data-st="resolvido">Resolver</button>`);
    if (['resolvido', 'fechado', 'cancelado'].includes(c.status)) b.push(`<button class="btn redondo peq" data-st="reabrir">Reabrir</button>`);
    if (ATIVOS.includes(c.status)) b.push(`<button class="btn redondo peq" data-st="cancelado">Cancelar</button>`);
  } else if (meu && c.status === 'aberto') {
    b.push(`<button class="btn redondo peq" data-st="cancelado">Cancelar chamado</button>`);
  }
  return b.join('');
}

function desenharLateral() {
  const l = document.getElementById('lateral'); if (!l) return;
  const c = chamado(E.sel); if (!c) { l.hidden = true; return; }
  const sol = pessoa(c.solicitante_id); const pz = prazo(c);
  const tecnicos = E.pessoas.filter((p) => TI.includes(p.perfil) && p.ativo);
  const rascunho = l.querySelector('textarea')?.value; if (rascunho !== undefined && l.dataset.ch === String(c.id)) E.rascunho = rascunho;
  l.dataset.ch = c.id;
  l.hidden = false;
  l.innerHTML = `
    <div class="conversa-topo">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
        <div class="cap">#${c.id} · ${esc(PRIORIDADE[c.prioridade])} · ${esc(empresa(c.empresa_id))}</div>
        <button class="btn icone redondo" data-acao="fechar" aria-label="Fechar chamado" style="margin:-10px -10px 0 0;background:transparent">${ICONE.fechar}</button>
      </div>
      <h2>${esc(c.titulo)}</h2>
      <div style="font-size:13px;color:var(--muted)">${esc(sol?.nome || '')} · ${esc(setor(c.setor_id))} · ${esc(categoria(c.categoria_id)?.nome || '')}</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px">${seloStatus(c)}
        ${pz.estado !== 'fim' ? `<span class="fraco">prazo: <span class="${pz.classe}">${esc(pz.texto)}</span></span>` : ''}
        ${c.tecnico_id ? `<span class="fraco">com ${esc(nomeCurto(pessoa(c.tecnico_id)?.nome))}</span>` : ''}</div>
      ${ehTI() && c.aprovacao !== 'pendente' ? `<div style="display:flex;gap:8px;margin-top:8px">
        <label style="flex:1"><span class="so-leitor">Prioridade</span><select data-campo="prioridade" style="width:100%;min-height:38px;border-radius:12px;border:0;padding:0 10px;background:#fff">${Object.entries(PRIORIDADE).map(([k, v]) => `<option value="${k}" ${c.prioridade === k ? 'selected' : ''}>Prioridade ${v.toLowerCase()}</option>`).join('')}</select></label>
        <label style="flex:1"><span class="so-leitor">Responsável</span><select data-campo="tecnico_id" style="width:100%;min-height:38px;border-radius:12px;border:0;padding:0 10px;background:#fff"><option value="">Sem responsável</option>${tecnicos.map((p) => `<option value="${p.id}" ${c.tecnico_id === p.id ? 'selected' : ''}>${esc(nomeCurto(p.nome))}</option>`).join('')}</select></label></div>` : ''}
      ${cartaoAprovacao(c)}
      <div class="acoes">${botoesAcao(c)}</div>
    </div>
    <div class="mensagens" id="mensagens" aria-live="polite"><div class="evento">Carregando conversa…</div></div>
    ${rodapeConversa(c)}`;
  const ta = l.querySelector('textarea'); if (ta) ta.value = E.rascunho;
  if (E.conversa) desenharMensagens();
}

function rodapeConversa(c) {
  const meu = c.solicitante_id === E.eu.id;
  let extra = '';
  if (meu && c.status === 'resolvido') {
    extra = `<div class="cartao avaliar"><b>O problema foi resolvido?</b>
      <div class="estrelas" role="group" aria-label="Nota do atendimento">${[1, 2, 3, 4, 5].map((n) => `<button data-nota="${n}" style="--i:${n - 1}" class="${(c.nota || 0) >= n ? 'on' : ''}" aria-label="Nota ${n}">★</button>`).join('')}</div>
      <div class="acoes" style="justify-content:center"><button class="btn verde redondo peq" data-st="fechado">Sim, pode fechar</button><button class="btn redondo peq" data-st="em_atendimento">Não resolveu</button></div></div>`;
  }
  if (['fechado', 'cancelado'].includes(c.status)) return `${extra}<div class="evento" style="margin:0 0 18px">Chamado ${STATUS[c.status].toLowerCase()}</div>`;
  return `${extra}
    ${ehTI() ? `<label class="interna-chk"><input type="checkbox" id="interna" ${E.interna ? 'checked' : ''}> Comentário interno (só a TI vê)</label>` : ''}
    ${E.arquivos.length ? `<div class="arquivos" style="margin:0 18px 8px">${E.arquivos.map((f, i) => `<span>${ICONE.imagem}${esc(f.name)}<button class="btn icone" data-tirar="${i}" aria-label="Tirar ${esc(f.name)}" style="width:26px;min-height:26px;background:none">${ICONE.fechar}</button></span>`).join('')}</div>` : ''}
    <form class="compor" id="f-msg">
      <button type="button" class="btn icone" data-acao="anexar" aria-label="Anexar arquivo" title="Anexar arquivo">${ICONE.clipe}</button>
      ${desktop?.capturarTela ? `<button type="button" class="btn icone" data-acao="print" aria-label="Anexar print da tela" title="Print da tela">${ICONE.print}</button>` : ''}
      <label style="flex:1;display:flex"><span class="so-leitor">Mensagem</span><textarea rows="1" placeholder="${ehTI() && !meu ? `Responder ${esc(primeiroNome(pessoa(c.solicitante_id)?.nome))}` : 'Escreva para o técnico'}"></textarea></label>
      <button class="btn icone enviar" aria-label="Enviar">${ICONE.enviar}</button>
    </form>`;
}

function textoEvento(ev) {
  const quem = ev.autor_id ? primeiroNome(pessoa(ev.autor_id)?.nome) : 'Sistema';
  if (ev.tipo === 'aberto') return `Chamado aberto · ${hora(ev.criado_em)}`;
  if (ev.tipo === 'responsavel') return ev.para ? `Assumido por ${primeiroNome(ev.para)} · ${hora(ev.criado_em)}` : `Sem responsável · ${hora(ev.criado_em)}`;
  if (ev.tipo === 'prioridade') return `Prioridade ${PRIORIDADE[ev.para]?.toLowerCase()} · ${quem} · ${hora(ev.criado_em)}`;
  if (ev.tipo === 'aprovacao') return `${ev.para === 'aprovado' ? 'Aprovado' : 'Recusado'} por ${quem} · ${hora(ev.criado_em)}`;
  if (ev.tipo === 'compra') return `Compra feita por ${quem} · ${hora(ev.criado_em)}`;
  if (ev.tipo === 'status') {
    if (ev.para === 'cancelado' && chamado(ev.chamado_id)?.aprovacao === 'recusado') return null;
    if (ev.para === 'em_atendimento' && ev.de === 'aberto') return null;
    return `${STATUS[ev.para]} · ${quem} · ${hora(ev.criado_em)}`;
  }
  return null;
}

function desenharMensagens() {
  const box = document.getElementById('mensagens'); const c = chamado(E.sel);
  if (!box || !c || !E.conversa) return;
  const fimAntes = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const sol = pessoa(c.solicitante_id);
  const itens = [
    ...E.conversa.mensagens.map((m) => ({ t: m.criada_em, m })),
    ...E.conversa.eventos.map((e) => ({ t: e.criado_em, e })),
  ].sort((a, b) => new Date(a.t) - new Date(b.t));
  const anexosDe = (mid) => E.conversa.anexos.filter((a) => a.mensagem_id === mid);
  const outroChamado = box.dataset.ch !== String(c.id);
  if (outroChamado || !E.vistas) E.vistas = new Set();
  const primeira = E.vistas.size === 0;
  let ordem = 0;
  const nova = (chave) => {
    if (E.vistas.has(chave)) return '';
    E.vistas.add(chave);
    return ` nova" style="--i:${primeira ? Math.min(ordem++, 12) : 0}`;
  };
  const descricao = `<div class="msg ${c.solicitante_id === E.eu.id ? 'minha' : 'outra'}${nova('d')}">${esc(c.descricao || c.titulo)}${anexosDe(null).map(htmlAnexo).join('')}<div class="quando">${esc(primeiroNome(sol?.nome))} · ${quando(c.aberto_em)}</div></div>`;
  box.innerHTML = descricao + itens.map((it) => {
    if (it.e) { const t = textoEvento(it.e); return t ? `<div class="evento${nova(`e${it.e.id}`)}">${esc(t)}</div>` : ''; }
    const m = it.m; const minha = m.autor_id === E.eu.id;
    const cls = m.interna ? 'interna' : (minha ? 'minha' : 'outra');
    const lida = minha && m.lida_em ? ' · lida' : '';
    return `<div class="msg ${cls}${nova(`m${m.id}`)}">${esc(m.texto)}${anexosDe(m.id).map(htmlAnexo).join('')}<div class="quando">${m.interna ? 'Só a TI vê · ' : ''}${minha ? 'Você' : esc(primeiroNome(pessoa(m.autor_id)?.nome))} · ${quando(m.criada_em)}${lida}</div></div>`;
  }).join('');
  if (fimAntes || outroChamado) box.scrollTo({ top: box.scrollHeight, behavior: outroChamado ? 'auto' : 'smooth' });
  box.dataset.ch = c.id;
  carregarPrevias(box);
}

function htmlAnexo(a) {
  const img = /^image\//.test(a.tipo || '');
  return `<button type="button" class="anexo" data-anexo="${esc(a.caminho)}">${ICONE.imagem}<span>${esc(a.nome)}</span></button>${img ? `<img class="previa" data-previa="${esc(a.caminho)}" alt="${esc(a.nome)}" hidden>` : ''}`;
}

const cacheLinks = new Map();
async function linkAnexo(caminho) {
  const c = cacheLinks.get(caminho);
  if (c && c.ate > Date.now()) return c.url;
  const url = await D.linkDoAnexo(caminho);
  cacheLinks.set(caminho, { url, ate: Date.now() + 50 * 60000 });
  return url;
}
async function carregarPrevias(box) {
  for (const img of box.querySelectorAll('img[data-previa]')) {
    try { img.src = await linkAnexo(img.dataset.previa); img.hidden = false; } catch { /* sem prévia */ }
  }
}

// ---------------- novo chamado ----------------

function janelaNovo(categoriaId = null) {
  const veu = document.createElement('div');
  veu.className = 'veu';
  const cat = categoria(categoriaId);
  veu.innerHTML = `
  <form class="janela vidro" id="f-novo" role="dialog" aria-modal="true" aria-labelledby="t-novo">
    <div style="display:flex;justify-content:space-between;align-items:center"><h2 id="t-novo">Novo chamado</h2>
      <button type="button" class="btn icone redondo" data-fechar aria-label="Fechar" style="background:transparent">${ICONE.fechar}</button></div>
    <label class="campo"><span>Categoria</span><select name="categoria" required>${E.categorias.map((c) => `<option value="${c.id}" ${c.id === categoriaId ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
    <label class="campo"><span>O que está acontecendo? (resumo)</span><input name="titulo" maxlength="140" required placeholder="Ex.: impressora do Financeiro não imprime"></label>
    <label class="campo"><span>Detalhes</span><textarea name="descricao" placeholder="Desde quando, qual computador, mensagem de erro…"></textarea></label>
    <fieldset style="border:0;padding:0;margin:0"><legend style="font-size:13px;font-weight:600;color:var(--ink-2);margin-bottom:6px">Urgência</legend>
      <div class="urgencias">
        <label><input type="radio" name="prioridade" value="baixa">Baixa<small>pedido ou melhoria</small></label>
        <label><input type="radio" name="prioridade" value="media">Média<small>atrapalha, mas dá para trabalhar</small></label>
        <label><input type="radio" name="prioridade" value="alta">Alta<small>estou parado</small></label>
        <label><input type="radio" name="prioridade" value="critica">Crítica<small>setor inteiro parado</small></label>
      </div></fieldset>
    <div class="opcoes">
      <label class="opcao"><input type="checkbox" name="pedido"><span><b>É um pedido</b><small>Novo acesso, programa ou equipamento. ${['lider', 'diretoria', 'secretaria'].includes(E.eu.perfil) || ehTI() ? 'Seus pedidos já saem aprovados.' : 'Vai primeiro para a aprovação do seu líder.'}</small></span></label>
      <label class="opcao" id="op-compra" hidden><input type="checkbox" name="compra"><span><b>Precisa comprar algo</b><small>Depois de aprovado, vai também para compras (Ana Paula).</small></span></label>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <button type="button" class="btn redondo peq" data-anexar-novo>${ICONE.clipe} Anexar</button>
      ${desktop?.capturarTela ? `<button type="button" class="btn redondo peq" data-print-novo>${ICONE.print} Print da tela</button>` : ''}
      <span class="arquivos" id="arq-novo"></span>
    </div>
    <div class="erro-txt" role="alert"></div>
    <button class="btn prim">Abrir chamado</button>
  </form>`;
  document.body.append(veu);
  const f = veu.querySelector('form');
  Array.from(f.children).forEach((c, i) => c.style.setProperty('--i', i));
  const pri = (cat?.prioridade_padrao) || 'media';
  f.querySelector(`input[value="${pri}"]`).checked = true;
  f.pedido.onchange = () => { veu.querySelector('#op-compra').hidden = !f.pedido.checked; if (!f.pedido.checked) f.compra.checked = false; };
  f.categoria.onchange = () => { const c = categoria(Number(f.categoria.value)); if (c) f.querySelector(`input[value="${c.prioridade_padrao}"]`).checked = true; };
  const arquivos = [];
  const mostrarArq = () => { veu.querySelector('#arq-novo').innerHTML = arquivos.map((a) => `<span>${ICONE.imagem}${esc(a.name)}</span>`).join(''); };
  const fechar = () => { document.removeEventListener('keydown', esc_); veu.classList.add('saindo'); setTimeout(() => veu.remove(), 260); };
  const esc_ = (ev) => { if (ev.key === 'Escape') fechar(); };
  document.addEventListener('keydown', esc_);
  veu.addEventListener('click', async (ev) => {
    if (ev.target === veu || ev.target.closest('[data-fechar]')) fechar();
    if (ev.target.closest('[data-anexar-novo]')) { arquivos.push(...await escolherArquivos()); mostrarArq(); }
    if (ev.target.closest('[data-print-novo]')) { const p = await tirarPrint(); if (p) { arquivos.push(p); mostrarArq(); } }
  });
  f.titulo.focus();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const err = f.querySelector('.erro-txt');
    if (f.titulo.value.trim().length < 3) { err.textContent = 'Escreva um resumo do problema.'; f.titulo.focus(); A.tremer(f.titulo.closest('.campo')); return; }
    const b = f.querySelector('.btn.prim'); b.disabled = true; b.textContent = 'Abrindo…';
    try {
      const novo = await D.abrirChamado({
        solicitante_id: E.eu.id, titulo: f.titulo.value.trim(), descricao: f.descricao.value.trim() || null,
        categoria_id: Number(f.categoria.value), prioridade: f.prioridade.value,
        pedido: f.pedido.checked, compra: f.pedido.checked && f.compra.checked,
      });
      if (arquivos.length) await D.enviarAnexos(novo.id, null, E.eu.id, arquivos);
      upsert(novo); A.explodir(b); fechar();
      aviso(novo.aprovacao === 'pendente' ? `Pedido #${novo.id} enviado para aprovação do seu líder.` : `Chamado #${novo.id} aberto. A TI já foi avisada.`);
      if (!ehTI()) { E.visao = 'inicio'; E.filtro = 'abertos'; }
      desenharMenu(); abrirChamadoLateral(novo.id);
    } catch (e) { err.textContent = e.message; b.disabled = false; b.textContent = 'Abrir chamado'; A.tremer(f); }
  };
}

function escolherArquivos() {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.multiple = true;
    i.accept = 'image/*,.pdf,.txt,.docx,.xlsx';
    i.onchange = () => ok([...i.files]);
    i.click();
  });
}

async function tirarPrint() {
  try {
    const dataUrl = await desktop.capturarTela();
    if (!dataUrl) return null;
    const blob = await (await fetch(dataUrl)).blob();
    const agora = new Date();
    return new File([blob], `print-${agora.getHours()}h${String(agora.getMinutes()).padStart(2, '0')}.png`, { type: 'image/png' });
  } catch (e) { aviso('Não foi possível tirar o print.', 'erro'); return null; }
}

// ---------------- ações ----------------

function upsert(c) {
  const i = E.chamados.findIndex((x) => x.id === c.id);
  if (i >= 0) E.chamados[i] = c; else E.chamados.unshift(c);
}

async function mudarStatus(acao) {
  const c = chamado(E.sel); if (!c) return;
  let campos;
  if (acao === 'assumir') campos = { tecnico_id: E.eu.id };
  else if (acao === 'reabrir') campos = { status: 'em_atendimento' };
  else if (acao === 'cancelado') {
    if (!confirm('Cancelar este chamado?')) return;
    campos = { status: 'cancelado' };
  } else campos = { status: acao };
  if (acao === 'em_atendimento' && c.status === 'resolvido' && c.solicitante_id === E.eu.id) {
    const motivo = prompt('O que ainda não funciona?');
    if (motivo === null) return;
    if (motivo.trim()) await D.enviarMensagem(c.id, E.eu.id, motivo, false);
  }
  const botao = document.querySelector(`#lateral [data-st="${acao}"]`);
  try {
    upsert(await D.atualizarChamado(c.id, campos));
    if (['resolvido', 'fechado'].includes(acao) && botao) A.explodir(botao);
    desenharLateral(); desenharPrincipal(); desenharMenu();
  } catch (e) { aviso(e.message, 'erro'); if (botao) A.tremer(botao); }
}

async function enviar() {
  const c = chamado(E.sel); const l = document.getElementById('lateral');
  const ta = l?.querySelector('textarea'); if (!c || !ta) return;
  const texto = ta.value; const arquivos = [...E.arquivos];
  if (!texto.trim() && !arquivos.length) return;
  const b = l.querySelector('.enviar'); b.disabled = true;
  b.classList.remove('voa'); void b.offsetWidth; b.classList.add('voa');
  try {
    const r = await D.enviarMensagem(c.id, E.eu.id, texto, ehTI() && E.interna, arquivos);
    ta.value = ''; E.rascunho = ''; E.arquivos = [];
    if (r && E.conversa && !E.conversa.mensagens.some((m) => m.id === r.mensagem.id)) {
      E.conversa.mensagens.push(r.mensagem);
      for (const a of r.anexos) if (!E.conversa.anexos.some((x) => x.id === a.id)) E.conversa.anexos.push(a);
    }
    desenharLateral(); l.querySelector('textarea')?.focus();
  } catch (e) { aviso(e.message, 'erro'); }
  finally { const bb = l.querySelector('.enviar'); if (bb) bb.disabled = false; }
}

// ---------------- tempo real e avisos ----------------

function notificar(titulo, corpo, chamadoId) {
  const visivel = document.visibilityState === 'visible' && document.hasFocus();
  if (visivel && E.sel === chamadoId) return;
  aviso(`${titulo}: ${corpo}`);
  if (!('Notification' in window) || Notification.permission !== 'granted' || visivel) return;
  const n = new Notification(titulo, { body: corpo, icon: 'icone-192.png', tag: `chamado-${chamadoId}` });
  n.onclick = () => { window.focus(); desktop?.mostrar?.(); abrirChamadoLateral(chamadoId); n.close(); };
}

function aoMudarChamado(p) {
  const novo = p.new; const velho = chamado(novo?.id);
  if (p.eventType === 'DELETE' || !novo?.id) return;
  upsert(novo);
  if (p.eventType === 'INSERT' && podeAprovar(novo)) {
    notificar(`Aprovação pendente · #${novo.id}`, `${nomeCurto(pessoa(novo.solicitante_id)?.nome)}: ${novo.titulo}`, novo.id);
  } else if (p.eventType === 'INSERT' && ehTI() && novo.solicitante_id !== E.eu.id && novo.aprovacao !== 'pendente') {
    notificar(`Novo chamado #${novo.id}`, `${nomeCurto(pessoa(novo.solicitante_id)?.nome)}: ${novo.titulo}`, novo.id);
  } else if (p.eventType === 'UPDATE' && velho && velho.aprovacao === 'pendente' && novo.aprovacao !== 'pendente') {
    if (novo.solicitante_id === E.eu.id) notificar(`Pedido #${novo.id} ${novo.aprovacao === 'aprovado' ? 'aprovado' : 'recusado'}`, novo.titulo, novo.id);
    else if (ehTI() && novo.aprovacao === 'aprovado' && novo.aprovador_id !== E.eu.id) notificar(`Novo chamado #${novo.id} (aprovado)`, `${nomeCurto(pessoa(novo.solicitante_id)?.nome)}: ${novo.titulo}`, novo.id);
  } else if (p.eventType === 'UPDATE' && !velho && E.eu.perfil === 'secretaria' && compraPendente(novo)) {
    notificar(`Compra para fazer · #${novo.id}`, novo.titulo, novo.id);
  } else if (p.eventType === 'UPDATE' && velho && velho.status !== novo.status && novo.solicitante_id === E.eu.id && novo.tecnico_id !== E.eu.id) {
    notificar(`Chamado #${novo.id}`, `${STATUS[novo.status]}: ${novo.titulo}`, novo.id);
  } else if (p.eventType === 'UPDATE' && ehTI() && velho && velho.tecnico_id !== novo.tecnico_id && novo.tecnico_id === E.eu.id && E.sel !== novo.id) {
    notificar(`Chamado #${novo.id} com você`, novo.titulo, novo.id);
  }
  if (p.eventType === 'UPDATE' && ehTI() && velho) {
    const meu = !novo.tecnico_id || novo.tecnico_id === E.eu.id;
    if (meu && !velho.aviso_atraso_em && novo.aviso_atraso_em) notificar(`Chamado #${novo.id} atrasado`, novo.titulo, novo.id);
    else if (meu && !velho.aviso_perto_em && novo.aviso_perto_em) notificar(`Chamado #${novo.id} perto do prazo`, novo.titulo, novo.id);
  }
  desenharMenu(); desenharPrincipal();
  if (E.sel === novo.id) desenharLateral();
}

function aoChegarMensagem(m, atualizacao = false) {
  if (E.sel === m.chamado_id && E.conversa) {
    const i = E.conversa.mensagens.findIndex((x) => x.id === m.id);
    if (i >= 0) E.conversa.mensagens[i] = m; else E.conversa.mensagens.push(m);
    desenharMensagens();
  }
  if (atualizacao || m.autor_id === E.eu.id) return;
  const aberto = E.sel === m.chamado_id && document.visibilityState === 'visible';
  if (aberto) { D.marcarLidas(m.chamado_id).catch(() => {}); }
  else { E.naoLidas.set(m.chamado_id, (E.naoLidas.get(m.chamado_id) || 0) + 1); }
  const c = chamado(m.chamado_id);
  notificar(`${nomeCurto(pessoa(m.autor_id)?.nome)} · #${m.chamado_id}`, m.texto.slice(0, 140), m.chamado_id);
  if (c) { c.atualizado_em = m.criada_em; }
  desenharMenu(); desenharPrincipal();
}

function aoChegarEvento(ev) {
  if (E.sel === ev.chamado_id && E.conversa && !E.conversa.eventos.some((x) => x.id === ev.id)) { E.conversa.eventos.push(ev); desenharMensagens(); }
}
function aoChegarAnexo(a) {
  if (E.sel === a.chamado_id && E.conversa && !E.conversa.anexos.some((x) => x.id === a.id)) { E.conversa.anexos.push(a); desenharMensagens(); }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && E.sel && E.naoLidas.get(E.sel)) {
    D.marcarLidas(E.sel).then(() => { E.naoLidas.delete(E.sel); desenharMenu(); desenharPrincipal(); }).catch(() => {});
  }
});

// ---------------- cliques e teclado ----------------

document.addEventListener('click', async (ev) => {
  const t = ev.target;
  const ir = t.closest('[data-ir]'); if (ir) { irPara(ir.dataset.ir); return; }
  const ac = t.closest('[data-acao]');
  if (ac) {
    const a = ac.dataset.acao;
    if (a === 'novo') janelaNovo();
    else if (a === 'push') ativarPush(ac);
    else if (a === 'push-depois') { try { localStorage.setItem('push-dispensado', '1'); } catch { /* ok */ } desenharPrincipal(); }
    else if (a === 'sair') { if (E.pararEscuta) E.pararEscuta(); await D.sair(); location.hash = ''; location.reload(); }
    else if (a === 'fechar') fecharLateral();
    else if (a === 'anexar') { E.arquivos.push(...await escolherArquivos()); guardarRascunho(); desenharLateral(); }
    else if (a === 'print') { const p = await tirarPrint(); if (p) { E.arquivos.push(p); guardarRascunho(); desenharLateral(); } }
    return;
  }
  const nc = t.closest('[data-nova-cat]'); if (nc) { janelaNovo(Number(nc.dataset.novaCat)); return; }
  const as = t.closest('[data-assumir]');
  if (as) { ev.stopPropagation(); try { upsert(await D.atualizarChamado(Number(as.dataset.assumir), { tecnico_id: E.eu.id })); desenharPrincipal(); desenharMenu(); } catch (e) { aviso(e.message, 'erro'); } return; }
  const ab = t.closest('[data-abrir]'); if (ab && !t.closest('[data-aprovar], [data-recusar], [data-compra]')) { abrirChamadoLateral(Number(ab.dataset.abrir)); return; }
  const fi = t.closest('[data-filtro]'); if (fi) { E.filtro = fi.dataset.filtro; desenharPrincipal(); animarLista(); return; }
  const st = t.closest('[data-st]'); if (st) { mudarStatus(st.dataset.st); return; }
  const no = t.closest('[data-nota]');
  if (no) { try { upsert(await D.atualizarChamado(E.sel, { nota: Number(no.dataset.nota) })); desenharLateral(); } catch (e) { aviso(e.message, 'erro'); } return; }
  const an = t.closest('[data-anexo]');
  if (an) { try { window.open(await linkAnexo(an.dataset.anexo), '_blank', 'noopener'); } catch (e) { aviso(e.message, 'erro'); } return; }
  const ti = t.closest('[data-tirar]'); if (ti) { E.arquivos.splice(Number(ti.dataset.tirar), 1); guardarRascunho(); desenharLateral(); return; }
  const apv = t.closest('[data-aprovar]');
  if (apv) {
    ev.stopPropagation();
    const id = Number(apv.dataset.aprovar); apv.disabled = true;
    try { await D.decidirAprovacao(id, true); upsert(await D.recarregarChamado(id)); A.explodir(apv); aviso(`Pedido #${id} aprovado. A TI foi avisada.`); desenharTudo(); }
    catch (e) { aviso(e.message, 'erro'); apv.disabled = false; A.tremer(apv); }
    return;
  }
  const rec = t.closest('[data-recusar]');
  if (rec) {
    ev.stopPropagation();
    const id = Number(rec.dataset.recusar);
    const motivo = prompt('Por que este pedido foi recusado? (a pessoa vai ver)');
    if (motivo === null) return;
    rec.disabled = true;
    try { await D.decidirAprovacao(id, false, motivo); upsert(await D.recarregarChamado(id)); aviso(`Pedido #${id} recusado.`); desenharTudo(); }
    catch (e) { aviso(e.message, 'erro'); rec.disabled = false; }
    return;
  }
  const cp = t.closest('[data-compra]');
  if (cp) {
    const id = Number(cp.dataset.compra); cp.disabled = true;
    try { await D.marcarCompra(id); upsert(await D.recarregarChamado(id)); A.explodir(cp); aviso('Compra marcada como feita.'); desenharTudo(); }
    catch (e) { aviso(e.message, 'erro'); cp.disabled = false; }
    return;
  }
  const se = t.closest('[data-senha]');
  if (se) {
    const p = pessoa(se.dataset.senha);
    if (!p || !confirm(`Gerar uma senha nova para ${p.nome}? A senha atual deixa de valer.`)) return;
    se.disabled = true;
    try {
      const r = await D.gerarSenha(p.id);
      p.trocar_senha = true;
      mostrarSenha(p, r.senha, se);
      desenharPrincipal();
    } catch (e) { aviso(e.message, 'erro'); se.disabled = false; }
    return;
  }
  const at = t.closest('[data-ativo]');
  if (at) {
    const p = pessoa(at.dataset.ativo);
    if (p && confirm(`${p.ativo ? 'Desativar' : 'Reativar'} o acesso de ${p.nome}?`)) {
      try { await D.atualizarPessoa(p.id, { ativo: !p.ativo }); p.ativo = !p.ativo; desenharPrincipal(); } catch (e) { aviso(e.message, 'erro'); }
    }
  }
});

function animarLista() {
  const p = document.getElementById('principal'); if (!p) return;
  const alvo = p.querySelector('.lista, tbody, .vazio');
  if (!alvo) return;
  const itens = alvo.classList.contains('vazio') ? [alvo] : Array.from(alvo.children);
  itens.forEach((c, i) => { c.style.setProperty('--i', Math.min(i, 14)); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = `entra .5s var(--mola) both ${(Math.min(i, 14) * 45)}ms`; });
}

function mostrarSenha(p, senha, origem) {
  const veu = document.createElement('div');
  veu.className = 'veu';
  const login = (p.email || '').replace('@chamadosti.app', '');
  veu.innerHTML = `<div class="janela vidro" role="dialog" aria-modal="true" aria-labelledby="t-senha" style="width:min(440px,100%)">
    <h2 id="t-senha">Senha nova</h2>
    <p style="margin:0;color:var(--muted);font-size:14px">Passe para ${esc(p.nome)}. No próximo acesso o app pede para criar uma senha própria.</p>
    <div class="cartao" style="padding:18px;display:grid;gap:6px"><span class="fraco">Usuário</span><b style="font-size:18px">${esc(login)}</b><span class="fraco" style="margin-top:6px">Senha provisória</span><b style="font-size:26px;letter-spacing:.04em" id="senha-gerada">${esc(senha)}</b></div>
    <div class="acoes"><button class="btn prim redondo" data-copiar>Copiar usuário e senha</button><button class="btn redondo" data-fechar>Fechar</button></div></div>`;
  document.body.append(veu);
  Array.from(veu.querySelector('.janela').children).forEach((c, i) => c.style.setProperty('--i', i));
  A.explodir(origem);
  const fechar = () => { veu.classList.add('saindo'); setTimeout(() => veu.remove(), 260); };
  veu.addEventListener('click', async (ev) => {
    if (ev.target === veu || ev.target.closest('[data-fechar]')) fechar();
    if (ev.target.closest('[data-copiar]')) {
      try { await navigator.clipboard.writeText(`Escalare Chamados\nUsuário: ${login}\nSenha provisória: ${senha}`); aviso('Copiado.'); } catch { aviso('Não deu para copiar. Anote a senha.', 'erro'); }
    }
  });
}

function desenharTudo() {
  desenharMenu(); desenharPrincipal();
  if (E.sel) { desenharLateral(); if (E.conversa) D.conversaDoChamado(E.sel).then((cv) => { E.conversa = cv; desenharMensagens(); }).catch(() => {}); }
}

function guardarRascunho() { const ta = document.querySelector('#lateral textarea'); if (ta) E.rascunho = ta.value; }

document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.id === 'interna') { E.interna = t.checked; return; }
  if (t.dataset.campo && E.sel) {
    const v = t.value || null;
    try { upsert(await D.atualizarChamado(E.sel, { [t.dataset.campo]: v })); desenharLateral(); desenharPrincipal(); }
    catch (e) { aviso(e.message, 'erro'); desenharLateral(); }
  }
  if (t.dataset.perfil) {
    try { await D.atualizarPessoa(t.dataset.perfil, { perfil: t.value }); pessoa(t.dataset.perfil).perfil = t.value; aviso('Perfil atualizado.'); }
    catch (e) { aviso(e.message, 'erro'); desenharPrincipal(); }
  }
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'busca') { E.busca = ev.target.value; desenharPrincipal(); }
  if (ev.target.matches('.compor textarea')) { const ta = ev.target; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; }
});

document.addEventListener('submit', (ev) => { if (ev.target.id === 'f-msg') { ev.preventDefault(); enviar(); } });
document.addEventListener('keydown', (ev) => {
  if (ev.target.matches?.('.compor textarea') && ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); enviar(); }
  if (ev.key === 'Escape' && E.sel && !document.querySelector('.veu')) fecharLateral();
});

function lerEndereco() {
  const m = location.hash.match(/#\/chamado\/(\d+)/);
  if (m) abrirChamadoLateral(Number(m[1]));
}
window.addEventListener('hashchange', lerEndereco);

D.sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT' && E.eu) { E.eu = null; telaLogin(); } });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

desktop?.aoAbrirChamado?.((id) => abrirChamadoLateral(Number(id)));

iniciar();
