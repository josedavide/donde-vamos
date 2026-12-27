/* Constantes de la app: capas, tipos y opciones de los filtros. */
export const HOME = { lat: 41.5381, lng: 2.4445 };

export const LAYERS = [
    { k: "evento", l: "Eventos", c: "--ev", i: "party-popper" },
    { k: "ruta", l: "Escapadas", c: "--ru", i: "route" },
    { k: "visita", l: "Visitas", c: "--vi", i: "castle" },
    { k: "naturaleza", l: "Naturaleza", c: "--na", i: "trees" },
    { k: "pernocta", l: "Dormir", c: "--pe", i: "moon" }
];

export const TYPE_ICON = [["navidad", "tree-pine"], ["medieval", "shield"], ["castillo", "castle"], ["museo", "landmark"], ["parque-animales", "paw-print"], ["parque-tematico", "ferris-wheel"], ["tren", "train-front"], ["cueva", "flashlight"], ["playa", "waves"], ["lago", "droplets"], ["rio", "droplets"], ["mirador", "binoculars"], ["montana", "mountain-snow"], ["paseo", "footprints"], ["area-ac", "caravan"], ["camping", "tent"], ["parking", "square-parking"], ["gastronomia", "utensils"], ["musica", "music"], ["mercado", "store"], ["festival", "ticket"], ["feria", "ticket"], ["fiesta", "party-popper"], ["ciudad", "building-2"], ["pueblo", "house"], ["monumento", "landmark"]];

export const TYPES = [
    { k: "ferias", l: "Ferias y fiestas", i: "party-popper", t: ["feria", "fiesta", "mercado", "festival", "musica", "gastronomia"] },
    { k: "medieval", l: "Medieval", i: "shield", t: ["medieval"] }, { k: "navidad", l: "Navidad", i: "tree-pine", t: ["navidad"] },
    { k: "ciudad", l: "Ciudades", i: "building-2", t: ["ciudad"] }, { k: "pueblo", l: "Pueblos", i: "house", t: ["pueblo"] },
    { k: "castillo", l: "Castillos", i: "castle", t: ["castillo", "monumento"] }, { k: "museo", l: "Museos", i: "landmark", t: ["museo"] },
    { k: "animales", l: "Animales y parques", i: "paw-print", t: ["parque-animales", "parque-tematico", "tren"] },
    { k: "paseo", l: "Paseos", i: "footprints", t: ["paseo"] }, { k: "montana", l: "Montaña", i: "mountain-snow", t: ["montana", "mirador"] },
    { k: "agua", l: "Agua y playa", i: "waves", t: ["playa", "lago", "rio"] }, { k: "cueva", l: "Cuevas", i: "flashlight", t: ["cueva"] },
    { k: "area", l: "Áreas AC", i: "caravan", t: ["area-ac"] }, { k: "camping", l: "Campings", i: "tent", t: ["camping"] }, { k: "parking", l: "Parkings", i: "square-parking", t: ["parking"] }
];

export const DMODES = [{ k: "todo", l: "Cualquier fecha" }, { k: "finde", l: "Este finde" }, { k: "prox", l: "Próximo finde" }, { k: "30", l: "Próximos 30 días" }, { k: "rango", l: "Elegir fechas" }];
export const DURS = [{ k: "1", l: "1 día", f: d => d <= 1 }, { k: "2", l: "2–3 días", f: d => d >= 2 && d <= 3 }, { k: "4", l: "4 o más", f: d => d >= 4 }];
export const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const DIA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export const SECTIONS = [{ k: "explore", l: "Explorar", i: "map" }, { k: "saved", l: "Guardados", i: "heart" }, { k: "trips", l: "Salidas", i: "calendar-days" }];
