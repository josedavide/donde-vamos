/* Mapa de Leaflet, estilos de mapa y zoom con rueda. */
import { HOME } from "./config.js";

export const map = L.map("map", { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 18, maxBounds: L.latLngBounds([[34, -12], [50, 14]]), zoomSnap: .25, zoomDelta: .5, scrollWheelZoom: false, zoomAnimation: true, zoomAnimationThreshold: 4 }).setView([42.0, 1.4], 7);

map.attributionControl.setPrefix(false);

/* Zoom con rueda: se acumula el gesto (Magic Mouse y trackpad envían muchos eventos pequeños con inercia)
   y se aplica UN zoom animado por gesto, proporcional a su tamaño. Mientras anima, se sigue acumulando. */
(function () {
    let acc = 0, pt = null, t = 0;
    const PX = 380;
    let decay = 0;
    function go() {
        t = 0;
        if (map._animatingZoom) {
            t = setTimeout(go, 60);
            return;
        }
        let dz = Math.max(-1.5, Math.min(1.5, -acc / PX));
        dz = Math.round(dz * 4) / 4;
        if (!dz) {
            clearTimeout(decay);
            decay = setTimeout(() => acc = 0, 400);
            return;
        } /* gesto aún pequeño: se guarda por si sigue */
        acc = 0;
        const z = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() + dz));
        if (z === map.getZoom())
            return;
        map.setZoomAround(pt, z, { animate: true });
    }
    map.getContainer().addEventListener("wheel", e => {
        e.preventDefault();
        let d = e.deltaY;
        if (e.deltaMode === 1)
            d *= 16;
        else if (e.deltaMode === 2)
            d *= innerHeight;
        if (e.ctrlKey)
            d *= 5;
        else if (Math.abs(d) >= 90)
            d = Math.sign(d) * PX / 2; /* rueda clásica: medio nivel por muesca */
        acc += d;
        pt = map.mouseEventToContainerPoint(e);
        clearTimeout(t);
        clearTimeout(decay);
        t = setTimeout(go, map._animatingZoom ? 60 : 70);
    }, { passive: false });
})();

export const baseR = L.canvas({ padding: .5 });

/* crossOrigin: sin él la respuesta es opaca y el service worker no puede guardarla para usarla sin cobertura. */
const tiles = (url, opts) => L.tileLayer(url, { crossOrigin: true, ...opts });

export const BASES = {
    mapa: { l: "Mapa", th: "https://tile.openstreetmap.org/7/64/47.png", mk: () => [tiles("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' })] },
    topo: { l: "Relieve", th: "https://a.tile.opentopomap.org/7/64/47.png", mk: () => [tiles("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, subdomains: "abc", attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · <a href="https://opentopomap.org" target="_blank">OpenTopoMap</a> (CC-BY-SA)' })] },
    sat: { l: "Satélite", th: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/7/47/64", mk: () => [tiles("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imágenes © Esri, Maxar, Earthstar Geographics" }), tiles("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, pane: "overlayPane" })] },
    claro: { l: "Claro", th: "https://a.basemaps.cartocdn.com/rastertiles/voyager/7/64/47.png", mk: () => [tiles("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", { maxZoom: 19, subdomains: "abcd", attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · © <a href="https://carto.com/attributions" target="_blank">CARTO</a>' })] }
};

export const Z = () => map.getZoom();
L.marker([HOME.lat, HOME.lng], { keyboard: false, icon: L.divIcon({ className: "", html: '<div class="home"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(map).bindTooltip("Casa · Mataró", { direction: "top", className: "tt", offset: [0, -8] });
