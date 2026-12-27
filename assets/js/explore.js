/* Sección Explorar: cabecera, búsqueda, filtros y lista. */
import { DMODES, DURS, LAYERS, MES, TYPES } from "./config.js";
import { openDetail } from "./detail.js";
import { colorVar, filterCount, fmtD, fmtMin, fmtRange, iconOf, overlaps, weekend } from "./model.js";
import { savePrefs } from "./prefs.js";
import { renderSaved, toggleFav } from "./saved.js";
import { render, setSnap, snap, snapPx } from "./shell.js";
import { S, isFav, isSeen } from "./state.js";
import { mutate } from "./store.js";
import { sym } from "./symbols.js";
import { createTrip, renderTrips } from "./trips.js";
import { body } from "./ui.js";
import { $, esc, ic, imgUrl, isMobile, iso, norm, today } from "./util.js";
import { fitPts, inView, refresh } from "./view.js";

export function renderHead() {
    const h = $("phead"), mt = $("mtop");
    const mob = isMobile();
    h.style.display = "";
    mt.hidden = !(mob && S.section === "explore");
    if (!mob || S.section !== "explore")
        mt.innerHTML = "";
    if (S.section === "explore") {
        const fc = filterCount();
        const fcm = fc - (S.dmode !== "todo" ? 1 : 0) - (S.maxmin < 300 ? 1 : 0);
        if (mob) {
            mt.innerHTML = `<div class="mt1"><div class="searchbox"><div class="field">${ic("search")}<input type="search" id="q" placeholder="Pueblo, zona o plan" autocomplete="off" aria-label="Buscar" value="${esc(S.qraw || "")}"><button class="ibtn" id="q-clear" aria-label="Borrar" ${S.qraw ? "" : "hidden"}>${ic("x")}</button></div><div class="sugg" id="sugg" role="listbox" hidden></div></div><button class="mfilt ${fcm ? "on" : ""}" data-fp="more" aria-label="Filtros">${ic("sliders-horizontal")}${fcm ? `<span class="n">${fcm}</span>` : ""}</button></div>
      <div class="mrow"><button class="fbtn ${S.dmode !== "todo" ? "on" : ""}" data-fp="date">${ic("calendar")}${S.dmode === "todo" ? "Fechas" : dateLabel()}</button><button class="fbtn ${S.maxmin < 300 ? "on" : ""}" data-fp="dist">${ic("clock")}${S.maxmin < 300 ? "Hasta " + fmtMin(S.maxmin) : "Distancia"}</button><span class="sep"></span>${LAYERS.map(l => `<button class="chip" style="--c:var(${l.c})" data-ly="${l.k}" aria-pressed="${S.layers.has(l.k)}"><span class="d"></span>${l.l}</button>`).join("")}</div>`;
            bindSearch();
            document.querySelector(".mapwrap").style.setProperty("--mtoph", mt.offsetHeight + "px");
            return;
        }
        h.innerHTML = `<div class="p-title"><h1>Explorar</h1></div>
    <div class="searchbox"><div class="field">${ic("search")}<input type="search" id="q" placeholder="Pueblo, zona o plan" autocomplete="off" aria-label="Buscar" value="${esc(S.qraw || "")}"><button class="ibtn" id="q-clear" aria-label="Borrar" ${S.qraw ? "" : "hidden"}>${ic("x")}</button></div><div class="sugg" id="sugg" role="listbox" hidden></div></div>
    <div class="chips" id="chips">${LAYERS.map(l => `<button class="chip" style="--c:var(${l.c})" data-ly="${l.k}" aria-pressed="${S.layers.has(l.k)}"><span class="d"></span>${l.l}</button>`).join("")}</div>
    <div class="fbar"><button class="fbtn ${S.dmode !== "todo" ? "on" : ""}" data-fp="date">${ic("calendar")}${S.dmode === "todo" ? "Fechas" : dateLabel()}</button><button class="fbtn ${S.maxmin < 300 ? "on" : ""}" data-fp="dist">${ic("clock")}${S.maxmin < 300 ? "Hasta " + fmtMin(S.maxmin) : "Distancia"}</button><button class="fbtn ${fc - (S.dmode !== "todo" ? 1 : 0) - (S.maxmin < 300 ? 1 : 0) ? "on" : ""}" data-fp="more">${ic("sliders-horizontal")}Más filtros${(fc - (S.dmode !== "todo" ? 1 : 0) - (S.maxmin < 300 ? 1 : 0)) ? ` <span class="n">${fc - (S.dmode !== "todo" ? 1 : 0) - (S.maxmin < 300 ? 1 : 0)}</span>` : ""}</button></div>`;
        bindSearch();
    }
    else if (S.section === "saved") {
        const nf = Object.keys(S.est.favs).filter(id => S.byId.has(id)).length, ns = Object.keys(S.est.vistos).filter(id => S.byId.has(id)).length;
        h.innerHTML = `<div class="p-title"><h1>Guardados</h1></div><div class="seg"><button data-sv="favs" aria-selected="${S.saved === "favs"}">Favoritos · ${nf}</button><button data-sv="seen" aria-selected="${S.saved === "seen"}">Vistos · ${ns}</button></div>`;
    }
    else if (S.section === "trips")
        h.innerHTML = `<div class="p-title"><h1>Salidas</h1>${S.tripId ? "" : `<button class="btn primary" id="trip-new">${ic("plus")}Nueva</button>`}</div>`;
}

function dateLabel() {
    if (S.dmode === "rango")
        return (S.from ? fmtD(S.from) : "…") + " – " + (S.to ? fmtD(S.to) : "…");
    return DMODES.find(d => d.k === S.dmode).l;
}

function onHeadClick(e) {
    const t = e.target;
    const ly = t.closest("[data-ly]");
    if (ly) {
        const k = ly.dataset.ly;
        S.layers.has(k) ? S.layers.delete(k) : S.layers.add(k);
        savePrefs();
        refresh();
        return;
    }
    const fp = t.closest("[data-fp]");
    if (fp) {
        S.fopen = S.fopen === fp.dataset.fp ? null : fp.dataset.fp;
        renderBody();
        return;
    }
    const sv = t.closest("[data-sv]");
    if (sv) {
        S.saved = sv.dataset.sv;
        renderHead();
        renderBody();
        return;
    }
    if (t.closest("#trip-new")) {
        createTrip();
        return;
    }
}

$("phead").addEventListener("click", onHeadClick);
$("mtop").addEventListener("click", onHeadClick);

/* ===== búsqueda ===== */
let sIdx = -1;

function hl(text, q) {
    const t = String(text);
    const w = q.split(/\s+/)[0];
    const i = norm(t).indexOf(w);
    if (!w || i < 0)
        return esc(t);
    return esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + w.length)) + "</mark>" + esc(t.slice(i + w.length));
}

export function rowHTML(p, attr, extra = "") {
    return `<button class="srow" ${attr}="${esc(p.id)}"><span class="mi ${isSeen(p.id) ? "seen" : ""}" style="--c:${colorVar(p)}">${ic(iconOf(p))}</span><span class="tx"><div class="t">${esc(p.nombre)}</div><div class="m">${p.capa === "evento" ? fmtRange(p) + " · " : ""}${p.municipio ? esc(p.municipio) + " · " : ""}${fmtMin(p._min)}${extra}</div></span>${isFav(p.id) ? `<span class="hearticon">${ic("heart")}</span>` : ""}</button>`;
}

function buildSugg(raw) {
    const sg = $("sugg");
    if (!sg)
        return;
    const q = norm(raw).trim();
    let h = "";
    if (!q) {
        const seen = Object.entries(S.est.vistos).sort((a, b) => b[1] - a[1]).map(([id]) => S.byId.get(id)).filter(Boolean).slice(0, 8);
        if (seen.length)
            h += `<div class="sh">Vistos recientemente<button data-clearseen="1">Borrar</button></div>` + seen.map(p => rowHTML(p, "data-s")).join("");
        if (!h) {
            closeSugg();
            return;
        }
    }
    else {
        const ws = q.split(/\s+/);
        const t0 = iso(today());
        const sites = S.pts.filter(p => ws.every(w => p._h.includes(w)) && !(p.capa === "evento" && (p.fecha_fin || p.fecha_inicio) < t0)).map(p => [p, (norm(p.nombre).startsWith(q) ? 0 : norm(p.nombre).includes(q) ? 1 : 2)]).sort((a, b) => a[1] - b[1] || a[0]._min - b[0]._min).slice(0, 7).map(x => x[0]);
        const places = new Map();
        for (const p of S.pts) {
            for (const f of [p.municipio, p.zona]) {
                if (f && norm(f).includes(q)) {
                    const e = places.get(f) || { name: f, pts: [] };
                    e.pts.push(p);
                    places.set(f, e);
                }
            }
        }
        const pl = [...places.values()].sort((a, b) => (norm(a.name).startsWith(q) ? 0 : 1) - (norm(b.name).startsWith(q) ? 0 : 1) || b.pts.length - a.pts.length).slice(0, 3);
        S._pl = pl;
        if (pl.length)
            h += `<div class="sh">Zonas</div>` + pl.map((x, i) => `<button class="srow" data-z="${i}"><span class="mi">${ic("map-pin")}</span><span class="tx"><div class="t">${hl(x.name, q)}</div><div class="m">${x.pts.length} ${x.pts.length === 1 ? "sitio" : "sitios"} · ir en el mapa</div></span></button>`).join("");
        if (sites.length)
            h += `<div class="sh">Sitios</div>` + sites.map(p => rowHTML(p, "data-s").replace(`<div class="t">${esc(p.nombre)}</div>`, `<div class="t">${hl(p.nombre, q)}</div>`)).join("");
        h += `<button class="srow" data-qall="1"><span class="mi" style="--c:var(--ink2)">${ic("search")}</span><span class="tx"><div class="t">Filtrar por «${esc(raw.trim())}»</div><div class="m">Deja en el mapa solo lo que coincide</div></span></button>`;
    }
    sg.innerHTML = h;
    sg.hidden = false;
    sIdx = -1;
}

export function closeSugg() {
    const sg = $("sugg");
    if (sg)
        sg.hidden = true;
    sIdx = -1;
}

function bindSearch() {
    const q = $("q"), sg = $("sugg");
    if (!q)
        return;
    q.addEventListener("input", e => {
        S.qraw = e.target.value;
        $("q-clear").hidden = !e.target.value;
        buildSugg(e.target.value);
        if (!e.target.value) {
            clearHl();
            if (S.q) {
                S.q = "";
                refresh();
            }
        }
    });
    q.addEventListener("focus", e => {
        buildSugg(e.target.value);
        if (isMobile() && snap > 0)
            setSnap(0);
    });
    q.addEventListener("keydown", e => {
        const opts = [...sg.querySelectorAll(".srow")];
        if (e.key === "ArrowDown" && opts.length) {
            e.preventDefault();
            sIdx = (sIdx + 1) % opts.length;
        }
        else if (e.key === "ArrowUp" && opts.length) {
            e.preventDefault();
            sIdx = (sIdx - 1 + opts.length) % opts.length;
        }
        else if (e.key === "Enter") {
            e.preventDefault();
            if (sIdx >= 0)
                opts[sIdx].click();
            else
                applyQ(q.value);
            return;
        }
        else if (e.key === "Escape") {
            closeSugg();
            q.blur();
            return;
        }
        else
            return;
        opts.forEach((o, i) => o.setAttribute("aria-selected", i === sIdx));
        opts[sIdx] && opts[sIdx].scrollIntoView({ block: "nearest" });
    });
    sg.addEventListener("mousedown", e => e.preventDefault());
    sg.addEventListener("click", e => {
        const t = e.target;
        if (t.closest("[data-clearseen]")) {
            mutate(e => { e.vistos = {}; });
            sym.redraw();
            buildSugg("");
            return;
        }
        const s = t.closest("[data-s]");
        if (s) {
            closeSugg();
            q.blur();
            clearHl();
            openDetail(s.dataset.s, { fly: true });
            return;
        }
        const z = t.closest("[data-z]");
        if (z) {
            const x = S._pl[+z.dataset.z];
            closeSugg();
            q.blur();
            q.value = x.name;
            S.qraw = x.name;
            $("q-clear").hidden = false;
            setHl(x.name, x.pts);
            fitPts(x.pts, 13.5);
            return;
        }
        if (t.closest("[data-qall]"))
            applyQ(q.value);
    });
    $("q-clear").onclick = () => {
        q.value = "";
        S.qraw = "";
        $("q-clear").hidden = true;
        closeSugg();
        clearHl();
        if (S.q) {
            S.q = "";
            refresh();
        }
        q.focus();
    };
}

function applyQ(v) {
    closeSugg();
    const q = $("q");
    if (q)
        q.blur();
    S.q = norm(v).trim();
    S.qraw = v;
    refresh();
    clearHl();
    if (S.q && S.filtered.length) {
        S.follow = false;
        renderList();
        fitPts(S.filtered, 11);
    }
}

function setHl(label, pts) {
    S.hl = { label, ids: new Set(pts.map(p => p.id)) };
    S.follow = true;
    listKey = "";
    sym.redraw();
    renderList();
}

function clearHl() {
    if (!S.hl)
        return;
    S.hl = null;
    listKey = "";
    sym.redraw();
    renderList();
}

/* ===== cuerpo: explorar ===== */
export function renderBody() {
    if (S.section === "explore")
        renderList();
    else if (S.section === "saved")
        renderSaved();
    else
        renderTrips();
}

function fpanelHTML() {
    if (S.fopen === "date")
        return `<div class="fpanel"><div class="grp"><span class="lbl">Fechas de los eventos</span><div class="opts">${DMODES.map(d => `<button class="opt" data-dm="${d.k}" aria-pressed="${S.dmode === d.k}">${d.l}</button>`).join("")}</div>
    ${S.dmode === "rango" ? `<div class="dates"><label>Desde<input type="date" id="d-from" value="${S.from || ""}"></label><label>Hasta<input type="date" id="d-to" value="${S.to || ""}"></label></div>` : ""}
    <span class="status">Solo afecta a los eventos; el resto se muestra siempre.</span></div><div class="foot"><button class="linkbtn" data-fclear="date">Cualquier fecha</button><button class="btn primary" data-fclose="1">Listo</button></div></div>`;
    if (S.fopen === "dist")
        return `<div class="fpanel"><div class="grp"><span class="lbl">Conducción desde casa</span><div class="range"><input type="range" id="maxmin" min="30" max="300" step="15" value="${S.maxmin}" aria-label="Tiempo máximo"><span id="maxmin-l" style="font-weight:700;font-size:13px;white-space:nowrap">${S.maxmin >= 300 ? "Sin límite" : "Hasta " + fmtMin(S.maxmin)}</span></div>
    <div class="opts">${[60, 120, 180, 240].map(m => `<button class="opt" data-mm="${m}" aria-pressed="${S.maxmin === m}">${fmtMin(m)}</button>`).join("")}<button class="opt" data-mm="300" aria-pressed="${S.maxmin >= 300}">Sin límite</button></div></div><div class="foot"><span></span><button class="btn primary" data-fclose="1">Listo</button></div></div>`;
    if (S.fopen === "more")
        return `<div class="fpanel"><div class="grp"><span class="lbl">Tipo de plan · marca los que quieras</span><div class="opts">${TYPES.map(t => `<button class="opt" data-ty="${t.k}" aria-pressed="${S.types.has(t.k)}">${ic(t.i)}${t.l}</button>`).join("")}</div></div>
    ${S.layers.has("ruta") ? `<div class="grp"><span class="lbl">Duración de las escapadas</span><div class="opts">${DURS.map(d => `<button class="opt" data-du="${d.k}" aria-pressed="${S.dur.has(d.k)}">${d.l}</button>`).join("")}</div></div>` : ""}
    <div class="grp"><label class="sw">Solo destacados<input type="checkbox" data-sw="top" ${S.top ? "checked" : ""}></label><label class="sw">Buenos para ir con niños<input type="checkbox" data-sw="ninos" ${S.ninos ? "checked" : ""}></label><label class="sw">Se llega con 7 m<input type="checkbox" data-sw="ac" ${S.ac ? "checked" : ""}></label><label class="sw">Solo gratis<input type="checkbox" data-sw="gratis" ${S.gratis ? "checked" : ""}></label><label class="sw">Ocultar los que ya he mirado<input type="checkbox" data-sw="hideSeen" ${S.hideSeen ? "checked" : ""}></label></div>
    <div class="foot"><button class="linkbtn" data-fclear="more">Borrar</button><button class="btn primary" data-fclose="1">Listo</button></div></div>`;
    return "";
}

function renderFSheet() {
    const fs = $("fsheet"), sc = $("scrim");
    const on = isMobile() && !!S.fopen && S.section === "explore";
    if (!on) {
        fs.hidden = sc.hidden = true;
        fs.innerHTML = "";
        return;
    }
    const title = S.fopen === "date" ? "Fechas" : S.fopen === "dist" ? "Distancia desde casa" : "Filtros";
    const was = !fs.hidden && fs.dataset.open === S.fopen;
    const st = was ? fs.querySelector(".fs-b")?.scrollTop || 0 : 0;
    fs.innerHTML = `<div class="fs-h"><span class="fs-handle"></span><b>${title}</b><button class="ibtn" data-fclose="1" aria-label="Cerrar">${ic("x")}</button></div><div class="fs-b">${fpanelHTML()}</div>`;
    const foot = fs.querySelector(".foot");
    if (foot)
        fs.appendChild(foot);
    fs.dataset.open = S.fopen;
    fs.hidden = sc.hidden = false;
    if (was)
        fs.querySelector(".fs-b").scrollTop = st;
}

/* Wikimedia sirve miniaturas de tamaño fijo: 250 px bastan para la lista. */
function thumbURL(u) { return /\.wikimedia\.org\/.*\/thumb\//.test(u) ? u.replace(/\/\d+px-([^/]*)$/, "/250px-$1") : u; }

function tileHTML(p) {
    if (p.capa === "evento" && p.fecha_inicio) {
        const d = new Date(p.fecha_inicio + "T12:00:00");
        return `<span class="tile" style="--c:${colorVar(p)}"><span class="dt"><b>${d.getDate()}</b><span>${MES[d.getMonth()]}</span></span></span>`;
    }
    const ph = S.photos && S.photos[p.id];
    const src = ph && imgUrl(ph.img);
    if (src)
        return `<span class="tile ph" style="--c:${colorVar(p)}"><img src="${esc(thumbURL(src))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><i>${ic(iconOf(p))}</i></span>`;
    return `<span class="tile" style="--c:${colorVar(p)}">${ic(iconOf(p))}</span>`;
}

export function acBadge(p) {
    return p.ac7m === "si" ? `<span class="b ok">${ic("caravan")}7 m</span>` : p.ac7m === "cerca" ? `<span class="b warn">${ic("caravan")}aparcar cerca</span>` : p.ac7m === "no" ? `<span class="b no">${ic("caravan")}difícil con 7 m</span>` : "";
}

function subOf(p) {
    return p.capa === "evento" ? fmtRange(p) + " · " + esc(p.municipio) : !p.municipio ? esc(p.zona || p.fuente || "") : p.capa === "ruta" ? (p.dias || 1) + (p.dias > 1 ? " días · " : " día · ") + (p.paradas || []).length + " paradas · " + esc(p.zona || p.municipio) : esc(p.municipio) + (p.zona && p.zona !== p.municipio ? ", " + esc(p.zona) : "");
}

export function cardHTML(p, noSeen) {
    const [fa, fb] = weekend(0);
    const wk = p.capa === "evento" && overlaps(p, fa, fb);
    return `<div class="card-i ${isSeen(p.id) && !noSeen ? "seen" : ""} ${S.sel === p.id ? "sel" : ""}" data-card="${esc(p.id)}">${tileHTML(p)}<span class="tx"><div class="t" role="button" tabindex="0">${esc(p.nombre)}</div><div class="m">${subOf(p)}</div><div class="badges"><span class="b">${fmtMin(p._min)}</span>${wk ? '<span class="b hi">Este finde</span>' : ""}${p.ninos ? `<span class="b ok">${ic("baby")}Niños</span>` : ""}${acBadge(p)}${p.precio === "gratis" ? '<span class="b ok">Gratis</span>' : ""}</div></span><button class="heartbtn ${isFav(p.id) ? "on" : ""}" data-fav="${esc(p.id)}" aria-label="Guardar">${ic("heart")}</button></div>`;
}

let listKey = "", lastPk = 0;
export function resetList() { listKey = ""; }

export function renderList(soft) {
    if (S.section !== "explore")
        return;
    if (!S.pts.length) {
        body.innerHTML = `<div class="empty"><span class="ei">${ic("map")}</span><b>Cargando sitios…</b></div>`;
        return;
    }
    const list = S.hl ? S.filtered.filter(p => S.hl.ids.has(p.id)) : S.follow ? inView() : S.filtered;
    S.inView = list;
    const total = S.filtered.length;
    const key = [S.fopen, S.follow, S.sort, S.limit, list.map(p => p.id).join(",")].join("|");
    if (soft && key === listKey)
        return;
    listKey = key;
    const st = body.scrollTop;
    const mob = isMobile();
    const resh = `<div class="reshead"><b>${list.length} ${list.length === 1 ? "sitio" : "sitios"}${S.hl ? " en «" + esc(S.hl.label) + "»" : S.follow ? " en el mapa" : ""}${!S.hl && S.follow && total !== list.length ? `<small>${total} en total con estos filtros</small>` : ""}</b><span style="display:flex;gap:8px;align-items:center"><label class="follow" title="Mostrar solo lo que se ve en el mapa"><input type="checkbox" id="follow" ${S.follow ? "checked" : ""}>Seguir mapa</label><select id="sort" aria-label="Ordenar"><option value="auto" ${S.sort === "auto" ? "selected" : ""}>Eventos primero</option><option value="near" ${S.sort === "near" ? "selected" : ""}>Más cerca</option><option value="date" ${S.sort === "date" ? "selected" : ""}>Por fecha</option><option value="az" ${S.sort === "az" ? "selected" : ""}>A–Z</option></select></span></div>`;
    if (mob) {
        $("phead").innerHTML = resh;
        const pk = snapPx(snap);
        if (pk !== lastPk) {
            lastPk = pk;
            setSnap(snap, true);
        }
    }
    renderFSheet();
    body.innerHTML = (mob ? "" : fpanelHTML() + resh) +
        (list.length ? `<div class="cards">${list.slice(0, S.limit).map(cardHTML).join("")}</div>${list.length > S.limit ? `<button class="btn more" id="more">Mostrar ${Math.min(40, list.length - S.limit)} más</button>` : ""}`
            : total ? `<div class="empty"><span class="ei">${ic("map")}</span><b>Nada en esta zona del mapa</b><span>Hay ${total} sitios con estos filtros en otras zonas.</span><button class="btn primary" id="fitall">${ic("map")}Ver todos en el mapa</button></div>`
                : `<div class="empty"><span class="ei">${ic("search")}</span><b>Ningún resultado</b><span>Prueba a quitar algún filtro, o activa más capas arriba.</span></div>`);
    body.scrollTop = soft ? st : 0;
}

function onBodyClick(e) {
    const t = e.target;
    const fav = t.closest("[data-fav]");
    if (fav) {
        e.stopPropagation();
        toggleFav(fav.dataset.fav);
        return;
    }
    const dm = t.closest("[data-dm]");
    if (dm) {
        S.dmode = dm.dataset.dm;
        savePrefs();
        refresh(true);
        return;
    }
    const mm = t.closest("[data-mm]");
    if (mm) {
        S.maxmin = +mm.dataset.mm;
        savePrefs();
        refresh(true);
        return;
    }
    const ty = t.closest("[data-ty]");
    if (ty) {
        const k = ty.dataset.ty;
        S.types.has(k) ? S.types.delete(k) : S.types.add(k);
        savePrefs();
        refresh(true);
        return;
    }
    const du = t.closest("[data-du]");
    if (du) {
        const k = du.dataset.du;
        S.dur.has(k) ? S.dur.delete(k) : S.dur.add(k);
        refresh(true);
        return;
    }
    const fc = t.closest("[data-fclear]");
    if (fc) {
        if (fc.dataset.fclear === "date") {
            S.dmode = "todo";
            S.from = S.to = null;
        }
        else
            Object.assign(S, { types: new Set(), dur: new Set(), ninos: false, ac: false, gratis: false, hideSeen: false, top: false });
        savePrefs();
        refresh(true);
        return;
    }
    if (t.closest("[data-fclose]")) {
        S.fopen = null;
        renderHead();
        renderList();
        return;
    }
    if (t.closest("#more")) {
        S.limit += 40;
        renderList(true);
        return;
    }
    if (t.closest("#fitall")) {
        fitPts(S.filtered, 10);
        return;
    }
    const card = t.closest("[data-card]");
    if (card) {
        openDetail(card.dataset.card, { fly: true });
        return;
    }
    const op = t.closest("[data-s]");
    if (op) {
        openDetail(op.dataset.s, { fly: true });
        return;
    }
    const tr = t.closest("[data-trip]");
    if (tr) {
        S.tripId = tr.dataset.trip;
        render();
        return;
    }
    if (t.closest("#favmap")) {
        fitPts(Object.keys(S.est.favs).map(id => S.byId.get(id)).filter(Boolean), 10);
    }
}

body.addEventListener("click", onBodyClick);
$("fsheet").addEventListener("click", onBodyClick);
$("phead").addEventListener("click", onBodyClick);

$("scrim").addEventListener("click", () => {
    S.fopen = null;
    renderFSheet();
    renderHead();
});

function onBodyChange(e) {
    const t = e.target;
    if (t.id === "follow") {
        S.follow = t.checked;
        savePrefs();
        renderList();
    }
    if (t.id === "sort") {
        S.sort = t.value;
        savePrefs();
        refresh(true);
    }
    if (t.dataset.sw) {
        S[t.dataset.sw] = t.checked;
        savePrefs();
        refresh(true);
    }
    if (t.id === "d-from") {
        S.from = t.value || null;
        refresh();
    }
    if (t.id === "d-to") {
        S.to = t.value || null;
        refresh();
    }
}

function onBodyInput(e) {
    if (e.target.id === "maxmin") {
        S.maxmin = +e.target.value;
        $("maxmin-l").textContent = S.maxmin >= 300 ? "Sin límite" : "Hasta " + fmtMin(S.maxmin);
        clearTimeout(S._mm);
        S._mm = setTimeout(() => {
            savePrefs();
            refresh();
        }, 150);
    }
}

for (const el of [body, $("fsheet"), $("phead")]) {
    el.addEventListener("change", onBodyChange);
    el.addEventListener("input", onBodyInput);
}

body.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
        const c = e.target.matches(".card-i .t") && e.target.closest("[data-card]");
        if (!c)
            return;
        e.preventDefault();
        openDetail(c.dataset.card, { fly: true });
    }
});

body.addEventListener("mouseover", e => {
    const c = e.target.closest("[data-card]");
    const id = c ? c.dataset.card : null;
    if (id !== S.hov) {
        S.hov = id;
        sym.redraw();
    }
});

body.addEventListener("mouseleave", () => { if (S.hov) {
    S.hov = null;
    sym.redraw();
} });

export function hoverCard(id) {
    body.querySelectorAll(".card-i.hov").forEach(el => el.classList.remove("hov"));
    if (id) {
        const el = body.querySelector(`[data-card="${CSS.escape(id)}"]`);
        if (el)
            el.classList.add("hov");
    }
}

export function showLoadError() {
    body.innerHTML = `<div class="empty"><b>No se pudieron cargar los sitios</b><span>Comprueba la conexión y recarga la página.</span></div>`;
}

/* Foto que ya no existe: se deja el icono. (Los errores de imagen no burbujean: se capturan.) */
document.addEventListener("error", e => {
    const im = e.target;
    if (im instanceof HTMLImageElement && im.closest(".tile.ph")) {
        const t = im.closest(".tile");
        t.classList.remove("ph");
        im.remove();
    }
}, true);
