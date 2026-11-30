// Notificações push do Escalare Chamados (chamados e atendimento pelo WhatsApp).
// Chamada pelo banco (gatilhos e rotina de prazos) com o segredo x-segredo.
// Descobre quem deve ser avisado e manda a notificação para os celulares inscritos.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const STATUS: Record<string, string> = {
  aberto: "Aberto", em_atendimento: "Em atendimento", aguardando: "Esperando sua resposta",
  resolvido: "Resolvido", fechado: "Fechado", cancelado: "Cancelado",
};

type Envio = { destinos: string[]; titulo: string; texto: string; chamado?: number; url?: string };
// deno-lint-ignore no-explicit-any
let cfg: any = null;

async function config() {
  if (cfg?.publica) return cfg;
  let r = await sb.rpc("push_config");
  if (r.error) throw r.error;
  cfg = r.data;
  if (!cfg.publica) {
    const k = webpush.generateVAPIDKeys();
    const s = await sb.rpc("salvar_vapid", { p_publica: k.publicKey, p_privada: k.privateKey });
    if (s.error) throw s.error;
    r = await sb.rpc("push_config");
    cfg = r.data;
  }
  webpush.setVapidDetails("mailto:ti@chamadosti.app", cfg.publica, cfg.privada);
  return cfg;
}

const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
const primeiro = (n?: string) => (n || "").trim().split(/\s+/)[0];
const sem = (lista: (string | null | undefined)[], ...tirar: (string | null | undefined)[]) =>
  [...new Set(lista.filter((x): x is string => !!x && !tirar.includes(x)))];

async function pessoa(id?: string | null) {
  if (!id) return null;
  const { data } = await sb.from("perfis").select("id,nome,perfil,ativo").eq("id", id).maybeSingle();
  return data;
}
async function chamado(id: number) {
  const { data } = await sb.from("chamados").select("*").eq("id", id).maybeSingle();
  return data;
}
async function ids(filtro: (q: any) => any) { // deno-lint-ignore-line no-explicit-any
  const { data } = await filtro(sb.from("perfis").select("id").eq("ativo", true));
  return (data || []).map((p: { id: string }) => p.id);
}
const equipeTI = () => ids((q) => q.in("perfil", ["tecnico", "admin"]));
const compras = () => ids((q) => q.eq("perfil", "secretaria"));
// deno-lint-ignore no-explicit-any
async function aprovadores(c: any) {
  const lideres = sem(await ids((q) => q.eq("perfil", "lider").eq("setor_id", c.setor_id)), c.solicitante_id);
  return lideres.length ? lideres : sem(await ids((q) => q.in("perfil", ["diretoria", "secretaria"])), c.solicitante_id);
}

// ---------- atendimento pelo WhatsApp ----------

// Quem atende as conversas de um setor: líder e técnico do setor, quem foi marcado como
// atendente de WhatsApp e o responsável indicado no setor. Sem ninguém, vai para o admin.
async function atendentesDoSetor(setorId: number | null) {
  if (!setorId) return await ids((q) => q.in("perfil", ["diretoria", "secretaria", "admin"]));
  const doSetor = await ids((q) => q.eq("setor_id", setorId).or("perfil.in.(lider,tecnico),atende_whatsapp.eq.true"));
  const { data: s } = await sb.from("setores").select("atd_responsavel_id").eq("id", setorId).maybeSingle();
  const lista = sem([...doSetor, s?.atd_responsavel_id]);
  return lista.length ? lista : await ids((q) => q.eq("perfil", "admin"));
}
async function conversa(id: number) {
  const { data } = await sb.from("atd_conversas")
    .select("*, contato:atd_contatos(nome,telefone), categoria:atd_categorias(nome)")
    .eq("id", id).maybeSingle();
  return data;
}
// deno-lint-ignore no-explicit-any
const nomeContato = (c: any) => c?.contato?.nome || (c?.contato?.telefone ? `+${c.contato.telefone}` : "Contato");

// deno-lint-ignore no-explicit-any
async function montar(p: any): Promise<Envio[]> {
  if (p.tipo === "atd_fila") {
    const c = await conversa(p.conversa_id); if (!c || c.status !== "fila") return [];
    const { data: ult } = await sb.from("atd_mensagens").select("texto").eq("conversa_id", c.id).eq("autor", "contato")
      .order("criada_em", { ascending: false }).limit(1).maybeSingle();
    return [{
      destinos: await atendentesDoSetor(c.setor_id),
      titulo: `WhatsApp na fila · ${c.categoria?.nome || "sem categoria"}`,
      texto: `${nomeContato(c)}: ${String(c.resumo || ult?.texto || "nova conversa").slice(0, 120)}`,
      url: `./#/atendimento/${c.id}`,
    }];
  }
  if (p.tipo === "atd_mensagem") {
    const { data: m } = await sb.from("atd_mensagens").select("*").eq("id", p.mensagem_id).maybeSingle();
    if (!m || m.autor !== "contato") return [];
    const c = await conversa(m.conversa_id); if (!c || !["fila", "em_atendimento"].includes(c.status)) return [];
    const destinos = c.atendente_id ? [c.atendente_id] : await atendentesDoSetor(c.setor_id);
    return [{ destinos, titulo: `${nomeContato(c)} · WhatsApp`, texto: String(m.texto).slice(0, 120), url: `./#/atendimento/${c.id}` }];
  }

  if (p.tipo === "novo") {
    const c = await chamado(p.chamado_id); if (!c) return [];
    const sol = await pessoa(c.solicitante_id);
    if (c.aprovacao === "pendente") {
      return [{ destinos: await aprovadores(c), titulo: `Aprovação pendente · #${c.id}`, texto: `${primeiro(sol?.nome)} pediu: ${c.titulo}`, chamado: c.id }];
    }
    const envios: Envio[] = [{ destinos: sem(await equipeTI(), c.solicitante_id), titulo: `Novo chamado #${c.id}`, texto: `${primeiro(sol?.nome)}: ${c.titulo}`, chamado: c.id }];
    if (c.compra && c.aprovacao === "aprovado") envios.push({ destinos: sem(await compras(), c.solicitante_id), titulo: `Compra para fazer · #${c.id}`, texto: `${primeiro(sol?.nome)}: ${c.titulo}`, chamado: c.id });
    return envios;
  }
  if (p.tipo === "mensagem") {
    const { data: m } = await sb.from("mensagens").select("*").eq("id", p.mensagem_id).maybeSingle();
    if (!m) return [];
    const c = await chamado(m.chamado_id); if (!c) return [];
    const autor = await pessoa(m.autor_id);
    let destinos: string[];
    if (m.interna) destinos = sem([...(await equipeTI()), c.tecnico_id], m.autor_id);
    else if (m.autor_id === c.solicitante_id) destinos = sem(c.tecnico_id ? [c.tecnico_id] : (c.aprovacao === "pendente" ? await aprovadores(c) : await equipeTI()), m.autor_id);
    else destinos = sem([c.solicitante_id, c.tecnico_id], m.autor_id);
    const texto = String(m.texto).slice(0, 160);
    return [{ destinos, titulo: `${primeiro(autor?.nome)} · chamado #${c.id}`, texto: m.interna ? `(interno) ${texto}` : texto, chamado: c.id }];
  }
  if (p.tipo === "evento") {
    const { data: ev } = await sb.from("eventos").select("*").eq("id", p.evento_id).maybeSingle();
    if (!ev) return [];
    const c = await chamado(ev.chamado_id); if (!c) return [];
    const autor = await pessoa(ev.autor_id);
    const sol = await pessoa(c.solicitante_id);
    if (ev.tipo === "responsavel") {
      const envios: Envio[] = [];
      if (c.tecnico_id && c.tecnico_id !== ev.autor_id) envios.push({ destinos: [c.tecnico_id], titulo: `Chamado #${c.id} com você`, texto: c.titulo, chamado: c.id });
      if (c.tecnico_id) {
        const tec = await pessoa(c.tecnico_id);
        envios.push({ destinos: sem([c.solicitante_id], ev.autor_id, c.tecnico_id), titulo: `Chamado #${c.id} em atendimento`, texto: `${primeiro(tec?.nome)} assumiu: ${c.titulo}`, chamado: c.id });
      }
      return envios;
    }
    if (ev.tipo === "status") {
      if (ev.de === "aberto" && ev.para === "em_atendimento") return [];
      if (c.aprovacao === "recusado") return [];
      const envios: Envio[] = [{ destinos: sem([c.solicitante_id], ev.autor_id), titulo: `Chamado #${c.id}: ${STATUS[ev.para] || ev.para}`, texto: c.titulo, chamado: c.id }];
      if (ev.autor_id === c.solicitante_id && ["em_atendimento", "cancelado", "fechado"].includes(ev.para)) {
        envios.push({ destinos: sem(c.tecnico_id ? [c.tecnico_id] : await equipeTI(), ev.autor_id), titulo: `Chamado #${c.id}: ${STATUS[ev.para]}`, texto: `${primeiro(autor?.nome)}: ${c.titulo}`, chamado: c.id });
      }
      return envios;
    }
    if (ev.tipo === "aprovacao") {
      if (ev.para === "recusado") {
        return [{ destinos: sem([c.solicitante_id], ev.autor_id), titulo: `Pedido #${c.id} recusado`, texto: `${primeiro(autor?.nome)} recusou: ${c.titulo}`, chamado: c.id }];
      }
      const envios: Envio[] = [
        { destinos: sem([c.solicitante_id], ev.autor_id), titulo: `Pedido #${c.id} aprovado`, texto: `${primeiro(autor?.nome)} aprovou: ${c.titulo}`, chamado: c.id },
        { destinos: sem(await equipeTI(), ev.autor_id), titulo: `Novo chamado #${c.id} (aprovado)`, texto: `${primeiro(sol?.nome)}: ${c.titulo}`, chamado: c.id },
      ];
      if (c.compra) envios.push({ destinos: sem(await compras(), ev.autor_id), titulo: `Compra para fazer · #${c.id}`, texto: `${primeiro(sol?.nome)}: ${c.titulo}`, chamado: c.id });
      return envios;
    }
    if (ev.tipo === "compra") {
      return [{ destinos: sem([c.solicitante_id, c.tecnico_id], ev.autor_id), titulo: `Compra feita · #${c.id}`, texto: c.titulo, chamado: c.id }];
    }
    return [];
  }
  if (p.tipo === "atraso" || p.tipo === "perto") {
    const c = await chamado(p.chamado_id); if (!c) return [];
    const destinos = c.tecnico_id ? [c.tecnico_id] : await equipeTI();
    return [{ destinos, titulo: p.tipo === "atraso" ? `Chamado #${c.id} atrasado` : `Chamado #${c.id} perto do prazo`, texto: c.titulo, chamado: c.id }];
  }
  return [];
}

Deno.serve(async (req) => {
  try {
    const c = await config();
    // deno-lint-ignore no-explicit-any
    const corpo: any = await req.json().catch(() => ({}));
    if (corpo.tipo === "iniciar") return json({ ok: true, chave: !!c.publica });
    if (!c.segredo || req.headers.get("x-segredo") !== c.segredo) return json({ erro: "não autorizado" }, 401);
    const envios = await montar(corpo);
    let enviados = 0;
    for (const e of envios) {
      if (!e.destinos.length) continue;
      const { data: subs } = await sb.from("inscricoes_push").select("*").in("perfil_id", e.destinos);
      await Promise.all((subs || []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ titulo: e.titulo, corpo: e.texto, chamado: e.chamado, url: e.url }),
            { TTL: 86400, urgency: "high" },
          );
          enviados++;
        } catch (err) {
          // deno-lint-ignore no-explicit-any
          const code = (err as any)?.statusCode;
          if (code === 404 || code === 410) await sb.from("inscricoes_push").delete().eq("id", s.id);
          else console.error("falha no push", code, (err as Error)?.message);
        }
      }));
    }
    return json({ ok: true, enviados, avisos: envios.map((e) => ({ titulo: e.titulo, destinos: e.destinos.length })) });
  } catch (e) {
    console.error(e);
    return json({ erro: String((e as Error)?.message || e) }, 500);
  }
});
