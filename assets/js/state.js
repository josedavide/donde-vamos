/* Estado de la interfaz. Los datos del usuario (S.est) solo se cambian desde store.js. */
import { LAYERS } from "./config.js";

export const S = { pts: [], byId: new Map(), layers: new Set(LAYERS.map(l => l.k)), types: new Set(), dur: new Set(), dmode: "todo", from: null, to: null, maxmin: 300,
    ninos: false, ac: false, gratis: false, hideSeen: false, top: false, q: "", hl: null, sort: "auto", follow: true, sel: null, hov: null, focus: null, fopen: null, limit: 40,
    section: "explore", detail: null, saved: "favs", tripId: null, style: "mapa", pw: 400, collapsed: false,
    est: { favs: {}, vistos: {}, salidas: [], sitios: {} }, photos: {}, filtered: [], inView: [] };

export const isFav = id => !!S.est.favs[id], isSeen = id => !!S.est.vistos[id];
