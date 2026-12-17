/* =========================================================
   SABERES · Efectos suaves
   - Aparecer al entrar en pantalla ([data-efecto], [data-revelar])
   - Texto que aparece palabra por palabra ([data-efecto="palabras"])
   - Números que cuentan hacia arriba ([data-contar], en Mis cursos)
   Todo se apaga si la persona pidió «reducir movimiento».
   ========================================================= */
'use strict';

(function () {
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!quieto) document.documentElement.classList.add('efectos');

  // ---------- Texto que aparece palabra por palabra ----------
  function partirPalabras(el) {
    if (el.dataset.partido) return;
    el.dataset.partido = '1';
    const textos = [];
    const camino = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (camino.nextNode()) textos.push(camino.currentNode);
    let i = 0;
    textos.forEach(nodo => {
      const trozo = document.createDocumentFragment();
      nodo.textContent.split(/(\s+)/).forEach(parte => {
        if (!parte) return;
        if (/^\s+$/.test(parte)) { trozo.append(parte); return; }
        const s = document.createElement('span');
        s.className = 'ef-palabra';
        s.style.setProperty('--i', i++);
        s.textContent = parte;
        trozo.append(s);
      });
      nodo.replaceWith(trozo);
    });
  }

  // ---------- Números que cuentan hacia arriba ----------
  function contar(el) {
    const meta = Number(el.dataset.contar);
    if (!Number.isFinite(meta) || el.dataset.contado) return;
    el.dataset.contado = '1';
    const final = meta.toLocaleString('es-CL');
    if (quieto || meta === 0) { el.textContent = final; return; }
    const dura = Math.min(1800, 700 + meta * 4);
    const t0 = performance.now();
    const paso = (t) => {
      const p = Math.min(1, (t - t0) / dura);
      const suave = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(meta * suave).toLocaleString('es-CL');
      if (p < 1) requestAnimationFrame(paso); else el.textContent = final;
    };
    el.textContent = '0';
    requestAnimationFrame(paso);
  }

  // ---------- Aparecer al entrar en pantalla ----------
  const vigia = 'IntersectionObserver' in window ? new IntersectionObserver((entradas) => {
    entradas.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      el.classList.add('ef-visto');
      if (el.dataset.contar != null) contar(el);
      vigia.unobserve(el);
    });
  }, { threshold: 0.2, rootMargin: '0px 0px -40px 0px' }) : null;

  function observar(raiz = document) {
    raiz.querySelectorAll('[data-efecto="palabras"]').forEach(partirPalabras);
    raiz.querySelectorAll('[data-revelar]').forEach(caja => {
      [...caja.children].forEach((hijo, i) => hijo.style.setProperty('--i', i));
    });
    const todos = raiz.querySelectorAll('[data-efecto], [data-revelar], [data-contar]');
    todos.forEach(el => {
      if (!vigia || quieto) { el.classList.add('ef-visto'); if (el.dataset.contar != null) contar(el); return; }
      vigia.observe(el);
    });
  }

  window.EFECTOS = { observar, contar };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => observar());
  else observar();
})();
