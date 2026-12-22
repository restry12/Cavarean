// Página del estándar: muestras de color con contraste, tarjetas, espacios y A / A+ / A++.
// Archivo aparte porque la CSP de la app no permite scripts dentro del HTML.
// Muestras de color: leen el valor real de tokens.css y calculan el contraste con el texto que llevan
const COLORES = {
  fondos: [['crema','tinta','Fondo de la app'],['crema-2','tinta','Paneles, chips'],['crema-3','tinta','Hover, divisorias'],['papel','tinta','Tarjetas que flotan'],['blanco','tinta','Campos, buscador'],['tinta','leche','Texto principal'],['tinta-2','leche','Texto de apoyo'],['tinta-3','leche','Notas'],['tinta-placeholder','blanco','Solo «Ej: …»'],['leche','tinta','Texto sobre oscuro']],
  marca: [['terracota','leche','Botón principal'],['terracota-osc','leche','Hover, enlaces, cejas'],['vino','leche','Pie de portada'],['salvia','leche','Logrado, ✓'],['salvia-claro','salvia','Fondo de éxito'],['oro','tinta','¡Nuevo!, sello (no es texto)'],['aviso-fondo','aviso-texto','Aviso suave'],['peligro','blanco','Cerrar sesión, borrar'],['peligro-claro','peligro','Fondo de «Cerrar sesión»'],['whatsapp','blanco','Solo WhatsApp']],
  voz: [['escuchando-fondo','terracota-osc','Escuchando'],['pensando-fondo','pensando-texto','Pensando'],['pensando','leche','Micrófono pensando']],
  categorias: [['cat-cocina','cat-cocina-acento','Cocina'],['cat-oficios','cat-oficios-acento','Oficios'],['cat-huerto','cat-huerto-acento','Jardín'],['cat-hogar','cat-hogar-acento','Manualidades'],['cat-digital','cat-digital-acento','Tecnología'],['cat-vida','cat-vida-acento','Lecciones de vida']]
};
const raiz = getComputedStyle(document.documentElement);
const valor = (t) => raiz.getPropertyValue('--' + t).trim();
const lum = (h) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
for (const [grupo, lista] of Object.entries(COLORES)) {
  const caja = document.querySelector(`[data-colores="${grupo}"]`);
  for (const [fondo, texto, uso] of lista) {
    const f = valor(fondo), t = valor(texto), r = contraste(f, t);
    const nota = r >= 7 ? '<span class="est-ok">AAA</span>' : r >= 4.5 ? '<span class="est-ok">AA</span>' : '<span class="est-mal">no apto para texto</span>';
    caja.insertAdjacentHTML('beforeend', `<div class="est-color"><div class="est-muestra" style="background:${f};color:${t}"><span>Aa</span><span>${r.toFixed(1).replace('.', ',')}:1</span></div>
      <div class="est-color-txt"><b>--${fondo}</b><code>${f}</code><span>${uso}</span><span>Texto: --${texto} · ${nota}</span></div></div>`);
  }
}
// Tarjetas de guía con el mismo marcado que tarjetaGuia() en app.js
const flecha = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const guias = [['cocina','Cocina','Pan amasado','Señora Rosa, 72'],['oficios','Oficios','Arreglar una llave que gotea','Don Luis, 68'],['huerto','Jardín','Almácigos de tomate','Señora Carmen, 75'],['hogar','Manualidades','Tejer a palillo: el punto jersey','Señora Ana, 81'],['digital','Tecnología','Mandar una foto por WhatsApp','Don Pedro, 64'],['vida','Lecciones de vida','Lo que aprendí en el campo','Señora Marta, 88']];
document.querySelector('[data-tarjetas]').innerHTML = guias.map(([t, c, titulo, quien]) => `<button type="button" class="gcard tono-${t}">
  <span class="gcard-arriba"><span class="etq">${c}</span></span><span class="gcard-t">${titulo}</span>
  <span class="gcard-pie"><span class="gcard-autor">${quien}<span>12 personas aprendieron</span></span><span class="flecha-circ" aria-hidden="true">${flecha}</span></span></button>`).join('');
// Espacios
document.querySelector('[data-espacios]').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(n => `<div><code style="width:80px">--esp-${n}</code><i style="width:${valor('esp-' + n)}"></i>${valor('esp-' + n)}</div>`).join('');
// A / A+ / A++: lo mismo que ponerTamano() en app.js
document.querySelectorAll('[data-escala]').forEach(b => b.addEventListener('click', () => {
  const e = b.dataset.escala;
  document.getElementById('app').style.fontSize = `calc(var(--base) * ${e})`;
  document.documentElement.style.setProperty('--escala', e);
  document.querySelectorAll('[data-escala]').forEach(x => x.classList.toggle('on', x === b));
}));
