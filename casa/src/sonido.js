// Sonidos hechos en el momento, sin archivos: la casa se oye además de verse. Todo bajito.
let ctx = null, sale = null, blanco = null, siguiente = {}; export let conSonido = true;
export function prender(si = true) {
  conSonido = si; if (!ctx && si) { try { ctx = new AudioContext(); } catch { return; } sale = ctx.createGain(); sale.gain.value = 0; const c = ctx.createDynamicsCompressor(); sale.connect(c).connect(ctx.destination); document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume())); blanco = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = blanco.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (ctx) { ctx.resume(); sale.gain.setTargetAtTime(si ? .55 : 0, ctx.currentTime, .4); }
}
const ruido = (t, dura, tipo, f, q, vol, ataque = .004) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = blanco; s.loop = true; b.type = tipo; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(.0001, t + dura); s.connect(b).connect(g).connect(sale); s.start(t, Math.random()); s.stop(t + dura + .05); return b; };
const nota = (t, dura, f0, f1, vol, tipo = 'sine', ataque = .01) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dura * .8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(.0001, t + dura); o.connect(g).connect(sale); o.start(t); o.stop(t + dura + .05); };
const campana = (t, f, vol, dura = 1.6) => [1, 2.76, 5.4].forEach((k, i) => nota(t, dura / (i + 1), f * k, f * k, vol / (i * 2 + 1), 'sine', .003));
const canto = (t, n = 9) => { for (let i = 0; i < n; i++) { const f = 2600 + Math.random() * 1500; nota(t + i * .11 + Math.random() * .03, .1, f, f * (Math.random() > .5 ? 1.28 : .8), .035); } };
const cuerda = (t, f, vol = .1) => { nota(t, 1.7, f, f, vol, 'triangle', .003); nota(t, .7, f * 2, f * 2, vol * .4, 'sine', .003); };

const HACE = {
  aparece: (t) => [0, .09, .19].forEach((d, i) => campana(t + d, [523, 659, 784][i], .035, 1.1)),
  canario: (t) => canto(t, 14), guitarra: (t) => [110, 165, 220, 277, 330, 440].forEach((f, i) => cuerda(t + i * .055, f)),
  reloj: (t) => { for (let i = 0; i < 3; i++) campana(t + i * .75, 392, .09, 2.2); }, tetera: (t) => { const b = ruido(t, 1.9, 'bandpass', 1500, 14, .22, .5); b.frequency.linearRampToValueAtTime(2300, t + 1.2); },
  olla: (t) => { ruido(t, .16, 'bandpass', 2100, 6, .18); campana(t + .02, 900, .04, .5); ruido(t + .3, 1.2, 'highpass', 3000, .5, .04, .2); }, loza: (t) => { campana(t, 1900, .05, .5); campana(t + .16, 2250, .04, .5); }, mate: (t) => ruido(t, .7, 'bandpass', 480, 5, .16, .2),
  radio: (t) => { ruido(t, .9, 'bandpass', 1200, 1.2, .07, .1); [392, 494, 587, 494, 440, 392].forEach((f, i) => nota(t + .6 + i * .27, .32, f, f, .05, 'triangle')); }, maquina_coser: (t) => { for (let i = 0; i < 22; i++) ruido(t + i * .085, .04, 'bandpass', i % 2 ? 900 : 1500, 4, .11); },
  gato: (t) => { for (let i = 0; i < 26; i++) ruido(t + i * .055, .05, 'lowpass', 190, 2, .22, .012); }, cocina_lena: (t) => { for (let i = 0; i < 14; i++) ruido(t + Math.random() * 1.6, .05, 'bandpass', 900 + Math.random() * 2200, 3, .16); }, chanchito: (t) => [0, .24, .5].forEach((d) => ruido(t + d, .07, 'lowpass', 420, 4, .3)), cocina_gas: (t) => ruido(t, 1.2, 'lowpass', 700, .8, .12, .06)
}; HACE.brasero = HACE.cocina_lena;
export function suena(que) { if (ctx && conSonido && HACE[que]) HACE[que](ctx.currentTime + .02); }
// Lo de fondo, según la hora y lo que hay en la casa
export function fondo(t, { noche, adentro, tiene }) {
  if (!ctx || !conSonido || document.hidden) return; const cada = (k, a, b, f) => { if (t > (siguiente[k] ??= t + a)) { siguiente[k] = t + a + Math.random() * (b - a); f(ctx.currentTime + .02); } };
  if (noche > .5) cada('grillo', .9, 1.7, (c) => { for (let i = 0; i < 4; i++) nota(c + i * .055, .045, 4300, 4350, adentro ? .005 : .014); }); else cada('pajaro', 3, 8, (c) => canto(c, 3));
  if (tiene.has('cocina_lena') || tiene.has('brasero')) cada('fuego', .07, .5, (c) => ruido(c, .035 + Math.random() * .05, 'bandpass', 700 + Math.random() * 2400, 3, .02 + Math.random() * .07));
  if (tiene.has('canario')) cada('trino', 7, 15, (c) => canto(c, 6)); if (tiene.has('reloj')) cada('tic', 1, 1, (c) => ruido(c, .025, 'bandpass', 1900, 8, .07)); if (tiene.has('tetera')) cada('hervor', .16, .5, (c) => nota(c, .05, 210 + Math.random() * 120, 420, .012));
}
