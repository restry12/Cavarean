// Archivos que manda cualquiera, y llaves del equipo. Sin base ni red.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import ffmpeg from "ffmpeg-static";
import { videoLimpio } from "../src/cursos.js";
import { borrarMedia } from "../src/media.js";
import { adivinable } from "../src/palabras.js";
import { llavesDelEquipo, quienEsDelEquipo } from "../src/rutas/admin.js";
import { palabrasDe } from "../src/rutas/usuarios.js";
import { esPersonal } from "../src/rutas/voz.js";
import { errorSinDatos, telefonoOculto } from "../src/util.js";

const correr = promisify(execFile);
let dir;
before(async () => { dir = await mkdtemp(path.join(tmpdir(), "saberes-prueba-")); });
after(() => rm(dir, { recursive: true, force: true }));

test("video: se publica sin la ubicación ni el aparato con que se grabó", async () => {
  const original = path.join(dir, "original.mp4");
  await correr(ffmpeg, ["-y", "-f", "lavfi", "-i", "color=c=red:s=64x64:d=1", "-f", "lavfi", "-i", "sine=d=1", "-shortest",
    "-movflags", "use_metadata_tags", "-metadata", "location=-33.4569-070.6483/", "-metadata", "com.apple.quicktime.model=iPhone de Marta", original]);
  const antes = (await readFile(original)).toString("latin1");
  assert.ok(antes.includes("-33.4569") && antes.includes("iPhone de Marta"), "el original sí los trae");
  const limpio = (await videoLimpio(original, path.join(dir, "limpio.mp4"))).toString("latin1");
  assert.ok(limpio.length > 500);
  assert.ok(!limpio.includes("-33.4569") && !limpio.includes("iPhone de Marta"));
});

test("un «video» que en realidad es una lista no hace que el servidor abra otras direcciones", async () => {
  let visitas = 0;
  const trampa = http.createServer((_q, r) => { visitas++; r.end(); });
  await new Promise((r) => trampa.listen(0, r));
  const lista = path.join(dir, "lista.mp4");
  await writeFile(lista, `#EXTM3U\n#EXTINF:1,\nhttp://localhost:${trampa.address().port}/secreto.ts\n#EXT-X-ENDLIST\n`);
  await assert.rejects(videoLimpio(lista, path.join(dir, "no.mp4")));
  await new Promise((r) => trampa.close(r));
  assert.equal(visitas, 0);
});

test("borrar en Supabase: si no confirma, es un error (y se reintenta); si ya no estaba, no", async () => {
  const antes = { fetch: globalThis.fetch, url: process.env.SUPABASE_URL, llave: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.SUPABASE_URL = "https://x.supabase.co"; process.env.SUPABASE_SERVICE_ROLE_KEY = "k";
  const url = "https://x.supabase.co/storage/v1/object/public/media/c-abc.mp3";
  try {
    globalThis.fetch = async () => new Response("{}", { status: 503 });
    await assert.rejects(borrarMedia(url), /503/);
    globalThis.fetch = async () => new Response('{"error":"not_found"}', { status: 400 });
    await borrarMedia(url);
    globalThis.fetch = async () => new Response("{}", { status: 200 });
    await borrarMedia(url);
  } finally {
    globalThis.fetch = antes.fetch;
    for (const [k, v] of [["SUPABASE_URL", antes.url], ["SUPABASE_SERVICE_ROLE_KEY", antes.llave]]) v === undefined ? delete process.env[k] : process.env[k] = v;
  }
});

test("llaves del equipo: cada persona la suya; las cortas no sirven", () => {
  const larga = (x) => x.repeat(24);
  const llaves = llavesDelEquipo({ ADMIN_CLAVES: `renata:${larga("a")}, marcos:${larga("b")},corta:abc,sinnombre`, ADMIN_CLAVE: larga("c") });
  assert.deepEqual(llaves.map((l) => l.quien), ["renata", "marcos", "equipo"]);
  assert.equal(quienEsDelEquipo(`Admin ${larga("b")}`, llaves), "marcos");
  assert.equal(quienEsDelEquipo(`Admin ${larga("c")}`, llaves), "equipo");
  for (const mala of ["Admin abc", `Admin ${larga("z")}`, `Bearer ${larga("a")}`, "", undefined]) assert.equal(quienEsDelEquipo(mala, llaves), null);
});

test("palabra clave: sin relleno y a lo más 4 por frase", () => {
  assert.deepEqual(palabrasDe("Mi palabra clave es CLAVEL."), ["clavel"]);
  assert.equal(palabrasDe("uno dos tres cuatro cinco seis").length, 4);
  assert.ok(adivinable("Girasol") && adivinable("marta", { nombre: "Marta Díaz" }) && adivinable("puentealto", { comuna: "Puente Alto" }));
  assert.ok(!adivinable("quillay", { nombre: "Marta Díaz", comuna: "Puente Alto" }));
});

test("voz: lo que nombra a la persona o dice un teléfono no se guarda como archivo", () => {
  const marta = { nombre: "Marta Díaz" };
  assert.ok(esPersonal("Buenos días, Marta.", marta) && esPersonal("Anoté el número 9 1 2 3 4 5 6 7 8.", marta));
  assert.ok(!esPersonal("Ponga 200 gramos de harina.", marta) && !esPersonal("Hola", { nombre: "" }));
});

test("registros del servidor: sin teléfonos ni datos de la fila", () => {
  assert.equal(telefonoOculto("+56912345678"), "+••••••••678");
  const e = Object.assign(new Error('duplicate key "Marta Díaz"'), { severity: "ERROR", code: "23505", detail: "Key (telefono)=(+56912345678)", table: "usuarios", constraint: "unico" });
  assert.ok(!/Marta|5678/.test(errorSinDatos(e)));
  assert.match(errorSinDatos(e), /23505.*usuarios.*unico/);
});
