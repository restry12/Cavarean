// Tres niveles de dibujo. Cambian la finura, nunca lo que se ve: en los tres hay luz cálida, sombras, rincones oscuros, foco y brillo del fuego.
// millones: tope de puntos del dibujo, así un celular chico queda tan nítido como un Mac grande · muestras: suavizado de bordes · rincones y foco: lecturas por punto · divide: a qué fracción se calculan los rincones · sol y lampara: tamaño de sus sombras
export const NIVELES = {
  alto:  { millones: 1.7, muestras: 4, rincones: 14, foco: 22, divide: 2, sol: 2048, lampara: 768 },
  medio: { millones: 1.3, muestras: 4, rincones: 10, foco: 16, divide: 2, sol: 2048, lampara: 768 },
  bajo:  { millones: .8,  muestras: 2, rincones: 8,  foco: 12, divide: 3, sol: 1024, lampara: 512 }
};

const ORDEN = ['bajo', 'medio', 'alto'], TOPE = 13;   // milisegundos por cuadro, CPU y GPU en fila; andando se traslapan y sobra
// El nivel se elige midiendo unos cuadros de verdad antes de mostrar nada. Después baja si el Mac o el celular se atrasa, con la cámara quieta, y sube si anduvo holgado, justo al partir un vuelo: así el cambio no se nota. De un nivel que no se pudo sostener no se vuelve a probar.
export function crearCalidad(R, luz, { pr = null, nivel = null } = {}) {
  const gl = R.getContext(); let nombre = NIVELES[nivel] ? nivel : 'alto', factor = 1, aviso = null, tarde = 0, vistos = 0, techo = 2, volaba = false; const fijo = pr != null || !!NIVELES[nivel];
  const poner = (n) => { nombre = n; luz.calidad(NIVELES[n]); }; poner(nombre);
  const cronometra = () => { const p = new Uint8Array(4), espera = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); luz.pinta(false); espera(); let mejor = 1e9; for (let i = 0; i < 6 && mejor > TOPE * .6 && (i < 2 || mejor < TOPE * 3); i++) { const a = performance.now(); luz.pinta(false); espera(); mejor = Math.min(mejor, performance.now() - a); } return mejor; };
  return {
    get nombre() { return nombre; }, densidad: () => pr != null ? Math.min(devicePixelRatio, pr) : Math.max(.75, Math.min(devicePixelRatio, 2, Math.sqrt(NIVELES[nombre].millones * 1e6 / (innerWidth * innerHeight))) * factor),
    elegir(cam, medir) { if (fijo) return; if (matchMedia('(pointer: coarse)').matches) { poner('medio'); medir(); } let ms = cronometra(); while (ms > TOPE && nombre !== 'bajo') { poner(ORDEN[ORDEN.indexOf(nombre) - 1]); medir(); ms = cronometra(); } if (ms > TOPE) { factor = Math.max(.75, Math.sqrt(TOPE / ms)); medir(); } },
    // Se atrasa quien no terminó el cuadro anterior cuando llega el siguiente. No se mira el intervalo: con poca batería Chrome avisa solo 30 veces por segundo y eso no es culpa de la casa
    antes(vivo, volando) {
      if (fijo) return false; if (aviso) { vistos++; if (gl.clientWaitSync(aviso, 0, 0) === gl.TIMEOUT_EXPIRED) tarde++; gl.deleteSync(aviso); aviso = null; } const parte = volando && !volaba, k = ORDEN.indexOf(nombre); volaba = volando; if (vistos < 90) return false;
      if (parte && tarde < vistos * .05 && k < techo) { vistos = tarde = 0; if (factor < 1) factor = 1; else poner(ORDEN[k + 1]); return true; }
      if (volando || tarde <= vistos * .5) { if (vistos > 400) { vistos /= 2; tarde /= 2; } return false; } vistos = tarde = 0; if (k > 0) { techo = k - 1; poner(ORDEN[k - 1]); } else if (factor > .76) factor = Math.max(.75, factor * .85); else return false; return true;
    },
    despues(vivo) { if (!fijo && vivo) { aviso = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } }
  };
}
