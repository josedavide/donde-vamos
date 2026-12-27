/* Reglas sobre los puntos: fechas, distancias, filtros y orden. Sin DOM: se prueba con node --test. */
import { DIA, DURS, HOME, LAYERS, MES, TYPES, TYPE_ICON } from "./config.js";
import { S, isSeen } from "./state.js";
import { iso, today } from "./util.js";

export const layerOf = p => LAYERS.find(l => l.k === p.capa) || LAYERS[2];

export const colorVar = p => "var(" + layerOf(p).c + ")";

export function iconOf(p) {
    if (p.capa === "ruta")
        return "route";
    if (p.capa === "pernocta") {
        const t = p.tipos || [];
        return t.includes("camping") ? "tent" : t.includes("parking") ? "square-parking" : "caravan";
    }
    for (const [t, i] of TYPE_ICON)
        if ((p.tipos || []).includes(t))
            return i;
    return layerOf(p).i;
}

function hav(a, b, c, d) {
    const R = 6371, r = x => x * Math.PI / 180;
    const x = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
}

export function roadKm(p) { return Math.round(hav(HOME.lat, HOME.lng, p.lat, p.lng) * 1.25); }

export function driveMin(p) {
    const km = roadKm(p);
    const near = Math.min(km, 60);
    return Math.round(near / 65 * 60 + Math.max(0, km - 60) / 92 * 60 + 5);
}

export function fmtMin(m) {
    if (m < 60)
        return m + " min";
    const h = Math.floor(m / 60), r = m % 60;
    return h + " h" + (r ? " " + String(r).padStart(2, "0") : "");
}

export function fmtD(s) {
    const d = new Date(s + "T12:00:00");
    return DIA[d.getDay()] + " " + d.getDate() + " " + MES[d.getMonth()];
}

export function fmtRange(p) {
    if (!p.fecha_inicio)
        return "";
    const a = p.fecha_inicio, b = p.fecha_fin || a;
    return a === b ? fmtD(a) : fmtD(a) + " – " + fmtD(b);
}

export function weekend(offset) {
    const t = today();
    const dow = t.getDay();
    const sat = new Date(t);
    if (dow === 0)
        sat.setDate(t.getDate() - 1);
    else if (dow !== 6)
        sat.setDate(t.getDate() + (6 - dow));
    sat.setDate(sat.getDate() + 7 * offset);
    const fri = new Date(sat);
    fri.setDate(sat.getDate() - 1);
    const sun = new Date(sat);
    sun.setDate(sat.getDate() + 1);
    return [iso(fri), iso(sun)];
}

function dateWindow() {
    const t = iso(today());
    if (S.dmode === "finde")
        return weekend(0);
    if (S.dmode === "prox")
        return weekend(1);
    if (S.dmode === "30") {
        const e = today();
        e.setDate(e.getDate() + 30);
        return [t, iso(e)];
    }
    if (S.dmode === "rango")
        return [S.from || t, S.to || "2099-12-31"];
    return [t, "2099-12-31"];
}

export const overlaps = (p, a, b) => {
    const ini = p.fecha_inicio, fin = p.fecha_fin || ini;
    return !!ini && fin >= a && ini <= b;
};

export function matches(p) {
    if (S.focus) {
        const tr = S.est.salidas.find(t => t.id === S.focus);
        return !!tr && tr.ids.includes(p.id);
    }
    if (!S.layers.has(p.capa))
        return false;
    if (p.capa === "evento") {
        const [a, b] = dateWindow();
        if (!overlaps(p, a, b))
            return false;
    }
    if (p.capa === "ruta" && S.dur.size) {
        const d = +p.dias || 1;
        if (![...S.dur].some(k => DURS.find(x => x.k === k).f(d)))
            return false;
    }
    if (S.types.size) {
        const want = new Set();
        for (const k of S.types)
            for (const t of TYPES.find(x => x.k === k).t)
                want.add(t);
        if (!(p.tipos || []).some(t => want.has(t)))
            return false;
    }
    if (S.maxmin < 300 && p._min > S.maxmin)
        return false;
    if (S.ninos && !p.ninos)
        return false;
    if (S.ac && !(p.ac7m === "si" || p.ac7m === "cerca"))
        return false;
    if (S.gratis && p.precio !== "gratis")
        return false;
    if (S.hideSeen && isSeen(p.id))
        return false;
    if (S.top && p.nivel === 2)
        return false;
    if (S.q && !S.q.split(/\s+/).every(w => p._h.includes(w)))
        return false;
    return true;
}

export function sorter(mode) {
    const rank = p => p.capa === "evento" ? 0 : p.capa === "ruta" ? 1 : 2;
    if (mode === "near")
        return (a, b) => a._min - b._min;
    if (mode === "az")
        return (a, b) => a.nombre.localeCompare(b.nombre, "es");
    if (mode === "date")
        return (a, b) => (a.fecha_inicio || "9999").localeCompare(b.fecha_inicio || "9999") || a._min - b._min;
    return (a, b) => {
        if (a.capa === "evento" && b.capa === "evento")
            return a.fecha_inicio.localeCompare(b.fecha_inicio) || a._min - b._min;
        return rank(a) - rank(b) || a._min - b._min;
    };
}

export function filterCount() {
    return S.types.size + S.dur.size + (S.ninos ? 1 : 0) + (S.ac ? 1 : 0) + (S.gratis ? 1 : 0) + (S.hideSeen ? 1 : 0) + (S.top ? 1 : 0) + (S.dmode !== "todo" ? 1 : 0) + (S.maxmin < 300 ? 1 : 0);
}

export function photoURL(p) { return "https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(p.nombre + " " + (p.municipio || "")); }

export function nearDo(p, maxKm, n) {
    return S.pts.filter(x => (x.capa === "visita" || x.capa === "naturaleza") && x.ninos && x.id !== p.id).map(x => [x, hav(p.lat, p.lng, x.lat, x.lng)]).filter(x => x[1] < maxKm).sort((a, b) => (a[1] + (a[0].nivel === 2 ? 6 : 0)) - (b[1] + (b[0].nivel === 2 ? 6 : 0))).slice(0, n);
}

export function nearest(p, capa, n) {
    const t = iso(today());
    return S.pts.filter(x => x.capa === capa && x.id !== p.id && (capa !== "evento" || (x.fecha_fin || x.fecha_inicio) >= t)).map(x => [x, hav(p.lat, p.lng, x.lat, x.lng)]).sort((a, b) => a[1] - b[1]).slice(0, n).filter(x => x[1] < 35);
}

export function mapsURL(p) { return "https://www.google.com/maps/dir/?api=1&destination=" + p.lat + "," + p.lng; }
