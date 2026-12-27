/* Favoritos y vistos, con exportar e importar. */
import { rebuildPoints } from "./data.js";
import { renderDetail } from "./detail.js";
import { cardHTML, renderHead } from "./explore.js";
import { sorter } from "./model.js";
import { render, renderRail } from "./shell.js";
import { S, isFav } from "./state.js";
import { exportEst, mergeEst, mutate, parseImport, syncEst } from "./store.js";
import { sym } from "./symbols.js";
import { SAVE_FAIL, placesOf, saveAnd } from "./trips.js";
import { body, toast } from "./ui.js";
import { $, ic, iso, today } from "./util.js";

export function renderSaved() {
    if (S.saved === "favs")
        renderFavs();
    else
        renderSeen();
}

function renderFavs() {
    const favs = placesOf(Object.keys(S.est.favs)).sort(sorter("date"));
    const list = favs.length ? `<div class="row"><button class="btn" id="favmap">${ic("map")}Ver todos en el mapa</button></div><div class="cards">${favs.map(p => cardHTML(p, true)).join("")}</div>` : `<div class="empty"><span class="ei">${ic("heart")}</span><b>Aún no has guardado nada</b><span>Toca el corazón en cualquier sitio.</span></div>`;
    body.innerHTML = list + `<div class="hint" style="margin-top:8px">${ic("info")}<span>Tus favoritos, vistos y salidas se guardan en este navegador. Para pasarlos a otro dispositivo: <button class="linkbtn" id="exp">Exportar</button> · <label class="linkbtn" style="cursor:pointer">Importar<input type="file" id="imp" accept="application/json" hidden></label></span></div>`;
    $("exp").onclick = exportFile;
    $("imp").onchange = e => { if (e.target.files[0])
        importFile(e.target.files[0]); };
}

function renderSeen() {
    const seen = placesOf(Object.entries(S.est.vistos).sort((a, b) => b[1] - a[1]).map(([id]) => id));
    body.innerHTML = seen.length ? `<span class="status">Los sitios que has abierto, del más reciente al más antiguo. En el mapa se ven más claros.</span><div class="cards">${seen.map(p => cardHTML(p, true)).join("")}</div>` : `<div class="empty"><span class="ei">${ic("check")}</span><b>Todavía no has mirado ningún sitio</b></div>`;
}

function exportFile() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(exportEst(), null, 1)], { type: "application/json" }));
    a.download = "donde-vamos-guardados.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function importFile(file) {
    let extra;
    try {
        extra = parseImport(await file.text());
    }
    catch {
        toast("Ese fichero no es válido");
        return;
    }
    saveAnd(e => { Object.assign(e, mergeEst(e, extra)); }, "Guardados importados");
    rebuildPoints();
    render();
}

export function markSeen(id) { mutate(e => { e.vistos[id] = Date.now(); }); }

function setFav(id, on) { return mutate(e => { if (on)
    e.favs[id] = iso(today());
else
    delete e.favs[id]; }); }

export function toggleFav(id) {
    syncEst();
    const on = !isFav(id), ok = setFav(id, on);
    afterFav(id);
    if (!ok) {
        toast(SAVE_FAIL);
        return;
    }
    toast(on ? "Guardado en favoritos" : "Quitado de favoritos", () => {
        setFav(id, !on);
        afterFav(id);
    });
}

function afterFav(id) {
    sym.redraw();
    renderRail();
    if (S.detail === id)
        renderDetail(true);
    body.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach(b => { b.classList.toggle("on", isFav(id)); });
    if (S.section === "saved") {
        renderHead();
        renderSaved();
    }
}
