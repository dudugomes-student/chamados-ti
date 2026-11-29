// Animações do Escalare Chamados: fundo vivo, abertura, troca de tela, cascatas, números contando,
// onda no clique, botões magnéticos, blocos em 3D, indicador do menu e comemorações.
// Rodam sempre (mesmo com "reduzir movimento" ligado), porque fazem parte da identidade do app.

const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

// ---------- fundo ----------

export function montarFundo() {
  if (document.querySelector('.aurora')) return;
  const aurora = document.createElement('i'); aurora.className = 'aurora'; aurora.setAttribute('aria-hidden', 'true');
  const grade = document.createElement('i'); grade.className = 'grade-luz'; grade.setAttribute('aria-hidden', 'true');
  document.body.prepend(grade); document.body.prepend(aurora);

  const camadas = $$('.fundo .camada');
  // o palco do fundo tem 1280x840 e cresce para cobrir a tela inteira
  const palco = document.querySelector('.fundo .palco');
  const ajustar = () => { if (palco) palco.style.setProperty('--k', Math.max(window.innerWidth / 1280, window.innerHeight / 840).toFixed(4)); };
  ajustar(); window.addEventListener('resize', ajustar, { passive: true });
  let pendente = false; let ultimo = null;
  window.addEventListener('pointermove', (e) => {
    ultimo = e;
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(() => {
      const ev = ultimo; pendente = false;
      const nx = ev.clientX / window.innerWidth - 0.5;
      const ny = ev.clientY / window.innerHeight - 0.5;
      // cada camada do fundo anda numa profundidade diferente
      camadas.forEach((c) => { const p = Number(c.dataset.prof || 1); c.style.translate = `${nx * 14 * p}px ${ny * 10 * p}px`; });
      grade.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`;
      grade.style.backgroundPosition = `${260 - ev.clientX}px ${260 - ev.clientY}px`;

      // luz que segue o mouse nos cartões e blocos
      const alvo = ev.target.closest && ev.target.closest('.bloco, .cartao, .linha-ch');
      if (alvo) {
        const r = alvo.getBoundingClientRect();
        alvo.style.setProperty('--mx', `${ev.clientX - r.left}px`);
        alvo.style.setProperty('--my', `${ev.clientY - r.top}px`);
        if (alvo.classList.contains('bloco')) {
          const rx = ((ev.clientY - r.top) / r.height - 0.5) * -14;
          const ry = ((ev.clientX - r.left) / r.width - 0.5) * 16;
          alvo.classList.add('inclina');
          alvo.style.transform = `perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-6px)`;
        }
      }
      $$('.bloco.inclina').forEach((b) => { if (b !== alvo) { b.classList.remove('inclina'); b.style.transform = ''; } });

      // botões magnéticos
      const b = ev.target.closest && ev.target.closest('.btn.prim:not([disabled]), .btn.verde:not([disabled]), .compor .enviar');
      $$('.btn.ima').forEach((x) => { if (x !== b) { x.classList.remove('ima'); x.style.transform = ''; } });
      if (b) {
        const r = b.getBoundingClientRect();
        const mx = (ev.clientX - (r.left + r.width / 2)) / r.width;
        const my = (ev.clientY - (r.top + r.height / 2)) / r.height;
        b.classList.add('ima');
        b.style.transform = `translate(${mx * 10}px, ${my * 8 - 2}px)`;
      }
    });
  }, { passive: true });

  document.addEventListener('pointerleave', () => {
    $$('.bloco.inclina, .btn.ima').forEach((x) => { x.classList.remove('inclina', 'ima'); x.style.transform = ''; });
  });

  // onda que nasce no ponto do clique
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.btn, .pilula, .bloco, .nav, .linha-ch, .barra button, .anexo');
    if (!b) return;
    const r = b.getBoundingClientRect();
    const tam = Math.max(r.width, r.height) * 2.4;
    const o = document.createElement('span');
    o.className = 'onda-el';
    o.style.cssText = `width:${tam}px;height:${tam}px;left:${e.clientX - r.left - tam / 2}px;top:${e.clientY - r.top - tam / 2}px`;
    b.append(o);
    setTimeout(() => o.remove(), 750);
  });
}

// ---------- abertura ----------

export function abertura(texto = 'Escritório SP') {
  try { if (sessionStorage.getItem('chamados-abertura')) return; sessionStorage.setItem('chamados-abertura', '1'); } catch { /* segue */ }
  const a = document.createElement('div');
  a.className = 'abertura';
  a.setAttribute('aria-hidden', 'true');
  const nome = 'ESCALARE CHAMADOS';
  a.innerHTML = `<div class="meio">
    <div class="icone"><img src="assets/escalare-simbolo.png" alt=""></div>
    <div class="letras">${[...nome].map((l, i) => `<span style="animation-delay:${0.25 + i * 0.045}s">${l === ' ' ? '&nbsp;' : l}</span>`).join('')}</div>
    <div class="linha"></div><small>${texto}</small><img class="logo-escalare" src="assets/escalare-logo.png" alt=""></div>`;
  document.body.append(a);
  setTimeout(() => a.remove(), 2600);
}

// ---------- títulos, cascatas e números ----------

function titulos(raiz) {
  $$('.titulo-grande', raiz).forEach((h) => {
    if (h.dataset.animado) return;
    h.dataset.animado = '1';
    let p = 0;
    const partes = h.innerHTML.split(/<br\s*\/?>/i);
    h.setAttribute('aria-label', h.textContent);
    h.innerHTML = partes.map((linha) => linha.trim().split(/\s+/).filter(Boolean)
      .map((w) => `<span class="palavra" aria-hidden="true"><span style="--p:${p++}">${w}</span></span>`).join(' ')).join('<br>');
  });
}

export function contarNumeros(raiz) {
  $$('[data-conta]', raiz).forEach((el) => {
    const alvo = Number(el.dataset.conta);
    const sufixo = el.dataset.sufixo || '';
    if (!alvo) { el.textContent = `${alvo}${sufixo}`; return; }
    const inicio = performance.now(); const dur = 1100;
    const passo = (t) => {
      const p = Math.min(1, (t - inicio) / dur);
      el.textContent = `${Math.round(alvo * (1 - Math.pow(1 - p, 3)))}${sufixo}`;
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}

export function animar(raiz) {
  if (!raiz) return;
  const grupos = [raiz, ...$$('.blocos, .lista, .numeros, tbody, .pilulas', raiz)];
  grupos.forEach((g) => Array.from(g.children).forEach((c, i) => c.style.setProperty('--i', Math.min(i, 16))));
  raiz.classList.remove('animando'); void raiz.offsetWidth; raiz.classList.add('animando');
  titulos(raiz);
  contarNumeros(raiz);
  clearTimeout(raiz._fimAnim);
  raiz._fimAnim = setTimeout(() => raiz.classList.remove('animando'), 2200);
}

// troca de tela: usa a transição nativa do navegador quando existe, senão sai e entra
export function trocarTela(raiz, desenhar) {
  if (document.startViewTransition) {
    const t = document.startViewTransition(() => { desenhar(); });
    t.updateCallbackDone.then(() => animar(raiz)).catch(() => animar(raiz));
    return;
  }
  raiz.classList.add('sai');
  setTimeout(() => { raiz.classList.remove('sai'); desenhar(); animar(raiz); }, 180);
}

// ---------- menu ----------

export function moverIndicador(menu) {
  if (!menu) return;
  let ind = menu.querySelector('.indicador');
  if (!ind) { ind = document.createElement('span'); ind.className = 'indicador'; menu.prepend(ind); }
  const atual = menu.querySelector('.nav[aria-current="page"]');
  if (!atual) { ind.style.opacity = '0'; return; }
  ind.style.opacity = '1';
  ind.style.top = `${atual.offsetTop}px`;
  ind.style.height = `${atual.offsetHeight}px`;
}

export function pular(el) {
  if (!el) return;
  el.classList.remove('pula'); void el.offsetWidth; el.classList.add('pula');
}

export function tremer(el) {
  if (!el) return;
  el.classList.remove('treme'); void el.offsetWidth; el.classList.add('treme');
}

// ---------- comemoração ----------

export function explodir(origem) {
  const r = origem && origem.getBoundingClientRect ? origem.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const e = document.createElement('div');
  e.className = 'explosao';
  e.style.left = `${r.left + r.width / 2}px`;
  e.style.top = `${r.top + r.height / 2}px`;
  const cores = ['#0086B8', '#00CB79', '#00A893', '#000A56', '#FFB547', '#7FD3C0'];
  let html = '<b></b>';
  for (let i = 0; i < 26; i++) {
    const ang = (Math.PI * 2 * i) / 26 + Math.random() * 0.4;
    const dist = 60 + Math.random() * 90;
    html += `<i style="--c:${cores[i % cores.length]};--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist}px;--r:${Math.round(Math.random() * 360)}deg;animation-delay:${Math.random() * 0.08}s"></i>`;
  }
  e.innerHTML = html;
  document.body.append(e);
  setTimeout(() => e.remove(), 1100);
}

// ---------- barra de carregamento ----------

export function carregando(ligado) {
  let b = document.querySelector('.carregando-topo');
  if (ligado && !b) { b = document.createElement('i'); b.className = 'carregando-topo'; b.setAttribute('aria-hidden', 'true'); document.body.append(b); }
  if (!ligado && b) b.remove();
}
