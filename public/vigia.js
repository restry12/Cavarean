// SABERES · Vigía: si algo falla en el aparato de la persona, le avisa al equipo (panel → Errores).
// Nunca manda lo que la persona dijo o escribió, ni su nombre, teléfono, sesión o la dirección con «?…»:
// solo qué falló, en qué archivo y línea, en qué pantalla, y la familia del navegador. El servidor lo limpia otra vez.
// Cada error se avisa una vez por visita y a lo más 10 en total: nunca puede quedar dando vueltas.
(() => {
  const PARAMS = new URLSearchParams(location.search);
  if (PARAMS.get('mock') === '1' || PARAMS.get('recorrido') === '1') return;   // sin backend no hay a quién avisar

  const MAX = 10;
  const ESPERAS = [60000, 300000];   // si el servidor está dormido o caído, se intenta dos veces más
  const avisados = new Set();

  // El commit de la página que está abierta (se pide al abrir: después podría haber otra publicada)
  const version = Promise.race([
    fetch('/api/version').then(r => r.json()).then(d => d.version || '').catch(() => ''),
    new Promise(r => setTimeout(r, 5000, ''))
  ]);

  const ua = navigator.userAgent;
  const familia = /SamsungBrowser/.test(ua) ? 'Samsung' : /Edg/.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Otro';
  const aparato = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPhone o iPad' : 'computador';

  // Fuera los textos entre comillas (salvo un nombre de variable), direcciones, correos y números largos
  const sinDatos = (t) => String(t || '').slice(0, 1000)
    .replace(/(^|[^\w])(["'“«`])(?![\w$.]{1,60}["'”»`])[^]*/, '$1…')
    .replace(/https?:\S+|\S+@\S+|\S*\d{4,}\S*/g, '…').slice(0, 200);

  // Solo archivos de este sitio, sin carpetas ni «?…». null = no es nuestro (una extensión del navegador)
  const lugar = (url, linea) => {
    try {
      const u = new URL(url);
      return u.origin === location.origin ? { archivo: u.pathname.split('/').pop() || 'index.html', linea: Number(linea) || 0 } : null;
    } catch (e) { return null; }
  };

  async function mandar(datos, intento = 0) {
    let listo = false;
    try {
      const r = await fetch('/api/error', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
        body: JSON.stringify(Object.assign({}, datos, { version: await version }))
      });
      listo = r.status < 500;
    } catch (e) { /* sin conexión: se intenta más tarde */ }
    if (!listo && intento < ESPERAS.length) setTimeout(mandar, ESPERAS[intento], datos, intento + 1);
  }

  function avisar(datos) {
    try {
      const clave = JSON.stringify(datos);
      if (avisados.has(clave) || avisados.size >= MAX) return;
      avisados.add(clave);
      const pantalla = document.querySelector('.pantalla:not([hidden])');
      mandar(Object.assign({}, datos, { pantalla: pantalla ? pantalla.id : '', navegador: `${familia} en ${aparato}` }));
    } catch (e) { /* avisar nunca puede romper la página */ }
  }

  const avisarCodigo = (error, donde) => avisar(Object.assign({ tipo: 'codigo', nombre: error?.name, mensaje: sinDatos(error?.message) }, donde));

  addEventListener('error', (e) => {
    const donde = lugar(e.filename, e.lineno);
    if (donde && !/^ResizeObserver loop/.test(e.message)) avisarCodigo(e.error || { message: e.message }, donde);
  });
  // Sin evento con archivo y línea: se sacan de la pila del error
  function deLaPila(x) {
    if (x?.cancelado) return;   // la persona cambió de pantalla (CANCELADO en app.js)
    const m = /((?:https?|[\w-]+-extension):\/\/\S+?):(\d+):\d+/.exec(x?.stack || '');
    const donde = m ? lugar(m[1], m[2]) : {};
    if (donde) avisarCodigo(x, donde);
  }
  addEventListener('unhandledrejection', (e) => deLaPila(e.reason));

  window.VIGIA = {
    codigo: deLaPila,   // un error que la página atrapó («Disculpe, algo no funcionó»)
    // La persona vio que la página no pudo: estado = 500…, 'tiempo' (no contestó) o 'red' (no se alcanzó)
    api: (url, estado) => {
      const ruta = /^\/api\/([a-z-]+)/.exec(url);
      if (ruta && navigator.onLine !== false) avisar({ tipo: 'api', ruta: ruta[1], estado });
    },
    // codigo: el del reconocimiento de voz o el nombre del error al pedir el micrófono
    mic: (codigo) => { if (codigo !== 'no-speech' && codigo !== 'aborted') avisar({ tipo: 'microfono', codigo }); }
  };
})();
