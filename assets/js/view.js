/* Encuadre, qué puntos se ven y refresco general tras cambiar un filtro. */
import { Z, baseR, map } from "./basemap.js";
import { renderHead, renderList } from "./explore.js";
import { matches, sorter } from "./model.js";
import { CSNAPS, VH } from "./shell.js";
import { S, isFav } from "./state.js";
import { routeLayer, sym } from "./symbols.js";
import { $, isMobile } from "./util.js";

/* toTop: la lista vuelve arriba (cambio de filtro) en vez de conservar la posición. */
export function refresh(toTop = false) {
    S.filtered = S.pts.filter(matches).sort(sorter(S.sort));
    sym.redraw();
    lvlHint();
    renderHead();
    if (S.section === "explore")
        renderList(!toTop);
}

let mvT;

map.on("moveend", () => {
    clearTimeout(mvT);
    mvT = setTimeout(() => {
        lvlHint();
        if (S.section === "explore" && S.follow)
            renderList(true);
    }, 150);
});

function sheetH() {
    const el = S.detail ? $("card") : $("panel");
    return el && !el.hidden && isMobile() ? el.getBoundingClientRect().height + (S.detail ? 0 : $("rail").offsetHeight - 20) : 0;
}

export function fitPts(pts, maxZoom) {
    if (!pts.length)
        return;
    const pad = isMobile() ? { paddingTopLeft: [20, (parseInt(getComputedStyle($("mtop")).height) || 0) + 24], paddingBottomRight: [20, sheetH() + 24] } : { paddingTopLeft: [40, 60], paddingBottomRight: [S.detail ? 480 : 70, 40] };
    map.flyToBounds(L.latLngBounds(pts.map(p => [p.lat, p.lng])), { ...pad, maxZoom: maxZoom || 11, duration: .5 });
}

export function centerOn(lat, lng, zoom) {
    const z = zoom || Math.max(Z(), 10.5);
    let ox = 0, oy = 0;
    if (isMobile()) {
        const h = S.detail ? Math.round(VH() * CSNAPS[0]) : sheetH();
        oy = Math.round(h / 2) - 20;
    }
    else if (S.detail)
        ox = 210;
    const pt = map.project([lat, lng], z).add([ox, oy]);
    map.flyTo(map.unproject(pt, z), z, { duration: .5 });
}

const LVL2_Z = 9;
export function shown(p) { return (S.hl && S.hl.ids.has(p.id)) || p.nivel !== 2 || Z() >= LVL2_Z || !!S.q || S.sel === p.id || isFav(p.id) || !!S.focus; }

export function inView() {
    const b = map.getBounds();
    return S.filtered.filter(p => shown(p) && b.contains([p.lat, p.lng]));
}

export function lvlHint() {
    const mh = $("mhint");
    if (!mh)
        return;
    if (Z() >= LVL2_Z || S.q) {
        mh.hidden = true;
        return;
    }
    const b = map.getBounds();
    const n = S.filtered.reduce((c, p) => c + (p.nivel === 2 && !shown(p) && b.contains([p.lat, p.lng]) ? 1 : 0), 0);
    mh.hidden = !n || (isMobile() && !!S.detail);
    mh.textContent = isMobile() ? `+${n} al acercarte` : `Acércate: +${n} sitios de la zona`;
}

export function drawRoute(pts, col) {
    routeLayer.clearLayers();
    const st = pts.filter(s => typeof s.lat === "number");
    if (st.length < 2)
        return null;
    L.polyline(st.map(s => [s.lat, s.lng]), { renderer: baseR, color: col, weight: 3.5, opacity: .9, dashArray: "8 7", interactive: false }).addTo(routeLayer);
    st.forEach((s, i) => L.marker([s.lat, s.lng], { zIndexOffset: 2000, keyboard: false, icon: L.divIcon({ className: "", html: `<span class="stopnum" style="--c:${s._c || col}">${i + 1}</span>`, iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(routeLayer).bindTooltip((s.dia ? "Día " + s.dia + " · " : "") + s.nombre, { direction: "top", className: "tt", offset: [0, -10] }));
    return st;
}
