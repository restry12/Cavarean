/* =========================================================
   SABERES · Certificados descargables
   Genera un PDF A4 horizontal sin dependencias externas.
   ========================================================= */
'use strict';

(function (raiz) {
  const ANCHO = 842;
  const CENTRO = 462;

  const CP1252 = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
    0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
    0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
    0x017E: 0x9E, 0x0178: 0x9F
  };

  function bytesBinarios(texto) {
    const salida = [];
    for (const caracter of String(texto)) {
      const codigo = caracter.codePointAt(0);
      if (codigo <= 0x7F || (codigo >= 0xA0 && codigo <= 0xFF)) salida.push(codigo);
      else salida.push(CP1252[codigo] || 0x3F);
    }
    return salida;
  }

  function escaparTexto(texto) {
    const salida = [];
    for (const byte of bytesBinarios(texto)) {
      if (byte === 0x28 || byte === 0x29 || byte === 0x5C) salida.push(0x5C);
      salida.push(byte);
    }
    return String.fromCharCode(...salida);
  }

  function aBytes(texto) {
    return Uint8Array.from(Array.from(texto, c => c.charCodeAt(0) & 0xFF));
  }

  function limpiar(texto, maximo = 120) {
    return String(texto || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maximo);
  }

  function anchoAproximado(texto, tamano, fuente) {
    const factor = fuente === 'F2' ? 0.56 : fuente === 'F4' ? 0.5 : 0.52;
    return Array.from(String(texto)).reduce((total, c) => total + (/[ilI.,' ]/.test(c) ? 0.45 : /[MWÁÉÍÓÚÑ]/.test(c) ? 1.3 : 1), 0) * tamano * factor;
  }

  function partirLineas(texto, anchoMaximo, tamano, fuente, maxLineas = 2) {
    const palabras = limpiar(texto).split(' ').filter(Boolean);
    const lineas = [];
    let actual = '';
    for (const palabra of palabras) {
      const candidata = actual ? `${actual} ${palabra}` : palabra;
      if (actual && anchoAproximado(candidata, tamano, fuente) > anchoMaximo) {
        lineas.push(actual);
        actual = palabra;
        if (lineas.length === maxLineas - 1) break;
      } else actual = candidata;
    }
    const usadas = lineas.join(' ').split(' ').filter(Boolean).length;
    const restantes = palabras.slice(usadas);
    if (actual && lineas.length < maxLineas) {
      let ultima = restantes.join(' ') || actual;
      while (ultima.length > 1 && anchoAproximado(ultima + (usadas + restantes.length < palabras.length ? '...' : ''), tamano, fuente) > anchoMaximo) {
        ultima = ultima.slice(0, -1).trim();
      }
      if (usadas + restantes.length < palabras.length) ultima = ultima.replace(/[.,;:]?$/, '...');
      lineas.push(ultima);
    }
    return lineas.length ? lineas.slice(0, maxLineas) : ['Curso de SABERES'];
  }

  function fechaLarga(valor) {
    const fecha = valor ? new Date(valor) : new Date();
    const valida = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
    return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Santiago' }).format(valida);
  }

  function nombreArchivo(datos) {
    const base = limpiar(datos.cursoTitulo || datos.titulo || 'curso', 60)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'curso';
    return `certificado-saberes-${base}.pdf`;
  }

  function crearPdfCertificado(datos = {}) {
    const nombre = limpiar(datos.aprendiz || datos.nombre || 'Participante', 80);
    const curso = limpiar(datos.cursoTitulo || datos.titulo || 'Curso de SABERES', 150);
    const autor = limpiar(datos.autor || 'Comunidad SABERES', 80);
    const codigo = limpiar(datos.codigo || datos.id || 'SABERES', 50).toUpperCase();
    const fecha = fechaLarga(datos.emitidoEn || datos.fecha);
    const contenido = [];
    const op = (s) => contenido.push(s + '\n');
    const texto = (valor, x, y, tamano, fuente = 'F1', color = '0.17 0.11 0.08', centrado = false, centro = ANCHO / 2) => {
      const posX = centrado ? Math.max(96, centro - anchoAproximado(valor, tamano, fuente) / 2) : x;
      op(`BT /${fuente} ${tamano} Tf ${color} rg 1 0 0 1 ${posX.toFixed(1)} ${y.toFixed(1)} Tm (${escaparTexto(valor)}) Tj ET`);
    };
    const circulo = (cx, cy, r) => {
      const k = 0.5522847498 * r;
      op(`${(cx + r).toFixed(1)} ${cy} m ${(cx + r).toFixed(1)} ${(cy + k).toFixed(1)} ${(cx + k).toFixed(1)} ${(cy + r).toFixed(1)} ${cx} ${(cy + r).toFixed(1)} c`);
      op(`${(cx - k).toFixed(1)} ${(cy + r).toFixed(1)} ${(cx - r).toFixed(1)} ${(cy + k).toFixed(1)} ${(cx - r).toFixed(1)} ${cy} c`);
      op(`${(cx - r).toFixed(1)} ${(cy - k).toFixed(1)} ${(cx - k).toFixed(1)} ${(cy - r).toFixed(1)} ${cx} ${(cy - r).toFixed(1)} c`);
      op(`${(cx + k).toFixed(1)} ${(cy - r).toFixed(1)} ${(cx + r).toFixed(1)} ${(cy - k).toFixed(1)} ${(cx + r).toFixed(1)} ${cy} c`);
    };

    op('q');
    // Papel, marco y franja de marca.
    op('0.996 0.976 0.941 rg 0 0 842 595 re f');
    op('0.66 0.27 0.12 rg 0 0 82 595 re f');
    op('0.17 0.11 0.08 RG 2 w 18 18 806 559 re S');
    op('0.89 0.65 0.18 RG 1.5 w 28 28 786 539 re S');
    op('0.95 0.90 0.80 rg 82 512 742 55 re f');

    // Formas decorativas suaves.
    op('0.91 0.94 0.87 rg');
    circulo(770, 520, 86); op('f');
    op('0.98 0.91 0.83 rg');
    circulo(92, 42, 105); op('f');
    op('0.66 0.27 0.12 rg 42 76 9 360 re f');
    op('0.89 0.65 0.18 rg 58 126 4 260 re f');

    // Marca lateral y encabezado.
    op('0.996 0.976 0.941 rg');
    circulo(42, 512, 23); op('f');
    texto('S', 31, 500, 30, 'F2', '0.66 0.27 0.12');
    texto('SABERES', 126, 535, 20, 'F2', '0.17 0.11 0.08');
    texto('APRENDA, ENSEÑE Y DEJE SU HUELLA', 126, 518, 8, 'F2', '0.42 0.29 0.05');
    op('0.66 0.27 0.12 RG 1.5 w 126 501 m 765 501 l S');

    texto('CERTIFICADO', 0, 454, 12, 'F2', '0.66 0.27 0.12', true, CENTRO);
    texto('DE APRENDIZAJE', 0, 421, 29, 'F2', '0.17 0.11 0.08', true, CENTRO);
    texto('SABERES reconoce a', 0, 385, 12, 'F1', '0.38 0.31 0.25', true, CENTRO);

    let tamanoNombre = 38;
    while (tamanoNombre > 25 && anchoAproximado(nombre, tamanoNombre, 'F4') > 625) tamanoNombre--;
    texto(nombre, 0, 330, tamanoNombre, 'F4', '0.66 0.27 0.12', true, CENTRO);
    op('0.89 0.65 0.18 RG 1.8 w 178 311 m 746 311 l S');
    texto('por completar satisfactoriamente el curso', 0, 285, 12, 'F1', '0.38 0.31 0.25', true, CENTRO);

    // Banda destacada con el nombre del curso.
    op('0.91 0.94 0.87 rg 150 196 624 68 re f');
    op('0.25 0.35 0.14 RG 1.5 w 150 196 624 68 re S');
    const lineasCurso = partirLineas(curso, 570, 21, 'F2', 2);
    const inicioCurso = lineasCurso.length === 1 ? 220 : 235;
    lineasCurso.forEach((linea, i) => texto(linea, 0, inicioCurso - i * 26, 21, 'F2', '0.20 0.30 0.11', true, CENTRO));

    // Firma, fecha y código verificable.
    texto('Compartido por', 176, 156, 9, 'F2', '0.42 0.29 0.05');
    texto(autor, 176, 133, 15, 'F3', '0.17 0.11 0.08');
    op('0.42 0.29 0.05 RG 1 w 176 122 m 395 122 l S');
    texto(`Emitido el ${fecha}`, 176, 83, 10, 'F1', '0.38 0.31 0.25');
    texto(`Código de certificado: ${codigo}`, 176, 65, 9, 'F2', '0.42 0.29 0.05');

    // Sello con cintas.
    op('0.66 0.27 0.12 rg 654 53 m 674 29 l 690 57 l f');
    op('0.25 0.35 0.14 rg 702 57 m 719 29 l 737 54 l f');
    op('0.89 0.65 0.18 rg');
    circulo(696, 95, 48); op('f');
    op('0.66 0.27 0.12 RG 3 w');
    circulo(696, 95, 39); op('S');
    op('0.996 0.976 0.941 RG 1.5 w');
    circulo(696, 95, 32); op('S');
    texto('S', 680, 77, 40, 'F2', '0.17 0.11 0.08');
    texto('LOGRO', 681, 62, 7, 'F2', '0.17 0.11 0.08');
    op('Q');

    const flujo = contenido.join('');
    const objetos = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R /F4 8 0 R >> >> /Contents 4 0 R >>',
      `<< /Length ${flujo.length} >>\nstream\n${flujo}endstream`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>',
      `<< /Title (${escaparTexto(`Certificado SABERES - ${curso}`)}) /Author (SABERES) /Subject (Certificado de aprendizaje) /Creator (Plataforma SABERES) >>`
    ];

    let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offsets = [0];
    objetos.forEach((objeto, i) => {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`;
    });
    const inicioXref = pdf.length;
    pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach(offset => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
    pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 9 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
    return aBytes(pdf);
  }

  /* ---------------------------------------------------------
     Certificado premium: se dibuja en un canvas con las letras y el logo de la
     marca, y esa imagen va dentro del PDF (con el texto invisible encima, para
     que se pueda buscar y copiar). Sin canvas (Node), queda el PDF de arriba.
     --------------------------------------------------------- */
  const PT_W = 842, PT_H = 595;                       // A4 horizontal, en puntos
  const C = {
    papel: '#FBF6EC', papel2: '#F4EBDA', tinta: '#2B1D14', tinta2: '#4A382B', tinta3: '#6E5A48',
    terracota: '#A9461F', terracotaOsc: '#8E3717', logo: '#C4552D', leche: '#FFF8EE',
    oro: '#E3A72F', oroOsc: '#A97A1C', oroClaro: '#F7D88A', salvia: '#3F5A24'
  };
  const LETRA = "'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', system-ui, sans-serif";
  const CURSIVA = "'Fraunces', Georgia, 'Times New Roman', serif";

  async function letrasListas() {
    if (typeof document === 'undefined' || !document.fonts) return;
    try {
      await Promise.all([
        document.fonts.load(`italic 500 40px ${CURSIVA}`, 'Rosa Muñoz'),
        document.fonts.load(`700 20px ${LETRA}`, 'SABERES'),
        document.fonts.load(`400 20px ${LETRA}`, 'SABERES'),
        document.fonts.load(`600 20px ${LETRA}`, 'SABERES')
      ]);
    } catch (e) { /* sin las letras de la marca, el navegador usa las de respaldo */ }
  }

  // Texto con espaciado entre letras (canvas no siempre lo soporta: se hace a mano)
  function textoEspaciado(ctx, t, x, y, espacio, alinear = 'center') {
    const letras = Array.from(t);
    const anchos = letras.map(l => ctx.measureText(l).width);
    const total = anchos.reduce((a, b) => a + b, 0) + espacio * (letras.length - 1);
    let px = alinear === 'center' ? x - total / 2 : alinear === 'right' ? x - total : x;
    const antes = ctx.textAlign;
    ctx.textAlign = 'left';
    letras.forEach((l, i) => { ctx.fillText(l, px, y); px += anchos[i] + espacio; });
    ctx.textAlign = antes;
    return total;
  }

  function ajustar(ctx, t, fuente, maximo, ancho, minimo) {
    let tam = maximo;
    for (; tam > minimo; tam -= 1) { ctx.font = fuente(tam); if (ctx.measureText(t).width <= ancho) break; }
    ctx.font = fuente(tam);
    return tam;
  }

  function lineasCanvas(ctx, t, ancho, max = 2) {
    const palabras = t.split(' ');
    const lineas = [];
    let actual = '';
    for (const p of palabras) {
      const prueba = actual ? actual + ' ' + p : p;
      if (actual && ctx.measureText(prueba).width > ancho) { lineas.push(actual); actual = p; } else actual = prueba;
    }
    if (actual) lineas.push(actual);
    if (lineas.length > max) {
      const resto = lineas.slice(max - 1).join(' ');
      let ultima = resto;
      while (ultima.length > 1 && ctx.measureText(ultima + '…').width > ancho) ultima = ultima.slice(0, -1).trim();
      return [...lineas.slice(0, max - 1), ultima + '…'];
    }
    return lineas;
  }

  // El logo de SABERES (globo de diálogo con un brote), centrado en (cx, cy) con tamaño s
  function dibujarLogo(ctx, cx, cy, s, colorGlobo = C.logo, colorBrote = C.leche) {
    if (typeof Path2D === 'undefined') return;
    ctx.save();
    ctx.translate(cx - s / 2, cy - s / 2);
    ctx.scale(s / 48, s / 48);
    ctx.fillStyle = colorGlobo;
    ctx.fill(new Path2D('M24 4C12.4 4 4 11.6 4 21.5c0 5.3 2.5 10 6.6 13.2L9 43l9.2-4.9c1.8.4 3.8.7 5.8.7 11.6 0 20-7.6 20-17.3S35.6 4 24 4z'));
    ctx.strokeStyle = colorBrote; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.stroke(new Path2D('M24 32V21'));
    ctx.fillStyle = colorBrote;
    ctx.fill(new Path2D('M24 22c0-4.5-3-7.5-8-7.5 0 4.5 3 7.5 8 7.5zM24 25c0-4 2.6-7 7.5-7 0 4-2.6 7-7.5 7z'));
    ctx.restore();
  }

  function rombo(ctx, x, y, r, color) {
    ctx.save(); ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // Filete dorado con un rombo al medio:  ——— ◆ ———
  function filete(ctx, cx, y, largo, hueco = 9) {
    ctx.save();
    ctx.strokeStyle = C.oroOsc; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(cx - largo, y); ctx.lineTo(cx - hueco, y); ctx.moveTo(cx + hueco, y); ctx.lineTo(cx + largo, y); ctx.stroke();
    rombo(ctx, cx, y, 3.4, C.oro);
    ctx.restore();
  }

  // Guilloche: las líneas onduladas entrelazadas de billetes y diplomas, en la banda del marco
  function bandaGuilloche(ctx, x0, y0, x1, y1, ancho) {
    ctx.save();
    ctx.lineWidth = 0.45;
    const lado = (ax, ay, bx, by, n) => {
      const largo = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / largo, uy = (by - ay) / largo, nx = -uy, ny = ux;
      for (let f = 0; f < 6; f++) {
        ctx.strokeStyle = f % 2 ? 'rgba(169, 122, 28, .55)' : 'rgba(169, 70, 31, .35)';
        ctx.beginPath();
        for (let d = 0; d <= largo; d += 1.5) {
          const o = Math.sin(d / largo * Math.PI * n * 2 + f * Math.PI / 3) * (ancho / 2 - 1.2);
          const px = ax + ux * d + nx * o, py = ay + uy * d + ny * o;
          d ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
    };
    const m = ancho / 2;
    lado(x0, y0 + m, x1, y0 + m, 64);          // arriba
    lado(x0, y1 - m, x1, y1 - m, 64);          // abajo
    lado(x0 + m, y0, x0 + m, y1, 45);          // izquierda
    lado(x1 - m, y0, x1 - m, y1, 45);          // derecha
    ctx.restore();
  }

  // Roseta muy tenue detrás del nombre (como la marca de agua de un diploma)
  function roseta(ctx, cx, cy, R) {
    ctx.save();
    ctx.lineWidth = 0.5;
    for (let k = 0; k < 18; k++) {
      ctx.strokeStyle = k % 2 ? 'rgba(227, 167, 47, .13)' : 'rgba(169, 70, 31, .07)';
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.01) {
        const r = R + Math.sin(a * 12 + k * Math.PI / 9) * 22 + Math.cos(a * 5 - k) * 6;
        const px = cx + Math.cos(a) * r * 1.25, py = cy + Math.sin(a) * r * 0.78;
        a ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function esquina(ctx, x, y, sx, sy) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(sx, sy);
    ctx.strokeStyle = C.oroOsc; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(0, 22); ctx.lineTo(0, 0); ctx.lineTo(22, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, 16); ctx.lineTo(5, 5); ctx.lineTo(16, 5); ctx.stroke();
    rombo(ctx, 0, 0, 3.6, C.oro);
    ctx.restore();
  }

  // Sello dorado: borde dentado, anillo con texto, el logo al centro y dos cintas
  function sello(ctx, cx, cy, r) {
    ctx.save();
    // cintas
    const cinta = (dx, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx + dx * 0.15 - 9, cy + r * 0.55);
      ctx.lineTo(cx + dx - 10, cy + r + 30);
      ctx.lineTo(cx + dx, cy + r + 22);
      ctx.lineTo(cx + dx + 10, cy + r + 30);
      ctx.lineTo(cx + dx * 0.15 + 9, cy + r * 0.55);
      ctx.closePath(); ctx.fill();
    };
    cinta(-20, C.terracotaOsc);
    cinta(20, C.salvia);
    // sombra suave
    ctx.shadowColor = 'rgba(80, 50, 10, .35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.05);
    g.addColorStop(0, '#FBE7B0'); g.addColorStop(0.45, C.oro); g.addColorStop(1, C.oroOsc);
    ctx.fillStyle = g;
    ctx.beginPath();
    const puntas = 56;
    for (let i = 0; i <= puntas * 2; i++) {
      const a = i / (puntas * 2) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.93 : r;
      i ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.fill();
    ctx.shadowColor = 'transparent';
    // anillos
    ctx.strokeStyle = 'rgba(255, 248, 230, .85)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(107, 74, 14, .7)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2); ctx.stroke();
    // texto en círculo
    ctx.fillStyle = '#5B3F0B';
    ctx.font = `700 ${(r * 0.135).toFixed(2)}px ${LETRA}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const frase = 'SABERES · APRENDA · ENSEÑE · DEJE SU HUELLA · ';
    const letras = Array.from(frase);
    letras.forEach((l, i) => {
      const a = i / letras.length * Math.PI * 2 - Math.PI / 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * r * 0.71, cy + Math.sin(a) * r * 0.71);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(l, 0, 0);
      ctx.restore();
    });
    // logo al centro, en un círculo crema
    ctx.fillStyle = C.leche;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2); ctx.fill();
    dibujarLogo(ctx, cx, cy + r * 0.02, r * 0.66);
    ctx.restore();
  }

  function granoDePapel(ctx, w, h, escala) {
    // semilla fija: el papel se ve igual cada vez
    let semilla = 7;
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
    ctx.save();
    for (let i = 0; i < 26000; i++) {
      ctx.fillStyle = azar() > 0.5 ? 'rgba(120, 80, 40, .045)' : 'rgba(255, 255, 255, .25)';
      ctx.fillRect(azar() * w, azar() * h, escala * 0.6, escala * 0.6);
    }
    ctx.restore();
  }

  // Dibuja el certificado completo en un canvas de `ancho` píxeles (proporción A4 horizontal)
  async function dibujarCertificado(datos = {}, ancho = 2970) {
    await letrasListas();
    const nombre = limpiar(datos.aprendiz || datos.nombre || 'Participante', 80);
    const curso = limpiar(datos.cursoTitulo || datos.titulo || 'Curso de SABERES', 150);
    const autor = limpiar(datos.autor || 'Comunidad SABERES', 80);
    const codigo = limpiar(datos.codigo || datos.id || 'SABERES', 50).toUpperCase();
    const fecha = fechaLarga(datos.emitidoEn || datos.fecha);

    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = Math.round(ancho * PT_H / PT_W);
    const ctx = canvas.getContext('2d');
    const S = ancho / PT_W;

    // Papel con una luz cálida al centro
    const fondo = ctx.createRadialGradient(canvas.width / 2, canvas.height * 0.42, canvas.width * 0.05, canvas.width / 2, canvas.height / 2, canvas.width * 0.62);
    fondo.addColorStop(0, '#FFFBF3'); fondo.addColorStop(1, C.papel2);
    ctx.fillStyle = fondo; ctx.fillRect(0, 0, canvas.width, canvas.height);
    granoDePapel(ctx, canvas.width, canvas.height, S);

    ctx.save();
    ctx.scale(S, S);
    ctx.textBaseline = 'alphabetic';
    const cx = PT_W / 2;

    // Marco: borde terracota, banda de guilloche y doble filete dorado
    ctx.strokeStyle = C.terracotaOsc; ctx.lineWidth = 2.2;
    ctx.strokeRect(18, 18, PT_W - 36, PT_H - 36);
    bandaGuilloche(ctx, 22, 22, PT_W - 22, PT_H - 22, 14);
    ctx.strokeStyle = C.oroOsc; ctx.lineWidth = 0.9;
    ctx.strokeRect(38, 38, PT_W - 76, PT_H - 76);
    ctx.lineWidth = 0.5;
    ctx.strokeRect(42, 42, PT_W - 84, PT_H - 84);
    esquina(ctx, 50, 50, 1, 1); esquina(ctx, PT_W - 50, 50, -1, 1);
    esquina(ctx, 50, PT_H - 50, 1, -1); esquina(ctx, PT_W - 50, PT_H - 50, -1, -1);

    roseta(ctx, cx, 262, 150);

    // Marca
    dibujarLogo(ctx, cx, 84, 46);
    ctx.fillStyle = C.tinta; ctx.font = `700 15px ${LETRA}`;
    textoEspaciado(ctx, 'SABERES', cx, 129, 5.2);
    filete(ctx, cx, 146, 70);

    ctx.fillStyle = C.terracotaOsc; ctx.font = `700 10.5px ${LETRA}`;
    textoEspaciado(ctx, 'CERTIFICADO DE APRENDIZAJE', cx, 176, 3.1);

    ctx.textAlign = 'center';
    ctx.fillStyle = C.tinta2; ctx.font = `400 13px ${LETRA}`;
    ctx.fillText('Se otorga con orgullo a', cx, 210);

    // El nombre: lo más grande y lo más bonito de la hoja
    ajustar(ctx, nombre, (t) => `italic 500 ${t}px ${CURSIVA}`, 58, 600, 30);
    ctx.fillStyle = C.terracotaOsc;
    ctx.fillText(nombre, cx, 272);
    filete(ctx, cx, 294, 200, 10);

    ctx.fillStyle = C.tinta2; ctx.font = `400 13px ${LETRA}`;
    ctx.fillText('por aprender, paso a paso, la guía', cx, 326);
    ctx.font = `700 23px ${LETRA}`;
    let lineas = lineasCanvas(ctx, `«${curso}»`, 560, 2);
    if (lineas.length > 1) { ctx.font = `700 20px ${LETRA}`; lineas = lineasCanvas(ctx, `«${curso}»`, 580, 2); }
    ctx.fillStyle = C.tinta;
    lineas.forEach((l, i) => ctx.fillText(l, cx, 360 + i * 27));

    // Firma (izquierda), sello (centro) y fecha (derecha)
    const filaY = 470, colIzq = 222, colDer = PT_W - 222;
    ctx.fillStyle = C.tinta;
    ajustar(ctx, autor, (t) => `italic 500 ${t}px ${CURSIVA}`, 21, 190, 13);
    ctx.fillText(autor, colIzq, filaY);
    ctx.font = `600 15px ${LETRA}`;
    ctx.fillText(fecha, colDer, filaY);
    ctx.strokeStyle = C.tinta3; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(colIzq - 100, filaY + 12); ctx.lineTo(colIzq + 100, filaY + 12);
    ctx.moveTo(colDer - 100, filaY + 12); ctx.lineTo(colDer + 100, filaY + 12); ctx.stroke();
    ctx.fillStyle = C.tinta3; ctx.font = `700 8px ${LETRA}`;
    textoEspaciado(ctx, 'ENSEÑÓ LA GUÍA', colIzq, filaY + 28, 1.8);
    textoEspaciado(ctx, 'FECHA DE EMISIÓN', colDer, filaY + 28, 1.8);

    sello(ctx, cx, 450, 44);

    ctx.fillStyle = C.tinta3; ctx.font = `600 7.5px ${LETRA}`;
    textoEspaciado(ctx, `CERTIFICADO N.º ${codigo}`, cx, PT_H - 52, 1.6);
    ctx.restore();
    return canvas;
  }

  // Imagen del certificado para mostrar en la app (misma pieza que el PDF)
  const vistas = new Map();
  async function imagenCertificado(datos, ancho = 1400) {
    const clave = `${datos.codigo}|${datos.aprendiz}|${ancho}`;
    if (!vistas.has(clave)) vistas.set(clave, dibujarCertificado(datos, ancho).then(c => c.toDataURL('image/jpeg', 0.9)));
    return vistas.get(clave);
  }

  function aUint8(texto) { return Uint8Array.from(Array.from(texto, c => c.charCodeAt(0) & 0xFF)); }

  async function crearPdfCertificadoPremium(datos = {}) {
    const canvas = await dibujarCertificado(datos, 2970);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.92));
    if (!blob) throw new Error('canvas sin JPEG');
    const jpeg = new Uint8Array(await blob.arrayBuffer());
    const nombre = limpiar(datos.aprendiz || datos.nombre || 'Participante', 80);
    const curso = limpiar(datos.cursoTitulo || datos.titulo || 'Curso de SABERES', 150);
    const autor = limpiar(datos.autor || 'Comunidad SABERES', 80);
    const codigo = limpiar(datos.codigo || datos.id || 'SABERES', 50).toUpperCase();
    const fecha = fechaLarga(datos.emitidoEn || datos.fecha);
    // La imagen ocupa la hoja; encima, el texto invisible (modo 3) para buscar y copiar
    const invisible = (t, y) => `BT /F1 12 Tf 3 Tr 1 0 0 1 120 ${y} Tm (${escaparTexto(t)}) Tj ET\n`;
    const flujo = `q ${PT_W} 0 0 ${PT_H} 0 0 cm /Im1 Do Q\n` +
      invisible('SABERES - Certificado de aprendizaje', 470) + invisible(`Se otorga a ${nombre}`, 330) +
      invisible(`por aprender la guía ${curso}`, 260) + invisible(`Enseñó la guía: ${autor}`, 110) +
      invisible(`Fecha de emisión: ${fecha}`, 90) + invisible(`Certificado N.º ${codigo}`, 60);
    const partes = [];
    const offsets = [];
    let largo = 0;
    const poner = (x) => { const b = typeof x === 'string' ? aUint8(x) : x; partes.push(b); largo += b.length; };
    const objeto = (n, cuerpo) => { offsets[n] = largo; poner(`${n} 0 obj\n`); cuerpo(); poner('\nendobj\n'); };
    poner('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    objeto(1, () => poner('<< /Type /Catalog /Pages 2 0 R >>'));
    objeto(2, () => poner('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    objeto(3, () => poner(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PT_W} ${PT_H}] /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >> /Contents 4 0 R >>`));
    objeto(4, () => poner(`<< /Length ${flujo.length} >>\nstream\n${flujo}endstream`));
    objeto(5, () => poner('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
    objeto(6, () => { poner(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); poner(jpeg); poner('\nendstream'); });
    objeto(7, () => poner(`<< /Title (${escaparTexto(`Certificado SABERES - ${curso}`)}) /Author (SABERES) /Subject (Certificado de aprendizaje) /Creator (Plataforma SABERES) >>`));
    const inicioXref = largo;
    let xref = `xref\n0 8\n0000000000 65535 f \n`;
    for (let n = 1; n <= 7; n++) xref += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
    poner(xref + `trailer\n<< /Size 8 /Root 1 0 R /Info 7 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);
    const salida = new Uint8Array(largo);
    let i = 0;
    for (const p of partes) { salida.set(p, i); i += p.length; }
    return salida;
  }

  async function descargarCertificado(datos) {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
    let bytes;
    try { bytes = await crearPdfCertificadoPremium(datos); } catch (e) { console.warn('[SABERES] certificado premium:', e); bytes = crearPdfCertificado(datos); }
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreArchivo(datos);
    enlace.style.display = 'none';
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    return enlace.download;
  }

  raiz.SABERES_CERTIFICADOS = { crearPdfCertificado, crearPdfCertificadoPremium, dibujarCertificado, imagenCertificado, descargarCertificado, nombreArchivo, fechaLarga };
})(typeof window !== 'undefined' ? window : globalThis);
