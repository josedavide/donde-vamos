/* Puntos del mapa: un único canvas con sprites (rendimiento con miles de puntos). */
import { Z, baseR, map } from "./basemap.js";
import { LAYERS, TYPE_ICON } from "./config.js";
import { openDetail } from "./detail.js";
import { hoverCard, rowHTML } from "./explore.js";
import { ICONS } from "./icons.js";
import { fmtMin, fmtRange, iconOf, sorter } from "./model.js";
import { closeStylePop } from "./shell.js";
import { S, isFav, isSeen } from "./state.js";
import { $, clearCssCache, css, esc } from "./util.js";
import { shown } from "./view.js";

const sprites = new Map(), imgs = new Map();

function iconImg(name) {
    if (imgs.has(name))
        return imgs.get(name);
    const im = new Image();
    im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS["map-pin"]}</svg>`);
    im.onload = () => {
        sprites.clear();
        sym.redraw();
    };
    imgs.set(name, im);
    return im;
}

function hexRGB(h) {
    h = h.replace("#", "");
    if (h.length === 3)
        h = h.split("").map(c => c + c).join("");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function mix(a, b, t) {
    const A = hexRGB(a), B = hexRGB(b);
    return "rgb(" + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",") + ")";
}

const DPR = Math.min(2, window.devicePixelRatio || 1);

function sprite(key, draw, w, h) {
    let s = sprites.get(key);
    if (s)
        return s;
    const c = document.createElement("canvas");
    c.width = w * DPR;
    c.height = h * DPR;
    const g = c.getContext("2d");
    g.scale(DPR, DPR);
    draw(g);
    s = { c, w, h };
    sprites.set(key, s);
    return s;
}

function pinSprite(color, icon, mode, seen) {
    const panel = css("--panel");
    const fill = seen ? mix(color, css("--panel").startsWith("#") ? css("--panel") : "#ffffff", .55) : color;
    if (mode === "dot") {
        return sprite(`d|${color}|${seen}`, g => {
            g.beginPath();
            g.arc(6, 6, 4.5, 0, 7);
            g.fillStyle = fill;
            g.fill();
            g.lineWidth = 1.5;
            g.strokeStyle = panel;
            g.stroke();
        }, 12, 12);
    }
    if (mode === "mini") {
        return sprite(`m|${color}|${icon}|${seen}`, g => {
            g.beginPath();
            g.arc(11, 11, 9, 0, 7);
            g.fillStyle = fill;
            g.fill();
            g.lineWidth = 2;
            g.strokeStyle = panel;
            g.stroke();
            const im = iconImg(icon);
            if (im.complete && im.naturalWidth)
                g.drawImage(im, 5.5, 5.5, 11, 11);
        }, 22, 22);
    }
    return sprite(`p|${color}|${icon}|${seen}`, g => {
        const cx = 17, cy = 15, r = 13;
        g.beginPath();
        g.arc(cx, cy, r, Math.PI * .75, Math.PI * .25, false);
        g.lineTo(cx, cy + r + 7);
        g.closePath();
        g.shadowColor = "rgba(0,0,0,.28)";
        g.shadowBlur = 4;
        g.shadowOffsetY = 2;
        g.fillStyle = fill;
        g.fill();
        g.shadowColor = "transparent";
        g.lineWidth = 2.2;
        g.strokeStyle = panel;
        g.stroke();
        const im = iconImg(icon);
        if (im.complete && im.naturalWidth)
            g.drawImage(im, cx - 8, cy - 8, 16, 16);
    }, 34, 38);
}

function heartSprite() {
    return sprite("heart", g => {
        g.beginPath();
        g.arc(8, 8, 7, 0, 7);
        g.fillStyle = css("--panel");
        g.fill();
        const im = iconImg("heart");
        if (im.complete && im.naturalWidth) {
            g.save();
            g.beginPath();
            g.arc(8, 8, 7, 0, 7);
            g.clip();
            g.fillStyle = css("--fav");
            g.fillRect(0, 0, 16, 16);
            g.drawImage(im, 3.5, 3.5, 9, 9);
            g.restore();
        }
    }, 16, 16);
}

const SymLayer = L.Canvas.extend({
    _updatePaths() { this._drawAll(); },
    redraw() {
        const b = this._bounds;
        if (!b || !this._ctx)
            return;
        const s = b.getSize();
        this._ctx.clearRect(b.min.x, b.min.y, s.x, s.y);
        this._drawAll();
    },
    _drawAll() {
        const g = this._ctx;
        if (!g)
            return;
        const z = Z();
        const mode = z < 7.5 ? "dot" : z < 9.5 ? "mini" : "pin";
        const b = this._bounds;
        if (!b)
            return;
        const pad = 40;
        const list = S.filtered;
        const hits = [];
        const colors = {};
        for (const l of LAYERS)
            colors[l.k] = css(l.c);
        // orden: norte primero; seleccionado al final
        const pts = [];
        for (const p of list) {
            if (!shown(p))
                continue;
            const pt = map.latLngToLayerPoint([p.lat, p.lng]);
            if (pt.x < b.min.x - pad || pt.x > b.max.x + pad || pt.y < b.min.y - pad || pt.y > b.max.y + pad)
                continue;
            pts.push([p, pt]);
        }
        pts.sort((a, c) => a[1].y - c[1].y);
        const selIdx = pts.findIndex(x => x[0].id === S.sel);
        if (selIdx >= 0) {
            pts.push(pts.splice(selIdx, 1)[0]);
        }
        const labelRects = [];
        const showLabels = z >= 11;
        const zs = z < 11.5 ? 1 : z < 13 ? 1.15 : z < 15 ? 1.3 : 1.45;
        const fs = Math.round(11 * Math.min(zs, 1.3));
        g.font = `700 ${fs}px Overpass, system-ui, sans-serif`;
        const lh = fs + 3;
        g.textAlign = "center";
        g.textBaseline = "top";
        const halo = css("--label-halo"), inkc = css("--ink"), hiCol = css("--hi");
        for (const [p, pt] of pts) {
            const seen = isSeen(p.id) && S.sel !== p.id;
            const col = colors[p.capa];
            const sel = S.sel === p.id, hov = S.hov === p.id;
            let sp, ax, ay, hitR;
            const m2 = p.nivel === 2 && !sel && !hov && !isFav(p.id) ? (z < 11 ? "mini" : mode) : mode;
            if (m2 === "dot" && !sel && !hov) {
                sp = pinSprite(col, null, "dot", seen);
                ax = 6;
                ay = 6;
                hitR = 7;
            }
            else if (m2 === "mini" && !sel && !hov) {
                sp = pinSprite(col, iconOf(p), "mini", seen);
                ax = 11;
                ay = 11;
                hitR = 11;
            }
            else {
                sp = pinSprite(col, iconOf(p), "pin", seen);
                ax = 17;
                ay = 35;
                hitR = 15;
            }
            let scale = zs;
            if (sel)
                scale = zs * 1.25;
            else if (hov)
                scale = zs * 1.12;
            const w = sp.w * scale, h = sp.h * scale, x = pt.x - ax * scale, y = pt.y - ay * scale;
            const headY = (ax === 17) ? pt.y - 20 * scale : pt.y;
            const inHl = S.hl ? S.hl.ids.has(p.id) : true;
            if (!inHl)
                g.globalAlpha = .3;
            else if (S.hl) {
                g.beginPath();
                g.arc(pt.x, headY, hitR * scale + 6, 0, 7);
                g.fillStyle = "rgba(242,181,68,.32)";
                g.fill();
                g.lineWidth = 2;
                g.strokeStyle = hiCol;
                g.stroke();
            }
            if (sel) {
                const t = Math.min(1, (performance.now() - pulseT0) / 1700);
                if (t < 1) {
                    g.beginPath();
                    g.arc(pt.x, headY, hitR * scale + 6 + t * 26, 0, 7);
                    g.lineWidth = 3 * (1 - t);
                    g.strokeStyle = `rgba(30,107,92,${(1 - t) * .9})`;
                    g.stroke();
                }
                g.beginPath();
                g.arc(pt.x, headY, hitR * scale + 5, 0, 7);
                g.fillStyle = "rgba(30,107,92,.22)";
                g.fill();
                g.lineWidth = 2.5;
                g.strokeStyle = "rgba(30,107,92,.85)";
                g.stroke();
            }
            g.drawImage(sp.c, x, y, w, h);
            if (!inHl)
                g.globalAlpha = 1;
            if (isFav(p.id) && ax !== 6) {
                const hs = heartSprite();
                g.drawImage(hs.c, pt.x + hitR * scale * .45, headY - hitR * scale - 6, 14, 14);
            }
            hits.push({ id: p.id, x: pt.x, y: headY, r: hitR * scale + 2 });
            if (showLabels || sel || hov) {
                const name = p.nombre.length > 28 ? p.nombre.slice(0, 27) + "…" : p.nombre;
                const tw = g.measureText(name).width + 8;
                const lx = pt.x - tw / 2, ly = pt.y + (ax === 17 ? 5 : ax === 11 ? 12 * scale : 8 * scale);
                if (sel || hov || !labelRects.some(r => lx < r[0] + r[2] && lx + tw > r[0] && ly < r[1] + lh && ly + lh > r[1])) {
                    labelRects.push([lx, ly, tw]);
                    g.lineWidth = 3.5;
                    g.strokeStyle = halo;
                    g.lineJoin = "round";
                    g.strokeText(name, pt.x, ly);
                    g.fillStyle = seen ? css("--muted") : inkc;
                    g.fillText(name, pt.x, ly);
                }
            }
        }
        this._hits = hits;
    }
});

map.addLayer(baseR);
export const sym = new SymLayer({ padding: .5 });
sym.addTo(map);
export const routeLayer = L.layerGroup().addTo(map);

function hitAt(layerPt) {
    const h = sym._hits || [];
    let best = null, bd = 1e9;
    for (let i = h.length - 1; i >= 0; i--) {
        const t = h[i];
        const d = Math.hypot(t.x - layerPt.x, t.y - layerPt.y);
        if (d <= t.r && d < bd) {
            bd = d;
            best = t;
        }
    }
    return best;
}

function hitsNear(layerPt, r) {
    const h = sym._hits || [];
    return h.filter(t => Math.hypot(t.x - layerPt.x, t.y - layerPt.y) <= r).map(t => S.byId.get(t.id)).filter(Boolean);
}

map.on("click", e => {
    const h = hitAt(e.layerPoint);
    if (!h) {
        closeStylePop();
        return;
    }
    const near = hitsNear(e.layerPoint, Z() < 9.5 ? 10 : 14);
    if (near.length <= 1 || near[0].id === S.sel) {
        openDetail(h.id, { fly: false });
        return;
    }
    near.sort(sorter("auto"));
    L.popup({ autoPanPadding: [60, 80], offset: [0, Z() < 9.5 ? -8 : -30] }).setLatLng(S.byId.get(h.id)).setContent(`<div class="pop"><div class="gh">${near.length} sitios aquí</div><div class="gl">${near.map(x => rowHTML(x, "data-pick")).join("")}</div></div>`).openOn(map);
});

map.on("popupopen", e => e.popup.getElement().querySelectorAll("[data-pick]").forEach(b => b.onclick = () => {
    map.closePopup();
    openDetail(b.dataset.pick, { fly: false });
}));

let hovRaf = null;

map.on("mousemove", e => {
    if (hovRaf)
        return;
    hovRaf = requestAnimationFrame(() => {
        hovRaf = null;
        const h = hitAt(e.layerPoint);
        const id = h ? h.id : null;
        map.getContainer().classList.toggle("hit", !!id);
        if (id !== S.hov) {
            S.hov = id;
            sym.redraw();
            hoverCard(id);
        }
        const tip = $("symtip");
        if (id) {
            const p = S.byId.get(id);
            const cp = map.latLngToContainerPoint([p.lat, p.lng]);
            tip.innerHTML = `${esc(p.nombre)}<small>${p.capa === "evento" ? fmtRange(p) + " · " : ""}${esc(p.municipio)} · ${fmtMin(p._min)}</small>`;
            tip.style.left = cp.x + "px";
            tip.style.top = (cp.y - (Z() < 9.5 ? 12 : 40)) + "px";
            tip.hidden = false;
        }
        else
            tip.hidden = true;
    });
});

map.on("mouseout", () => {
    if (S.hov) {
        S.hov = null;
        sym.redraw();
        hoverCard(null);
    }
    $("symtip").hidden = true;
});

let pulseT0 = 0;

export function pulse() {
    pulseT0 = performance.now();
    const tick = () => { if (performance.now() - pulseT0 < 1700) {
        sym.redraw();
        requestAnimationFrame(tick);
    }
    else
        sym.redraw(); };
    requestAnimationFrame(tick);
}

export function loadIcons() {
    for (const n of new Set([...TYPE_ICON.map(x => x[1]), ...LAYERS.map(l => l.i), "caravan", "tent", "square-parking", "route", "heart"]))
        iconImg(n);
}

/* Al cambiar entre claro y oscuro hay que releer los colores y volver a pintar los sprites. */
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    clearCssCache();
    sprites.clear();
    sym.redraw();
});
