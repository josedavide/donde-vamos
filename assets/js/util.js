/* Utilidades sin estado: DOM, texto, fechas y distancias. */
import { ICONS } from "./icons.js";

export const $ = id => document.getElementById(id);

const cssCache = new Map();

/* Lee una variable de color del tema. Se guarda porque el mapa la pide en cada redibujado. */
export function css(v) {
    let c = cssCache.get(v);
    if (c === undefined) {
        c = getComputedStyle(document.documentElement).getPropertyValue(v).trim();
        cssCache.set(v, c);
    }
    return c;
}

export function clearCssCache() { cssCache.clear(); }
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS["map-pin"]}</svg>`;
export const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

export const today = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
};

export const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const isMobile = () => matchMedia("(max-width:820px)").matches;

/* Solo deja pasar direcciones web. Los datos vienen de OpenStreetMap y de páginas ajenas:
   sin este filtro, un "javascript:..." acabaría en un enlace. Devuelve "" si no es válida. */
export function httpUrl(u) {
    let s = String(u ?? "").trim();
    if (!s)
        return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) {
        if (!/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(s))
            return "";
        s = "https://" + s;
    }
    try {
        const x = new URL(s);
        return x.protocol === "https:" || x.protocol === "http:" ? x.href : "";
    }
    catch {
        return "";
    }
}

/* Las imágenes van siempre por https: la web publicada no puede cargar imágenes http. */
export const imgUrl = u => httpUrl(u).replace(/^http:/, "https:");
