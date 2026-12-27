import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const disk = new Map();
let full = false;
globalThis.localStorage = {
  getItem: k => disk.has(k) ? disk.get(k) : null,
  setItem: (k, v) => { if (full) throw new Error("QuotaExceeded"); disk.set(k, String(v)); },
};
const { S } = await import("../assets/js/state.js");
const store = await import("../assets/js/store.js");
const model = await import("../assets/js/model.js");
const { httpUrl, imgUrl, esc } = await import("../assets/js/util.js");

const place = (id, extra = {}) => ({ id, nombre: id, capa: "visita", tipos: ["castillo"], lat: 42, lng: 2, municipio: "X", url: "https://x.es/", ...extra });
const saved = () => JSON.parse(disk.get("dv-est"));
function reset(...places) {
  full = false; disk.clear(); S.byId = new Map(places.map(p => [p.id, p])); store.syncEst();
  Object.assign(S, { est: store.emptyEst?.() ?? { favs: {}, vistos: {}, salidas: [], sitios: {} } });
}

test("httpUrl solo acepta direcciones web", () => {
  assert.equal(httpUrl("javascript:alert(1)"), "");
  assert.equal(httpUrl(" JaVaScRiPt:alert(1)"), "");
  assert.equal(httpUrl("java\nscript:alert(1)"), "");
  assert.equal(httpUrl("data:text/html,x"), "");
  assert.equal(httpUrl("Hotel de plein air & Camping"), "");
  assert.equal(httpUrl(null), "");
  assert.equal(httpUrl("lecrinvert.fr"), "https://lecrinvert.fr/");
  assert.equal(httpUrl("http://a.es/b?c=1"), "http://a.es/b?c=1");
  assert.equal(imgUrl("http://a.es/f.jpg"), "https://a.es/f.jpg");
  assert.equal(esc(`<a b="c">'&`), "&lt;a b=&quot;c&quot;&gt;&#39;&amp;");
});

test("lo guardado en otra pestaña no se pierde", () => {
  reset(place("a"), place("b"));
  store.mutate(e => { e.favs.a = "2026-01-01"; });
  const other = saved(); other.favs.b = "2026-01-02"; disk.set("dv-est", JSON.stringify(other));
  store.mutate(e => { e.vistos.a = 1; });
  assert.deepEqual(Object.keys(saved().favs).sort(), ["a", "b"]);
});

test("si el navegador no guarda, se dice y se conserva en memoria", () => {
  reset(place("a"), place("b"));
  full = true;
  assert.equal(store.mutate(e => { e.favs.a = "2026-01-01"; }), false);
  full = false;
  assert.equal(store.mutate(e => { e.favs.b = "2026-01-01"; }), true);
  assert.deepEqual(Object.keys(saved().favs).sort(), ["a", "b"]);
});

test("un sitio guardado conserva su copia cuando sale de los datos", () => {
  reset(place("ev", { capa: "evento", fecha_inicio: "2026-01-01", fecha_fin: "2026-01-02" }));
  store.mutate(e => { e.favs.ev = "2026-01-01"; });
  S.byId = new Map();
  store.mutate(e => { e.vistos.z = 1; });
  assert.equal(saved().sitios.ev.fecha_inicio, "2026-01-01");
  store.mutate(e => { delete e.favs.ev; });
  assert.deepEqual(saved().sitios, {});
});

test("un guardado dañado se aparta en vez de borrarse", () => {
  reset(); disk.set("dv-est", "{roto");
  store.syncEst();
  assert.equal(disk.get("dv-est-roto"), "{roto");
  assert.deepEqual(S.est.salidas, []);
});

test("importar corrige datos mal formados y rechaza ficheros ajenos", () => {
  const e = store.parseImport(JSON.stringify({ favs: { a: 5 }, vistos: { a: "x", b: 7 }, salidas: [
    { id: "1", nombre: "A", desde: 5, hasta: "2026-13-45", ids: ["a", 3, "a"] }, { nombre: "sin id" }, null, { id: "1" }],
    sitios: { a: { capa: "visita", lat: 1, lng: 1, nombre: "A", url: "javascript:1" }, b: { lat: "x" } } }));
  assert.match(e.favs.a, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(e.vistos, { b: 7 });
  assert.deepEqual(e.salidas, [{ id: "1", nombre: "A", desde: null, hasta: null, ids: ["a"] }]);
  assert.equal(e.sitios.a.url, "");
  assert.equal(e.sitios.b, undefined);
  for (const bad of ["{}", "[]", "null", "5", "{"]) assert.throws(() => store.parseImport(bad));
});

test("al unir gana lo que ya había", () => {
  const cur = store.normalizeEst({ favs: { a: "2026-01-01" }, vistos: { a: 9 }, salidas: [{ id: "1", nombre: "mía", ids: [] }] });
  const m = store.mergeEst(cur, store.normalizeEst({ favs: { a: "2020-01-01", b: "2026-02-02" }, vistos: { a: 3 }, salidas: [{ id: "1", nombre: "otra" }, { id: "2", nombre: "nueva" }] }));
  assert.equal(m.favs.a, "2026-01-01"); assert.ok(m.favs.b); assert.equal(m.vistos.a, 9);
  assert.deepEqual(m.salidas.map(t => t.nombre), ["mía", "nueva"]);
});

test("reordenar no elimina los sitios que no se pueden mostrar", () => {
  assert.deepEqual(store.moveStop(["oculto", "a", "b"], ["a", "b"], 0, 1), ["oculto", "b", "a"]);
  assert.deepEqual(store.moveStop(["a", "oculto", "b"], ["a", "b"], 1, -1), ["b", "oculto", "a"]);
  assert.deepEqual(store.moveStop(["a", "b"], ["a", "b"], 0, -1), ["a", "b"]);
});

test("fin de semana: viernes a domingo, también en domingo y en cambio de año", t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 30, 10) });
  assert.deepEqual(model.weekend(0), ["2027-01-01", "2027-01-03"]);
  t.mock.timers.setTime(new Date(2027, 0, 3, 10).getTime());
  assert.deepEqual(model.weekend(0), ["2027-01-01", "2027-01-03"]);
  assert.deepEqual(model.weekend(1), ["2027-01-08", "2027-01-10"]);
});

test("filtros", t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 5, 10, 10) });
  const prep = p => ({ ...p, _min: model.driveMin(p), _h: p.nombre });
  const ev = prep(place("fira", { capa: "evento", tipos: ["feria"], fecha_inicio: "2026-06-01", fecha_fin: "2026-06-09" }));
  const cas = prep(place("castell", { ninos: true, precio: "gratis", ac7m: "cerca", nivel: 2 }));
  assert.equal(model.matches(ev), false, "evento pasado");
  assert.equal(model.matches({ ...ev, fecha_fin: "2026-06-10" }), true, "acaba hoy");
  assert.equal(model.matches(cas), true);
  const only = (k, v, p, r) => { const old = S[k]; S[k] = v; assert.equal(model.matches(p), r, k); S[k] = old; };
  only("types", new Set(["castillo"]), cas, true);
  only("types", new Set(["agua"]), cas, false);
  only("gratis", true, cas, true);
  only("ac", true, cas, true);
  only("top", true, cas, false);
  only("maxmin", 30, cas, false);
  only("q", "cast", cas, true);
  only("q", "cast mar", cas, false);
  only("layers", new Set(["evento"]), cas, false);
});

test("cada módulo exporta todo lo que otros le piden", () => {
  const dir = new URL("../assets/js/", import.meta.url), exported = {}, asked = [];
  for (const f of readdirSync(dir)) {
    const src = readFileSync(new URL(f, dir), "utf8");
    // una sola declaración puede exportar varios nombres: const a = ..., b = ...
    exported[f] = [...src.matchAll(/^export (?:async )?(?:function|class|const|let) ([^;{]*)/gm)].map(m => m[1]).join("\n");
    for (const m of src.matchAll(/^import \{([^}]*)\} from "\.\/([\w-]+\.js)";/gm)) for (const n of m[1].split(",")) asked.push([f, m[2], n.trim()]);
  }
  assert.ok(asked.length > 100);
  for (const [from, to, name] of asked) assert.ok(exported[to].split(/[^\w$]+/).includes(name), `${from}: ${to} no exporta ${name}`);
});
