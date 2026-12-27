/* Salidas: grupos de sitios con fechas. */
import { MES } from "./config.js";
import { renderDetail } from "./detail.js";
import { renderBody, renderHead } from "./explore.js";
import { colorVar, fmtD, fmtMin, fmtRange, mapsURL, overlaps, weekend } from "./model.js";
import { render, renderRail } from "./shell.js";
import { S } from "./state.js";
import { moveStop, mutate } from "./store.js";
import { routeLayer } from "./symbols.js";
import { body, toast } from "./ui.js";
import { $, css, esc, ic } from "./util.js";
import { drawRoute, fitPts, refresh } from "./view.js";

export const SAVE_FAIL = "No se ha podido guardar en este navegador";

const tripById = id => S.est.salidas.find(t => t.id === id);
export const placesOf = ids => ids.map(id => S.byId.get(id)).filter(Boolean);

export function saveAnd(fn, msg, undo) {
    const ok = mutate(fn);
    if (!ok)
        toast(SAVE_FAIL);
    else if (msg)
        toast(msg, undo);
    return ok;
}

function newTrip(p) {
    const [a, b] = p && p.fecha_inicio ? [p.fecha_inicio, p.fecha_fin || p.fecha_inicio] : weekend(0);
    const d = new Date(a + "T12:00:00");
    if (!p || !p.fecha_inicio)
        d.setDate(d.getDate() + 1);
    return { id: crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10), nombre: p ? ("Salida a " + (p.municipio || p.nombre)) : ("Finde del " + d.getDate() + " de " + MES[d.getMonth()]), desde: a, hasta: b, ids: p ? [p.id] : [] };
}

export function createTrip() {
    const t = newTrip(null);
    saveAnd(e => e.salidas.push(t));
    S.tripId = t.id;
    render();
}

export function addToTrip(p, choice) {
    if (!choice)
        return;
    const t = choice === "__new" ? newTrip(p) : tripById(choice);
    if (!t)
        return;
    saveAnd(e => {
        if (choice === "__new") {
            e.salidas.push(t);
            return;
        }
        const x = e.salidas.find(y => y.id === choice);
        if (x && !x.ids.includes(p.id))
            x.ids.push(p.id);
    }, "Añadido a «" + t.nombre + "»");
    renderRail();
    renderDetail(true);
    if (S.section === "trips")
        renderBody();
}

export function tripOptions(id) {
    return `<option value="">A una salida…</option>${S.est.salidas.map(t => `<option value="${esc(t.id)}" ${t.ids.includes(id) ? "disabled" : ""}>${esc(t.nombre)}${t.ids.includes(id) ? " ✓" : ""}</option>`).join("")}<option value="__new">+ Nueva salida</option>`;
}

function tripText(t) {
    const dates = t.desde ? " (" + fmtD(t.desde) + (t.hasta && t.hasta !== t.desde ? " – " + fmtD(t.hasta) : "") + ")" : "";
    return t.nombre + dates + "\n" + placesOf(t.ids).map((p, i) => (i + 1) + ". " + p.nombre + (p.fecha_inicio ? " (" + fmtRange(p) + ")" : "") + " — " + p.municipio + "\n   " + mapsURL(p)).join("\n");
}

export function renderTrips() {
    if (S.tripId) {
        renderTrip();
        return;
    }
    const ts = S.est.salidas;
    if (!ts.length) {
        body.innerHTML = `<div class="hint">${ic("info")}<span>Una salida agrupa sitios con fechas: el evento del sábado, dónde dormir y lo del domingo. Créala con «Nueva» o desde la ficha de cualquier sitio con «A salida».</span></div>`;
        return;
    }
    body.innerHTML = ts.slice().sort((a, b) => (a.desde || "9").localeCompare(b.desde || "9")).map(tripCardHTML).join("");
}

function tripCardHTML(t) {
    const d = t.desde ? new Date(t.desde + "T12:00:00") : null;
    const it = placesOf(t.ids);
    const range = t.desde && t.hasta && t.hasta !== t.desde ? " · " + fmtD(t.desde) + " – " + fmtD(t.hasta) : "";
    return `<button class="trip" data-trip="${esc(t.id)}"><span class="cal ${d ? "" : "none"}">${d ? `<b>${d.getDate()}</b><span>${MES[d.getMonth()]}</span>` : `<b>–</b><span>sin fecha</span>`}</span><span class="tx"><div class="t">${esc(t.nombre)}</div><div class="m">${it.length} ${it.length === 1 ? "sitio" : "sitios"}${range}</div><div class="dots">${it.slice(0, 14).map(p => `<i style="--c:${colorVar(p)}"></i>`).join("")}</div></span>${ic("chevron-right")}</button>`;
}

function stopHTML(p, i, t) {
    const out = p.capa === "evento" && t.desde && !overlaps(p, t.desde, t.hasta || t.desde);
    return `<div class="ti"><span class="stopnum" style="--c:${colorVar(p)}">${i + 1}</span><button class="tx" data-s="${esc(p.id)}"><div class="t">${esc(p.nombre)}</div><div class="m">${p.capa === "evento" ? fmtRange(p) + " · " : ""}${esc(p.municipio)} · ${fmtMin(p._min)}</div>${out ? `<div class="warnline">No coincide con las fechas de la salida</div>` : ""}</button><span class="ord"><button data-up="${i}" aria-label="Subir">${ic("arrow-up")}</button><button data-down="${i}" aria-label="Bajar">${ic("arrow-down")}</button></span><button class="ibtn" data-rmi="${esc(p.id)}" aria-label="Quitar">${ic("x")}</button></div>`;
}

function renderTrip(keep) {
    const t = tripById(S.tripId);
    if (!t) {
        S.tripId = null;
        renderHead();
        renderTrips();
        return;
    }
    const st = body.scrollTop;
    const items = placesOf(t.ids), lost = t.ids.length - items.length;
    const fn = Object.keys(S.est.favs).filter(id => !t.ids.includes(id) && S.byId.has(id));
    body.innerHTML = `<div class="dv"><button class="backbtn" id="t-back">${ic("arrow-left")}Salidas</button>
    <input class="tname" type="text" id="t-name" value="${esc(t.nombre)}" aria-label="Nombre de la salida">
    <div class="dates"><label>Desde<input type="date" id="t-from" value="${esc(t.desde || "")}"></label><label>Hasta<input type="date" id="t-to" value="${esc(t.hasta || "")}"></label></div>
    <div class="row"><button class="btn primary" id="t-map" ${items.length ? "" : "disabled"}>${ic("map")}Ruta en el mapa</button><button class="btn" id="t-copy" ${items.length ? "" : "disabled"}>${ic("copy")}Copiar</button><button class="btn" id="t-del">${ic("trash-2")}Borrar</button></div>
    <div class="h3">Paradas · ${items.length}</div>
    ${items.length ? `<div>${items.map((p, i) => stopHTML(p, i, t)).join("")}</div>` : `<span class="status">Añade sitios desde su ficha con «A salida», o de tus favoritos aquí abajo.</span>`}
    ${lost ? `<span class="status">${lost === 1 ? "Hay 1 sitio guardado que ahora no se puede mostrar" : `Hay ${lost} sitios guardados que ahora no se pueden mostrar`}.</span>` : ""}
    ${fn.length ? `<select id="t-add" aria-label="Añadir de favoritos"><option value="">+ Añadir de tus favoritos…</option>${fn.map(id => `<option value="${esc(id)}">${esc(S.byId.get(id).nombre)}</option>`).join("")}</select>` : ""}</div>`;
    body.scrollTop = keep ? st : 0;
    bindTrip(t.id, items.map(p => p.id));
}

function bindTrip(id, visible) {
    const edit = fn => saveAnd(e => {
        const t = e.salidas.find(x => x.id === id);
        if (t)
            fn(t);
    });
    const editStops = fn => {
        edit(fn);
        renderTrip(true);
        if (S.focus === id)
            focusTrip(id, true);
    };
    $("t-back").onclick = () => {
        S.tripId = null;
        if (S.focus)
            unfocus();
        render();
    };
    let timer;
    const saveName = v => {
        clearTimeout(timer);
        if (tripById(id)?.nombre !== v)
            edit(t => { t.nombre = v; });
    };
    $("t-name").oninput = e => {
        const v = e.target.value || "Salida";
        clearTimeout(timer);
        timer = setTimeout(() => saveName(v), 500);
    };
    $("t-name").onchange = e => saveName(e.target.value || "Salida");
    $("t-from").onchange = e => {
        const v = e.target.value || null;
        edit(t => {
            t.desde = v;
            if (t.hasta && v && t.hasta < v)
                t.hasta = v;
        });
        renderTrip(true);
    };
    $("t-to").onchange = e => {
        const v = e.target.value || null;
        edit(t => {
            t.hasta = v;
            if (t.desde && v && v < t.desde)
                t.desde = v;
        });
        renderTrip(true);
    };
    $("t-map").onclick = () => focusTrip(id);
    $("t-copy").onclick = async () => {
        try {
            await navigator.clipboard.writeText(tripText(tripById(id)));
            toast("Salida copiada como texto");
        }
        catch {
            toast("No se pudo copiar");
        }
    };
    $("t-del").onclick = e => {
        const b = e.currentTarget;
        if (b.dataset.c !== "1") {
            b.dataset.c = "1";
            b.innerHTML = ic("trash-2") + "¿Borrar? Pulsa otra vez";
            return;
        }
        deleteTrip(id);
    };
    const add = $("t-add");
    if (add)
        add.onchange = e => {
            const v = e.target.value;
            if (v)
                editStops(t => { if (!t.ids.includes(v))
                    t.ids.push(v); });
        };
    body.querySelectorAll("[data-rmi]").forEach(b => b.onclick = () => editStops(t => { t.ids = t.ids.filter(x => x !== b.dataset.rmi); }));
    body.querySelectorAll("[data-up],[data-down]").forEach(b => b.onclick = () => {
        const up = b.dataset.up != null;
        editStops(t => { t.ids = moveStop(t.ids, visible, +(up ? b.dataset.up : b.dataset.down), up ? -1 : 1); });
    });
}

function deleteTrip(id) {
    const idx = S.est.salidas.findIndex(t => t.id === id), gone = S.est.salidas[idx];
    if (!gone)
        return;
    if (S.focus === id)
        unfocus();
    S.tripId = null;
    saveAnd(e => { e.salidas = e.salidas.filter(t => t.id !== id); }, "Salida borrada", () => {
        saveAnd(e => { if (!e.salidas.some(t => t.id === id))
            e.salidas.splice(idx, 0, gone); });
        render();
    });
    render();
}

function focusTrip(id, noFit) {
    const t = tripById(id);
    if (!t)
        return;
    S.focus = id;
    const pts = placesOf(t.ids);
    refresh();
    drawRoute(pts.map(p => ({ nombre: p.nombre, lat: p.lat, lng: p.lng, _c: colorVar(p) })), css("--sign"));
    $("focusbar").innerHTML = `<span>${esc(t.nombre)}</span><button id="unfocus">Ver todo</button>`;
    $("focusbar").hidden = false;
    $("unfocus").onclick = unfocus;
    if (!noFit)
        fitPts(pts, 11);
}

function unfocus() {
    S.focus = null;
    $("focusbar").hidden = true;
    routeLayer.clearLayers();
    refresh();
}
