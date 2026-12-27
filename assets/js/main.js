/* Arranque de la app. */
import { loadAreas, loadPhotos, loadPlaces, rebuildPoints } from "./data.js";
import { openFromHash, renderDetail } from "./detail.js";
import { renderBody, resetList, showLoadError } from "./explore.js";
import { restorePrefs } from "./prefs.js";
import { applyStyle, render, renderRail, setPW, setSnap } from "./shell.js";
import { S } from "./state.js";
import { mutate, onExternalChange, syncEst } from "./store.js";
import { loadIcons } from "./symbols.js";
import { $, isMobile } from "./util.js";
import { refresh } from "./view.js";

function showAll() {
    resetList();
    refresh();
    renderRail();
    if (S.section !== "explore")
        renderBody();
    if (S.detail)
        renderDetail(true);
}

async function start() {
    syncEst();
    restorePrefs();
    setPW(S.pw);
    $("app").classList.toggle("collapsed", S.collapsed);
    loadIcons();
    applyStyle();
    render();
    onExternalChange(() => {
        rebuildPoints();
        showAll();
    });
    // fotos y áreas se piden a la vez, pero no retrasan los sitios; si fallan, la app sigue sin ellas
    const photos = loadPhotos().catch(() => null);
    const areas = getAreas();
    try {
        await loadPlaces();
    }
    catch {
        showLoadError();
        return;
    }
    showAll();
    if (isMobile())
        setSnap(1, true);
    openFromHash();
    await areas;
    mutate(() => { }); // guarda copia de los sitios de favoritos y salidas antiguos
    showAll();
    openFromHash();
    await photos;
    showAll();
}

const getAreas = () => loadAreas().catch(() => null);
start();

if ("serviceWorker" in navigator)
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
