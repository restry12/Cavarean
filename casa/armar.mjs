// Arma la página /hogar de SABERES: npm run armar [carpeta de salida]. Lo que sale se guarda en el repo: Vercel publica public/ tal cual.
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const aqui = path.dirname(fileURLToPath(import.meta.url)), src = path.join(aqui, 'src'), sale = path.resolve(process.argv[2] || path.join(aqui, '../public/hogar'));
fs.mkdirSync(sale, { recursive: true }); for (const f of fs.readdirSync(sale)) if (/^casa-.*\.js$/.test(f)) fs.unlinkSync(path.join(sale, f));
const r = await build({ entryPoints: { casa: path.join(src, 'entrada.js') }, outdir: sale, entryNames: '[name]-[hash]', chunkNames: 'casa-[hash]', bundle: true, minify: true, format: 'esm', splitting: true, metafile: true, legalComments: 'none', plugins: fs.existsSync(path.join(src, 'memoria-saberes.js')) ? [real] : [], target: ['es2022'] });
const salidas = Object.entries(r.metafile.outputs).map(([f, o]) => ({ f: path.basename(f), ...o })), entrada = salidas.find((o) => o.entryPoint).f, casa = salidas.filter((o) => o.bytes > 2e4).map((o) => o.f);
const fuente = (n, f, mas) => `@font-face{font-family:"${n}";${mas};font-display:swap;src:url(/fuentes/${f}) format("woff2")}`, deSitio = fs.readdirSync(path.join(sale, '../fuentes')), cual = (a) => deSitio.find((f) => f.startsWith(a)) || (() => { throw new Error('Falta la fuente ' + a); })();
let h = fs.readFileSync(path.join(src, 'indice.html'), 'utf8');
const cambia = (a, b) => { if (!(a instanceof RegExp ? a.test(h) : h.includes(a))) throw new Error('indice.html cambió y ya no trae: ' + a); h = h.replace(a, b); };
cambia('/*FUENTES*/', fuente('Fraunces', cual('fraunces-italic-latin-a'), 'font-style:italic;font-weight:100 900') + fuente('Atkinson Hyperlegible Next', cual('atkinson-hyperlegible-next-normal-latin-c'), 'font-weight:200 800'));
cambia(/"PORTADA:movil"/, '"/hogar/movil.webp"'); cambia(/"PORTADA:ancha"/, '"/hogar/ancha.webp"');
cambia('</title>', `</title><meta name="robots" content="noindex"><link rel="icon" href="/iconos/icono-192.png"><link rel="preload" as="image" href="/hogar/movil.webp" media="(max-aspect-ratio:9/10)">${casa.map((f) => `<link rel="modulepreload" href="/hogar/${f}">`).join('')}`);
cambia('<a class="s" href="#">Volver al chat</a>', '<a class="s" href="/">Ir a SABERES</a>'); cambia('</div></div>\n<main id="chat"', '</div><a class="s ancho" id="todas" href="/hogar/?lista" hidden></a></div>\n<main id="chat"');
cambia(/<main id="chat"[\s\S]*?<\/main>/, ''); cambia('<div id="nota">Prototipo. Rosa y sus historias son inventadas.</div>', '<div id="nota" hidden>Ejemplo. Rosa y sus historias son inventadas.</div>'); cambia('<script>/*JS*/</script>', `<script src="/medicion.js" defer></script><script type="module" src="/hogar/${entrada}"></script>`);
fs.writeFileSync(path.join(sale, 'index.html'), h); for (const p of ['movil', 'ancha']) fs.copyFileSync(path.join(src, 'portadas', p + '.webp'), path.join(sale, p + '.webp'));
console.log(sale, fs.readdirSync(sale).map((f) => `${f} ${Math.round(fs.statSync(path.join(sale, f)).size / 1024)} KB`).join(' · '));
