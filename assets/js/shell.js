/* Armazón: controles del mapa, barra lateral, panel y hojas deslizantes del móvil. */
import { BASES, map } from "./basemap.js";
import { LAYERS, SECTIONS } from "./config.js";
import { closeDetail, renderDetail } from "./detail.js";
import { closeSugg, renderBody, renderHead } from "./explore.js";
import { locateMe } from "./locate.js";
import { savePrefs } from "./prefs.js";
import { S } from "./state.js";
import { $, ic, isMobile } from "./util.js";
import { fitPts } from "./view.js";

let baseLayers = [];

export function applyStyle() {
    for (const l of baseLayers)
        l.remove();
    if (!BASES[S.style])
        S.style = "mapa";
    baseLayers = BASES[S.style].mk();
    for (const l of baseLayers)
        l.addTo(map);
    renderStylePop();
}

$("m-style").innerHTML = ic("layers");
$("m-in").innerHTML = ic("plus");
$("m-out").innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M5 12h14"/></svg>';
$("m-home").innerHTML = ic("locate-fixed");
$("m-fit").innerHTML = ic("map");
$("m-in").onclick = () => map.zoomIn();
$("m-out").onclick = () => map.zoomOut();
$("m-home").onclick = locateMe;
$("m-fit").onclick = () => fitPts(S.filtered, 10);
$("m-style").title = "Tipo de mapa";
$("m-home").title = "Dónde estoy";
$("m-home").setAttribute("aria-label", "Dónde estoy");
$("m-fit").title = "Encuadrar todos los resultados";

function renderStylePop() {
    $("stylepop").innerHTML = `<span class="lbl">Tipo de mapa</span>` + Object.entries(BASES).map(([k, b]) => `<button data-st="${k}" aria-pressed="${S.style === k}"><span class="th" style="background-image:url(${b.th})"></span>${b.l}</button>`).join("");
}

export function closeStylePop() { $("stylepop").hidden = true; }

$("m-style").onclick = e => {
    e.stopPropagation();
    $("stylepop").hidden = !$("stylepop").hidden;
};

$("stylepop").onclick = e => {
    e.stopPropagation();
    const b = e.target.closest("[data-st]");
    if (b) {
        S.style = b.dataset.st;
        savePrefs();
        applyStyle();
    }
};

document.addEventListener("click", e => {
    if (!e.target.closest(".mapctl"))
        closeStylePop();
    if (!e.target.closest(".searchbox"))
        closeSugg();
});

$("legend").innerHTML = LAYERS.map(l => `<span><i class="d" style="--c:var(${l.c})"></i>${l.l}</span>`).join("") + `<span><i class="d" style="--c:var(--hi);border-radius:2px;transform:rotate(45deg)"></i>Casa</span><span style="opacity:.8">Más claro = ya mirado</span>`;

export function renderRail() {
    const nf = Object.keys(S.est.favs).filter(id => S.byId.has(id)).length, nt = S.est.salidas.length;
    $("rail").innerHTML = `<div class="logo" title="¿Adónde vamos?"><img src="assets/icon.svg" alt="" width="40" height="40"></div>` + SECTIONS.map(s => `<button data-sec="${s.k}" aria-selected="${S.section === s.k}">${ic(s.i)}${s.l}${s.k === "saved" && nf ? `<span class="cnt">${nf}</span>` : s.k === "trips" && nt ? `<span class="cnt">${nt}</span>` : ""}</button>`).join("") +
        `<span class="sp"></span><button class="tog" id="p-tog" aria-label="${S.collapsed ? "Mostrar panel" : "Ocultar panel"}" title="${S.collapsed ? "Mostrar panel" : "Ocultar panel"}">${ic(S.collapsed ? "panel-left-open" : "panel-left-close")}</button>`;
}

$("rail").addEventListener("click", e => {
    const b = e.target.closest("[data-sec]");
    if (b) {
        const k = b.dataset.sec;
        if (S.section === k && !S.detail && S.collapsed) {
            setCollapsed(false);
            return;
        }
        S.section = k;
        if (S.collapsed)
            setCollapsed(false);
        render();
        if (isMobile()) {
            if (S.detail)
                closeDetail();
            setSnap(k === "explore" ? snap : 1, true);
        }
        return;
    }
    if (e.target.closest("#p-tog"))
        setCollapsed(!S.collapsed);
});

function setCollapsed(c) {
    S.collapsed = c;
    $("app").classList.toggle("collapsed", c);
    savePrefs();
    renderRail();
    setTimeout(() => map.invalidateSize(), 60);
}

export function setPW(w) {
    w = Math.max(320, Math.min(Math.round(w), Math.min(620, innerWidth - 300)));
    S.pw = w;
    $("app").style.setProperty("--pw", w + "px");
}

(function () {
    const r = $("resizer");
    r.addEventListener("pointerdown", e => {
        e.preventDefault();
        r.setPointerCapture(e.pointerId);
        r.classList.add("drag");
        const x0 = e.clientX, w0 = S.pw;
        const mv = ev => { setPW(w0 + ev.clientX - x0); };
        const up = () => {
            r.classList.remove("drag");
            r.removeEventListener("pointermove", mv);
            r.removeEventListener("pointerup", up);
            savePrefs();
            map.invalidateSize();
        };
        r.addEventListener("pointermove", mv);
        r.addEventListener("pointerup", up);
    });
    r.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft") {
            setPW(S.pw - 24);
            savePrefs();
            map.invalidateSize();
        }
        if (e.key === "ArrowRight") {
            setPW(S.pw + 24);
            savePrefs();
            map.invalidateSize();
        }
    });
    r.addEventListener("dblclick", () => {
        setPW(400);
        savePrefs();
        map.invalidateSize();
    });
})();

export const CSNAPS = [.58, .94];
export let snap = 1, csnap = 0;
export function VH() { return $("app").clientHeight || innerHeight; }
function avail() { return VH() - $("rail").offsetHeight; }
function peekH() { return $("handle").offsetHeight + $("phead").offsetHeight + 10; }

export function snapPx(i) {
    const top = (parseInt(getComputedStyle($("mtop")).height) || 0) + 12;
    return i === 0 ? peekH() : i === 1 ? Math.round(avail() * .5) : avail() - top;
}

export function setSnap(i, silent) {
    snap = Math.max(0, Math.min(2, i));
    const p = $("panel");
    p.style.setProperty("--sh", (snapPx(snap) + 20) + "px");
    p.classList.toggle("locked", snap < 2);
    $("app").classList.toggle("sheetfull", snap === 2);
    if (!("ResizeObserver" in window))
        document.querySelector(".mapwrap").style.setProperty("--peek", snapPx(Math.min(snap, 1)) + "px");
    if (!silent)
        setTimeout(() => map.invalidateSize({ pan: false }), 300);
}

export function setCSnap(i) {
    csnap = Math.max(0, Math.min(1, i));
    const c = $("card");
    c.style.setProperty("--ch", Math.round(VH() * CSNAPS[csnap]) + "px");
    c.classList.toggle("locked", csnap < 1);
}

/* --peek sigue la altura REAL de la hoja (también durante el arrastre), para que los controles del mapa queden pegados a ella. */
if ("ResizeObserver" in window) {
    const mw = document.querySelector(".mapwrap");
    new ResizeObserver(() => {
        if (!isMobile())
            return;
        const h = $("panel").offsetHeight - 20;
        if (h > 0 && snap < 2)
            mw.style.setProperty("--peek", h + "px");
        $("app").classList.toggle("sheethigh", h > avail() * .62);
    }).observe($("panel"));
}

if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(() => { if (isMobile())
        setSnap(snap, true); });

let swallowClick = false;

document.addEventListener("click", e => { if (swallowClick) {
    e.stopPropagation();
    e.preventDefault();
    swallowClick = false;
} }, true);

function makeSheet(el, opts) {
    let y0, h0, on = false, moved = false, touch = false;
    const start = (y, isTouch, e) => {
        if (!isMobile() || !opts.canStart(e))
            return;
        on = true;
        moved = false;
        touch = isTouch;
        y0 = y;
        h0 = el.getBoundingClientRect().height;
    };
    const move = (y, e) => {
        if (!on)
            return;
        const dy = y0 - y;
        if (!moved) {
            if (Math.abs(dy) < 8)
                return;
            if (opts.atMax() && dy > 0) {
                on = false;
                return;
            }
            moved = true;
            el.classList.add("dragging");
        }
        if (e.cancelable)
            e.preventDefault();
        el.style.setProperty(opts.v, Math.max(opts.min(), Math.min(opts.max(), h0 + dy)) + "px");
    };
    const end = (y, e) => {
        if (!on)
            return;
        on = false;
        el.classList.remove("dragging");
        const h = el.getBoundingClientRect().height;
        if (moved) {
            swallowClick = true;
            setTimeout(() => swallowClick = false, 120);
            opts.settle(h, y0 - y);
        }
        else
            opts.tap(e);
    };
    el.addEventListener("touchstart", e => start(e.touches[0].clientY, true, e), { passive: true });
    el.addEventListener("touchmove", e => move(e.touches[0].clientY, e), { passive: false });
    el.addEventListener("touchend", e => end(e.changedTouches[0].clientY, e), { passive: true });
    el.addEventListener("touchcancel", e => end(e.changedTouches[0].clientY, e), { passive: true });
    el.addEventListener("pointerdown", e => {
        if (e.pointerType !== "mouse" || e.button !== 0)
            return;
        start(e.clientY, false, e);
    });
    el.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse" || touch)
            return;
        move(e.clientY, e);
    });
    el.addEventListener("pointerup", e => {
        if (e.pointerType !== "mouse" || touch)
            return;
        end(e.clientY, e);
    });
}

makeSheet($("panel"), { v: "--sh", min: () => peekH(), max: () => avail() - 20, atMax: () => snap === 2,
    canStart: e => {
        if (e.target.closest("select,input,textarea,.sugg"))
            return false;
        const inBody = e.target.closest(".p-body");
        return !(inBody && snap === 2 && $("pbody").scrollTop > 0);
    },
    settle: (h, dy) => {
        h -= 20;
        const sn = [peekH(), avail() * .5, avail()];
        let best = 0;
        sn.forEach((v, i) => { if (Math.abs(v - h) < Math.abs(sn[best] - h))
            best = i; });
        if (Math.abs(dy) > 60 && best === snap)
            best = dy > 0 ? Math.min(2, snap + 1) : Math.max(0, snap - 1);
        setSnap(best);
    },
    tap: e => { if (e.target.closest("#handle,.reshead b"))
        setSnap(snap === 2 ? 0 : snap + 1); } });

makeSheet($("card"), { v: "--ch", min: () => VH() * .2, max: () => VH() * .96, atMax: () => csnap === 1,
    canStart: e => {
        if (e.target.closest("select,input,button,a"))
            return false;
        return !(csnap === 1 && $("card").scrollTop > 0);
    },
    settle: (h, dy) => {
        const fr = h / VH();
        if (fr < .4 && dy < -40) {
            closeDetail();
            return;
        }
        setCSnap(dy > 0 ? 1 : fr > .8 ? 1 : 0);
    },
    tap: e => { if (e.target.closest(".chandle"))
        setCSnap(csnap ? 0 : 1); } });

let wasMob = isMobile();

addEventListener("resize", () => {
    const m = isMobile();
    if (m !== wasMob) {
        wasMob = m;
        render();
        if (S.detail)
            renderDetail(true);
    }
    if (m) {
        setSnap(snap, true);
        if (S.detail)
            setCSnap(csnap);
    }
    else
        setPW(S.pw);
    map.invalidateSize();
});

export function render() {
    renderRail();
    renderHead();
    renderBody();
}
