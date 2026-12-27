/* Ficha de un sitio. La dirección (#id) refleja la ficha abierta, para poder compartirla y volver atrás. */
import { Z, map } from "./basemap.js";
import { DIA, MES } from "./config.js";
import { acBadge, rowHTML } from "./explore.js";
import { colorVar, fmtMin, fmtRange, iconOf, layerOf, mapsURL, nearDo, nearest, photoURL, roadKm } from "./model.js";
import { markSeen, toggleFav } from "./saved.js";
import { renderRail, setCSnap, setSnap, snap } from "./shell.js";
import { S, isFav } from "./state.js";
import { pulse, routeLayer, sym } from "./symbols.js";
import { addToTrip, tripOptions } from "./trips.js";
import { body } from "./ui.js";
import { $, css, esc, httpUrl, ic, imgUrl, isMobile } from "./util.js";
import { centerOn, drawRoute, fitPts, lvlHint } from "./view.js";

const stopColor = t => t === "pernocta" ? "var(--pe)" : t === "evento" ? "var(--ev)" : t === "naturaleza" ? "var(--na)" : "var(--vi)";

export function openDetail(id, opts = {}) {
    const p = S.byId.get(id);
    if (!p)
        return;
    if (opts.nav !== false)
        pushHash(id);
    const opener = document.activeElement;
    if (!S.detail)
        lastFocus = opener;
    S.sel = id;
    markSeen(id);
    S.detail = id;
    renderDetail();
    $("card").focus({ preventScroll: true });
    sym.redraw();
    renderRail();
    body.querySelectorAll(".card-i.sel").forEach(e => e.classList.remove("sel"));
    body.querySelectorAll(`[data-card="${CSS.escape(id)}"]`).forEach(e => e.classList.add("sel"));
    if (p.capa === "ruta") {
        const st = drawRoute((p.paradas || []).map(s => ({ ...s, _c: stopColor(s.tipo) })), css("--ru"));
        if (st)
            fitPts(st, 11);
    }
    else {
        if (!S.focus)
            routeLayer.clearLayers();
        pulse();
        if (opts.fly)
            centerOn(p.lat, p.lng);
        else if (!map.getBounds().pad(-.1).contains([p.lat, p.lng]))
            centerOn(p.lat, p.lng, Z());
    }
    if (isMobile()) {
        $("app").classList.add("detail");
        setCSnap(0);
        $("card").scrollTop = 0;
        lvlHint();
    }
}

export function closeDetail(nav = true) {
    if (!S.detail)
        return;
    if (nav)
        popHash();
    S.detail = null;
    S.sel = null;
    $("card").hidden = true;
    $("app").classList.remove("detail");
    if (isMobile()) {
        setSnap(snap, true);
        lvlHint();
    }
    if (!S.focus)
        routeLayer.clearLayers();
    sym.redraw();
    body.querySelectorAll(".card-i.sel").forEach(e => e.classList.remove("sel"));
    if (lastFocus && lastFocus.isConnected)
        lastFocus.focus({ preventScroll: true });
    lastFocus = null;
}

function heroHTML(p) {
    const ph = S.photos && S.photos[p.id];
    const src = ph && imgUrl(ph.img);
    if (src)
        return `<figure class="photo"><img src="${esc(src)}" alt="" referrerpolicy="no-referrer"><figcaption>Foto: <a href="${esc(httpUrl(ph.src) || p.url)}" target="_blank" rel="noopener">${esc(ph.site || p.fuente || "fuente")}</a></figcaption></figure>`;
    return heroFallback(p);
}

function heroFallback(p) {
    let inner;
    if (p.capa === "evento" && p.fecha_inicio) {
        const d = new Date(p.fecha_inicio + "T12:00:00");
        inner = `<div class="dtile"><div class="w">${DIA[d.getDay()]}</div><div class="d">${d.getDate()}</div><div class="mo">${MES[d.getMonth()]}</div></div>`;
    }
    else
        inner = `<div class="big">${ic(iconOf(p))}</div>`;
    const multi = p.capa === "evento" && p.fecha_fin && p.fecha_fin !== p.fecha_inicio ? Math.round((new Date(p.fecha_fin) - new Date(p.fecha_inicio)) / 864e5) + 1 : 0;
    const tag = p.capa === "ruta" ? (p.dias || 1) + (p.dias > 1 ? " días" : " día") : multi ? multi + " días" : layerOf(p).l;
    return `<div class="hero" style="--c:${colorVar(p)}">${inner}<span class="tag">${esc(tag)}</span></div>`;
}

export function renderDetail(keep) {
    const p = S.byId.get(S.detail);
    if (!p) {
        S.detail = null;
        $("card").hidden = true;
        return;
    }
    const id = p.id;
    const card = $("card");
    const st = card.scrollTop;
    const sleep = p.capa !== "pernocta" ? nearest(p, "pernocta", 4) : [];
    const kids = nearDo(p, 25, 6);
    const evs = p.capa !== "evento" ? nearest(p, "evento", 3).filter(x => x[1] < 30) : [];
    const near = (arr, title) => arr.length ? `<div class="h3">${title}</div><div class="near">${arr.map(([x, d]) => rowHTML(x, "data-s", " · " + (d < 1 ? "<1" : Math.round(d)) + " km")).join("")}</div>` : "";
    const itin = p.capa === "ruta" ? (() => {
        const s = p.paradas || [];
        const days = [...new Set(s.map(x => x.dia || 1))].sort((a, b) => a - b);
        const fu = (p.fuentes || []).map(f => ({ ...f, url: httpUrl(f?.url) })).filter(f => f.url);
        return `<div class="h3">Itinerario${p.km_total ? " · unos " + p.km_total + " km" : ""}</div><div class="itin">${days.map(d => `<span class="dl">Día ${d}</span>${s.map((x, i) => [x, i]).filter(([x]) => (x.dia || 1) === d).map(([x, i]) => `<button class="rstop" data-stop="${i}"><span class="stopnum" style="--c:${stopColor(x.tipo)}">${i + 1}</span><span><b>${esc(x.nombre)}</b>${x.tipo === "pernocta" ? ' <span class="b ok">Dormir</span>' : ""}${x.nota ? `<br><span class="rn">${esc(x.nota)}</span>` : ""}</span></button>`).join("")}`).join("")}</div>
    ${fu.length ? `<div class="h3">Contado por autocaravanistas</div><div class="row">${fu.map(f => `<a class="btn" href="${esc(f.url)}" target="_blank" rel="noopener">${ic("external-link")}${esc(f.nombre || "Fuente")}</a>`).join("")}</div>` : ""}`;
    })() : "";
    card.innerHTML = `<div class="chandle" aria-hidden="true"></div><button class="x" id="back" aria-label="Cerrar">${ic("x")}</button><div class="dv">
    ${heroHTML(p)}<span class="kicker" style="--c:${colorVar(p)}">${esc((p.tipos || []).slice(0, 3).join(" · ") || layerOf(p).l)}</span><h2>${esc(p.nombre)}</h2>
    <div class="where"><span>${ic("map-pin")}${esc(p.municipio)}${p.zona && p.zona !== p.municipio ? ", " + esc(p.zona) : ""}${p.aprox ? ' <span class="aprox" title="Coordenadas del centro del pueblo">· ubicación aproximada</span>' : ""}</span><span>${ic("clock")}${fmtMin(p._min)} · ~${roadKm(p)} km</span></div>
    <div class="acts"><button class="act ${isFav(id) ? "on" : ""}" data-fav="${esc(id)}" aria-pressed="${isFav(id)}">${ic("heart")}${isFav(id) ? "Guardado" : "Guardar"}</button>
      <a class="act" href="${photoURL(p)}" target="_blank" rel="noopener">${ic("image")}Fotos</a>
      <label class="act">${ic("calendar-days")}A salida<select id="d-trip" aria-label="Añadir a una salida">${tripOptions(id)}</select></label>
      <a class="act" href="${esc(mapsURL(p))}" target="_blank" rel="noopener">${ic("navigation")}Cómo llegar</a></div>
    ${p.fecha_inicio ? `<div class="whenbox">${ic("calendar")}<span>${fmtRange(p)}${p.horario ? `<br><span class="rn">${esc(p.horario)}</span>` : ""}</span></div>` : ""}
    <div class="badges">${p.ninos ? `<span class="b ok">${ic("baby")}Bueno con niños</span>` : '<span class="b">Más para adultos</span>'}${acBadge(p) || '<span class="b">7 m: sin datos</span>'}${p.precio === "gratis" ? '<span class="b ok">Gratis</span>' : p.precio_txt ? `<span class="b">${esc(p.precio_txt)}</span>` : ""}</div>
    ${p.archivado ? `<div class="tip">${ic("info")}<span>Copia de tus guardados: este sitio ya no aparece en los datos actuales.</span></div>` : ""}<p>${esc(p.descripcion)}</p>${p.consejo ? `<div class="tip">${ic("info")}<span>${esc(p.consejo)}</span></div>` : ""}${itin}
    <dl class="facts">${p.temporada ? `<dt>Temporada</dt><dd>${esc(p.temporada)}</dd>` : ""}${!p.fecha_inicio && p.horario ? `<dt>Horario</dt><dd>${esc(p.horario)}</dd>` : ""}<dt>Fuente</dt><dd>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.fuente || "Web")}</a> · revisado ${esc(p.verificado || "")}` : esc(p.fuente || "—")}</dd></dl>
    ${near(sleep, "Dónde dormir cerca")}${near(kids, "Qué hacer cerca con niños")}${near(evs, "Eventos cerca")}</div>`;
    card.hidden = false;
    card.scrollTop = keep ? st : 0;
    $("back").onclick = () => closeDetail();
    const hero = card.querySelector("figure.photo img");
    if (hero)
        hero.onerror = () => { hero.closest("figure").outerHTML = heroFallback(p); };
    $("d-trip").onchange = e => addToTrip(p, e.target.value);
    card.querySelectorAll("[data-stop]").forEach(b => b.onclick = () => {
        const s = p.paradas[+b.dataset.stop];
        if (s)
            centerOn(s.lat, s.lng, 12);
    });
}

$("card").addEventListener("click", e => {
    const f = e.target.closest("[data-fav]");
    if (f) {
        toggleFav(f.dataset.fav);
        return;
    }
    const s = e.target.closest("[data-s]");
    if (s)
        openDetail(s.dataset.s, { fly: true });
});

document.addEventListener("keydown", e => { if (e.key === "Escape" && S.detail && document.activeElement !== $("q"))
    closeDetail(); });

let lastFocus = null;

const hashId = () => { try {
    return decodeURIComponent(location.hash.slice(1));
}
catch {
    return "";
} };

/* Abrir la primera ficha añade una entrada al historial (así "atrás" la cierra); cambiar de ficha la reutiliza. */
function pushHash(id) {
    try {
        const u = "#" + encodeURIComponent(id);
        if (S.detail)
            history.replaceState(history.state, "", u);
        else
            history.pushState({ dv: 1 }, "", u);
    }
    catch { /* sin historial */ }
}

function popHash() {
    try {
        if (history.state && history.state.dv)
            history.back();
        else
            history.replaceState(null, "", location.pathname + location.search);
    }
    catch { /* sin historial */ }
}

export function openFromHash() {
    const id = hashId();
    if (id && id !== S.detail && S.byId.has(id))
        openDetail(id, { fly: true, nav: false });
}

addEventListener("popstate", () => { if (hashId())
    openFromHash();
else
    closeDetail(false); });
