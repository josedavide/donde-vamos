/* Favoritos, vistos y salidas del usuario. Viven en localStorage ("dv-est").
   Todo cambio pasa por mutate(): vuelve a leer lo guardado (otra pestaña puede haberlo
   cambiado), aplica el cambio y escribe. Devuelve false si el navegador no ha podido guardar. */
import { LAYERS } from "./config.js";
import { S } from "./state.js";
import { httpUrl, iso, today } from "./util.js";

const EST_KEY = "dv-est", MAX_SEEN = 300;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* Copia mínima de cada sitio guardado, para no perderlo cuando sale de los datos (eventos pasados). */
const SNAP_FIELDS = ["id", "nombre", "capa", "tipos", "lat", "lng", "municipio", "zona", "fecha_inicio", "fecha_fin", "horario", "precio", "descripcion", "url", "fuente"];

const emptyEst = () => ({ favs: {}, vistos: {}, salidas: [], sitios: {} });
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const dateOr = x => typeof x === "string" && DATE_RE.test(x) && !isNaN(new Date(x + "T12:00:00")) ? x : null;

function cleanSnap(id, s) {
    if (!isObj(s) || !Number.isFinite(s.lat) || !Number.isFinite(s.lng) || !LAYERS.some(l => l.k === s.capa))
        return null;
    const txt = k => typeof s[k] === "string" ? s[k].slice(0, 600) : null;
    return { id, nombre: txt("nombre") || "Sitio guardado", capa: s.capa, tipos: Array.isArray(s.tipos) ? s.tipos.filter(t => typeof t === "string") : [], lat: s.lat, lng: s.lng,
        municipio: txt("municipio") || "", zona: txt("zona") || "", fecha_inicio: dateOr(s.fecha_inicio), fecha_fin: dateOr(s.fecha_fin), horario: txt("horario"), precio: txt("precio"),
        descripcion: txt("descripcion") || "", url: httpUrl(s.url), fuente: txt("fuente") || "" };
}

/* Convierte cualquier cosa (fichero importado, versión antigua) en un estado válido. */
export function normalizeEst(d) {
    const est = emptyEst();
    if (!isObj(d))
        return est;
    for (const [id, v] of Object.entries(isObj(d.favs) ? d.favs : {}))
        if (v)
            est.favs[id] = dateOr(v) || iso(today());
    for (const [id, v] of Object.entries(isObj(d.vistos) ? d.vistos : {}))
        if (Number.isFinite(+v))
            est.vistos[id] = +v;
    const used = new Set();
    for (const t of Array.isArray(d.salidas) ? d.salidas : []) {
        if (!isObj(t) || (typeof t.id !== "string" && typeof t.id !== "number"))
            continue;
        const id = String(t.id);
        if (!id || used.has(id))
            continue;
        used.add(id);
        est.salidas.push({ id, nombre: String(t.nombre || "Salida").slice(0, 120), desde: dateOr(t.desde), hasta: dateOr(t.hasta), ids: [...new Set((Array.isArray(t.ids) ? t.ids : []).filter(x => typeof x === "string"))] });
    }
    for (const [id, s] of Object.entries(isObj(d.sitios) ? d.sitios : {})) {
        const c = cleanSnap(id, s);
        if (c)
            est.sitios[id] = c;
    }
    return est;
}

/* Une lo importado con lo que ya hay. En caso de duda gana lo que ya estaba. */
export function mergeEst(cur, extra) {
    const vistos = { ...cur.vistos };
    for (const [id, t] of Object.entries(extra.vistos))
        vistos[id] = Math.max(t, vistos[id] || 0);
    return { favs: { ...extra.favs, ...cur.favs }, vistos, salidas: [...cur.salidas, ...extra.salidas.filter(t => !cur.salidas.some(c => c.id === t.id))], sitios: { ...extra.sitios, ...cur.sitios } };
}

export function parseImport(text) {
    const d = JSON.parse(text);
    if (!isObj(d) || !(isObj(d.favs) || isObj(d.vistos) || Array.isArray(d.salidas)))
        throw new Error("no es un fichero de guardados");
    return normalizeEst(d);
}

export function exportEst() { return { v: 3, ...S.est }; }

/* Actualiza las copias de los sitios referenciados y olvida las que ya no se usan. */
function refreshSnaps(est, byId) {
    const sitios = {};
    for (const id of new Set([...Object.keys(est.favs), ...est.salidas.flatMap(t => t.ids)])) {
        const p = byId.get(id);
        if (p)
            sitios[id] = cleanSnap(id, Object.fromEntries(SNAP_FIELDS.map(k => [k, p[k]])));
        else if (est.sitios[id])
            sitios[id] = est.sitios[id];
    }
    est.sitios = sitios;
}

function trimSeen(est) {
    const ks = Object.keys(est.vistos);
    if (ks.length > MAX_SEEN)
        ks.sort((a, b) => est.vistos[a] - est.vistos[b]).slice(0, ks.length - MAX_SEEN).forEach(k => delete est.vistos[k]);
}

let lastRaw;

/* Relee lo guardado si ha cambiado desde fuera. Devuelve true si S.est es nuevo. */
export function syncEst() {
    let raw;
    try {
        raw = localStorage.getItem(EST_KEY);
    }
    catch {
        return false;
    }
    if (raw === lastRaw)
        return false;
    lastRaw = raw;
    if (raw === null) {
        S.est = emptyEst();
        return true;
    }
    try {
        S.est = normalizeEst(JSON.parse(raw));
    }
    catch {
        S.est = emptyEst();
        try {
            localStorage.setItem(EST_KEY + "-roto", raw);
        }
        catch { /* sin sitio para la copia */ }
    }
    return true;
}

function saveEst() {
    refreshSnaps(S.est, S.byId);
    trimSeen(S.est);
    const raw = JSON.stringify(exportEst());
    try {
        localStorage.setItem(EST_KEY, raw);
        lastRaw = raw;
        return true;
    }
    catch {
        return false;
    }
}

export function mutate(fn) {
    syncEst();
    fn(S.est);
    return saveEst();
}

export function onExternalChange(cb) {
    const check = () => { if (syncEst())
        cb(); };
    addEventListener("storage", e => { if (e.key === EST_KEY || e.key === null)
        check(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden)
        check(); });
    addEventListener("pageshow", check);
}

/* Mueve un sitio arriba o abajo entre los visibles, sin tocar los que no se pueden mostrar. */
export function moveStop(ids, visible, i, step) {
    const j = i + step;
    if (j < 0 || j >= visible.length)
        return ids;
    const out = ids.slice(), a = ids.indexOf(visible[i]), b = ids.indexOf(visible[j]);
    [out[a], out[b]] = [out[b], out[a]];
    return out;
}
