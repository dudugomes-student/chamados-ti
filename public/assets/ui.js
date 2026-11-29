// Utilidades de tela: texto seguro, datas, prazos, ícones e avisos.

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function iniciais(nome) {
  const p = String(nome || '?').trim().split(/\s+/);
  return ((p[0] || '')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

export function primeiroNome(nome) { return String(nome || '').trim().split(/\s+/)[0] || ''; }
export function nomeCurto(nome) {
  const p = String(nome || '').trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : p[0] || '';
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function hora(iso) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function quando(iso) {
  if (!iso) return '';
  const d = new Date(iso); const h = new Date();
  const ontem = new Date(h); ontem.setDate(h.getDate() - 1);
  if (d.toDateString() === h.toDateString()) return hora(iso);
  if (d.toDateString() === ontem.toDateString()) return `ontem ${hora(iso)}`;
  return `${d.getDate()} ${MESES[d.getMonth()]} ${hora(iso)}`;
}

export function duracao(ms) {
  const m = Math.round(Math.abs(ms) / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? 'dia' : 'dias'}`;
}

export const STATUS = {
  aberto: 'Aberto', em_atendimento: 'Em atendimento', aguardando: 'Esperando resposta',
  resolvido: 'Resolvido', fechado: 'Fechado', cancelado: 'Cancelado',
};
export const PRIORIDADE = { critica: 'Crítica', alta: 'Alta', media: 'Média', baixa: 'Baixa' };
export const ATIVOS = ['aberto', 'em_atendimento', 'aguardando'];

// Situação do prazo de solução de um chamado.
export function prazo(c) {
  if (!ATIVOS.includes(c.status)) return { classe: '', texto: '—', estado: 'fim' };
  if (c.aprovacao === 'pendente' || !c.prazo_solucao) return { classe: 'prazo-pausa', texto: 'aguardando aprovação', estado: 'pausa' };
  if (c.status === 'aguardando') return { classe: 'prazo-pausa', texto: 'pausado', estado: 'pausa' };
  const falta = new Date(c.prazo_solucao) - Date.now();
  if (falta < 0) return { classe: 'prazo-atrasado', texto: `atrasado ${duracao(falta)}`, estado: 'atrasado' };
  const total = new Date(c.prazo_solucao) - new Date(c.aberto_em);
  if (falta < total * 0.25) return { classe: 'prazo-perto', texto: duracao(falta), estado: 'perto' };
  return { classe: 'prazo-ok', texto: duracao(falta), estado: 'ok' };
}

export function aviso(texto, tipo = '') {
  const el = document.createElement('div');
  const dur = tipo === 'erro' ? 7000 : 4200;
  el.className = `aviso ${tipo}`;
  el.style.setProperty('--dur', `${dur}ms`);
  el.innerHTML = `<span class="ponto"><svg viewBox="0 0 12 12">${tipo === 'erro' ? '<path d="M3 3l6 6M9 3L3 9"/>' : '<path d="M2.5 6.5l2.3 2.3L9.5 3.8"/>'}</svg></span><span></span>`;
  el.lastChild.textContent = texto;
  const caixa = document.getElementById('avisos');
  caixa.append(el);
  while (caixa.children.length > 4) caixa.firstChild.remove();
  const sair = () => { el.classList.add('saindo'); setTimeout(() => el.remove(), 360); };
  el.onclick = sair;
  setTimeout(sair, dur);
}

// Ícones de traço (24x24), herdando a cor do texto.
const T = (d, extra = '') => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICONE = {
  logo: T('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 12l2 2 4-4"/>', 'width="20" height="20" stroke="#fff"'),
  casa: T('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  lista: T('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  grade: T('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'),
  conversa: T('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  grafico: T('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  pessoas: T('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  sair: T('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>'),
  mais: T('<path d="M12 5v14M5 12h14"/>'),
  fechar: T('<path d="M6 6l12 12M18 6L6 18"/>'),
  enviar: T('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  clipe: T('<path d="M21 11.5l-8.5 8.5a5 5 0 0 1-7-7L14 4.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>'),
  print: T('<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/>'),
  imagem: T('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 5 5 3-3 5 5"/>'),
  voltar: T('<path d="M15 5l-7 7 7 7"/>'),
  aprovar: T('<path d="M9 12l2 2 4-4"/><path d="M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z"/>'),
  sacola: T('<path d="M6 7h12l-1 13H7z"/><path d="M9 7a3 3 0 0 1 6 0"/>'),
};

// Ícone grande (traço fino) de cada categoria, pelo nome.
const G = (d) => `<svg aria-hidden="true" width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export function iconeCategoria(nome) {
  const n = String(nome).toLowerCase();
  if (n.includes('impressora')) return G('<path d="M6 9V3h12v6M6 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-2M6 14h12v7H6z"/>');
  if (n.includes('rede')) return G('<path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01"/>');
  if (n.includes('acesso')) return G('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>');
  if (n.includes('e-mail')) return G('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>');
  if (n.includes('sistema')) return G('<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>');
  if (n.includes('telefon')) return G('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>');
  return G('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>');
}

// Curva suave (Catmull-Rom) por uma lista de pontos, para os gráficos.
export function curva(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}
