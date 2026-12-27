/* Carga de datos: primero los sitios (con eso ya se puede usar la app); fotos y áreas llegan después. */
import { LAYERS } from "./config.js";
import { driveMin } from "./model.js";
import { S } from "./state.js";
import { httpUrl, norm } from "./util.js";

const AREA_DEFAULTS = { capa: "pernocta", nivel: 2, ninos: false, precio: "desconocido", ac7m: "desconocido" };

let curated = [], areas = [];
const isPoint = p => !!p && !!p.id && typeof p.lat === "number" && typeof p.lng === "number" && LAYERS.some(l => l.k === p.capa);

/* Copia preparada de un punto: tiempo de viaje, texto de búsqueda y direcciones comprobadas. */
function preparePoint(p) {
    const q = { ...p, tipos: Array.isArray(p.tipos) ? p.tipos : [], url: httpUrl(p.url) };
    q._min = driveMin(q);
    q._h = norm([q.nombre, q.municipio, q.zona, q.tipos.join(" "), q.descripcion, (q.paradas || []).map(s => s.nombre).join(" ")].join(" "));
    return q;
}

/* S.pts: lo que hay en los datos. S.byId incluye además las copias de sitios guardados que ya no están. */
export function rebuildPoints() {
    const byId = new Map();
    for (const p of [...curated, ...areas])
        if (!byId.has(p.id))
            byId.set(p.id, p);
    S.pts = [...byId.values()];
    for (const [id, s] of Object.entries(S.est.sitios))
        if (!byId.has(id))
            byId.set(id, { ...preparePoint(s), archivado: true });
    S.byId = byId;
}

async function getJSON(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok)
        throw new Error(url + ": " + r.status);
    return r.json();
}

export async function loadPlaces() {
    const raw = await getJSON("data/places.json");
    curated = (raw.items || raw).filter(isPoint).map(preparePoint);
    rebuildPoints();
}

export async function loadAreas() {
    const raw = await getJSON("data/areas.json");
    areas = (raw.items || []).map(x => ({ ...AREA_DEFAULTS, ...x })).filter(isPoint).map(preparePoint);
    rebuildPoints();
}

export async function loadPhotos() { S.photos = await getJSON("data/photos.json"); }
