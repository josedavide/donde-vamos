/* Preferencias de la interfaz ("dv-ui"): capas, filtros, orden y tamaño del panel. */
import { BASES } from "./basemap.js";
import { LAYERS } from "./config.js";
import { S } from "./state.js";

export function savePrefs() {
    try {
        localStorage.setItem("dv-ui", JSON.stringify({ layers: [...S.layers], types: [...S.types], dmode: S.dmode === "rango" ? "todo" : S.dmode, maxmin: S.maxmin, ninos: S.ninos, ac: S.ac, gratis: S.gratis, hideSeen: S.hideSeen, top: S.top, sort: S.sort, follow: S.follow, style: S.style, pw: S.pw, collapsed: S.collapsed }));
    }
    catch (e) { }
}

export function restorePrefs() {
    try {
        const f = JSON.parse(localStorage.getItem("dv-ui") || "null");
        if (!f)
            return;
        Object.assign(S, { layers: new Set(f.layers && f.layers.length ? f.layers : LAYERS.map(l => l.k)), types: new Set(f.types || []), dmode: f.dmode || "todo", maxmin: +f.maxmin || 300, ninos: !!f.ninos, ac: !!f.ac, gratis: !!f.gratis, hideSeen: !!f.hideSeen, top: !!f.top, sort: f.sort || "auto", follow: f.follow !== false, style: BASES[f.style] ? f.style : "mapa", pw: +f.pw || 400, collapsed: !!f.collapsed });
    }
    catch (e) { }
}
