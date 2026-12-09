/* =========================================================
   SABERES · Efectos suaves de la portada
   Versiones livianas (sin React) de:
   - TextEffect «fade-in-blur» por palabra (motion-primitives)
   - ScrollReveal, CountUp, RotatingText y AnimatedContent (React Bits)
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

  // ---------- Palabra que va cambiando ----------
  function rotar(el) {
    const palabras = (el.dataset.rotar || '').split('|').filter(Boolean);
    if (palabras.length < 2 || quieto) return;
    let i = 0;
    el.textContent = '';
    const dentro = document.createElement('span');
    dentro.className = 'lp-rota-palabra';
    dentro.textContent = palabras[0];
    el.append(dentro);
    const medir = (txt) => { dentro.textContent = txt; return dentro.getBoundingClientRect().width; };
    el.style.width = medir(palabras[0]) + 'px';
    setInterval(() => {
      if (document.hidden || !el.offsetParent) return;
      i = (i + 1) % palabras.length;
      dentro.classList.add('sale');
      setTimeout(() => {
        el.style.width = medir(palabras[i]) + 'px';
        dentro.classList.remove('sale');
        dentro.classList.add('entra');
        requestAnimationFrame(() => requestAnimationFrame(() => dentro.classList.remove('entra')));
      }, 320);
    }, 2600);
  }

  // ---------- Efectos ligados al scroll ----------
  function prepararScroll() {
    const revelas = [...document.querySelectorAll('[data-scroll-revela]')];
    revelas.forEach(partirPalabras);
    if (quieto) {
      revelas.forEach(r => r.querySelectorAll('.ef-palabra').forEach(p => { p.style.opacity = 1; }));
      return;
    }
    let pendiente = false;
    const actualizar = () => {
      pendiente = false;
      const alto = window.innerHeight;
      // El texto grande se enciende palabra por palabra mientras baja
      revelas.forEach(r => {
        const caja = r.getBoundingClientRect();
        if (!caja.height) return;
        const p = Math.min(1, Math.max(0, (alto * 0.85 - caja.top) / (alto * 0.55)));
        const palabras = r.querySelectorAll('.ef-palabra');
        const n = palabras.length;
        palabras.forEach((w, i) => {
          const v = Math.min(1, Math.max(0, p * n * 1.15 - i));
          w.style.opacity = (0.18 + 0.82 * v).toFixed(3);
          w.style.filter = v < 1 ? `blur(${((1 - v) * 3).toFixed(1)}px)` : '';
        });
      });
    };
    const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(actualizar); } };
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    // Al volver a la portada desde otra pantalla
    new MutationObserver(pedir).observe(document.body, { attributes: true, attributeFilter: ['data-barra'] });
    actualizar();
  }

  // ---------- Cinta de fotos: avanza sola (CSS); este botón la pausa ----------
  function carrusel() {
    const seccion = document.getElementById('lp-car-seccion');
    const pausa = document.querySelector('[data-car="pausa"]');
    if (!seccion || !pausa) return;
    let pausado = false;
    const marcar = () => {
      seccion.classList.toggle('pausada', pausado);
      pausa.setAttribute('aria-pressed', String(pausado));
      pausa.setAttribute('aria-label', pausado ? 'Seguir pasando las fotos' : 'Pausar las fotos');
      pausa.innerHTML = window.icono ? window.icono(pausado ? 'play' : 'pause', 22) : (pausado ? '▶' : '❚❚');
    };
    pausa.addEventListener('click', () => { pausado = !pausado; marcar(); });
    marcar();
  }

  // ---------- Cómo funciona: pestañas que avanzan solas ----------
  function pasos() {
    const caja = document.getElementById('lp-pasos');
    if (!caja) return;
    const tabs = [...caja.querySelectorAll('[role="tab"]')];
    const fotos = [...caja.querySelectorAll('.lp-pasos-foto img')];
    const panel = document.getElementById('como-panel');
    const DURA = 6000;
    let actual = 0, auto = !quieto, reloj = null;
    caja.style.setProperty('--dura', DURA + 'ms');
    const elegir = (i, enfocar = false) => {
      actual = (i + tabs.length) % tabs.length;
      tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === actual)); t.tabIndex = k === actual ? 0 : -1; });
      fotos.forEach((f, k) => f.classList.toggle('on', k === actual));
      panel.setAttribute('aria-labelledby', tabs[actual].id);
      if (enfocar) tabs[actual].focus();
      programar();
    };
    const visible = () => { const r = caja.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight && caja.offsetParent; };
    const programar = () => {
      clearTimeout(reloj);
      caja.classList.toggle('auto', auto);
      if (!auto) return;
      // Reinicia la barrita del paso elegido
      const barra = tabs[actual].querySelector('.lp-paso-barra');
      barra.style.animation = 'none'; void barra.offsetWidth; barra.style.animation = '';
      reloj = setTimeout(function seguir() {
        if (caja.classList.contains('quieto') || !visible() || document.hidden) { reloj = setTimeout(seguir, 800); return; }
        elegir(actual + 1);
      }, DURA);
    };
    // Al tocar un paso, se queda ahí (ya no avanza solo)
    tabs.forEach((t, i) => t.addEventListener('click', () => { auto = false; elegir(i); }));
    caja.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
      const mover = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (e.key === 'Home') { e.preventDefault(); auto = false; return elegir(0, true); }
      if (e.key === 'End') { e.preventDefault(); auto = false; return elegir(tabs.length - 1, true); }
      if (!mover) return;
      e.preventDefault(); auto = false; elegir(actual + mover, true);
    });
    caja.addEventListener('mouseenter', () => caja.classList.add('quieto'));
    caja.addEventListener('mouseleave', () => { caja.classList.remove('quieto'); programar(); });
    caja.addEventListener('focusin', () => caja.classList.add('quieto'));
    caja.addEventListener('focusout', (e) => { if (!caja.contains(e.relatedTarget)) { caja.classList.remove('quieto'); programar(); } });
    elegir(0);
  }

  function iniciar() {
    observar();
    carrusel();
    pasos();
    document.querySelectorAll('[data-rotar]').forEach(rotar);
    prepararScroll();
  }

  window.EFECTOS = { observar, contar };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
