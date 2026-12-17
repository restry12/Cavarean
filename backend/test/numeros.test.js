// numerosDe: "veinte minutos" y "20 minutos" son lo mismo. Si no, se perdían pasos que la persona sí dijo (sin red)
import assert from "node:assert/strict";
import { test } from "node:test";
import { numerosDe, ordenarGuia } from "../../supabase/functions/api/ia.js";

test("numerosDe: entiende los números dichos en palabras", () => {
  const tiene = (s, ...ns) => ns.forEach((n) => assert.ok(numerosDe(s).has(String(n)), `«${s}» → ${n}`));
  tiene("unos veinte minutos", 20);
  tiene("treinta y cinco minutos", 35);
  tiene("a ciento ochenta grados por cuarenta minutos", 180, 40);
  tiene("doscientos veinte gramos", 220);
  tiene("dos mil quinientos pesos", 2500);
  tiene("mil novecientos sesenta y ocho", 1968);
  tiene("veintidós puntos y una docena de huevos", 22, 12);
  tiene("3 tazas y 1.500 gramos", 3, 1500);
});

test("numerosDe: no junta números que no van juntos", () => {
  assert.ok(!numerosDe("cuatro, cinco huevos").has("9"));
  assert.ok(!numerosDe("veinte minutos y cinco huevos").has("25"));
  assert.ok(!numerosDe("treinta minutos y cinco huevos").has("35"));
});

test("ordenarGuia: conserva el paso con cifras que se dijo en palabras y descarta el inventado", async () => {
  const original = globalThis.fetch, llave = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "llave-prueba";
  const guia = { titulo: "Pan", categoria: "cocina", materiales: ["1/2 kilo de harina"], riesgo: "bajo",
    pasos: [{ texto: "Hornee 20 minutos", ayuda: "x" }, { texto: "Hornee 45 minutos más", ayuda: "x" }] };
  globalThis.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify(guia) } }] });
  try {
    const g = await ordenarGuia("medio kilo de harina y al horno veinte minutos", "Rosa");
    assert.deepEqual(g.pasos, ["Hornee 20 minutos"]);
    assert.deepEqual(g.materiales, ["1/2 kilo de harina"]);
  } finally {
    globalThis.fetch = original;
    if (llave === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = llave;
  }
});
