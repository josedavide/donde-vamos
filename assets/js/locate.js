/* Mi ubicación. */
import { $ } from "./util.js";
import { Z, map } from "./basemap.js";
import { HOME } from "./config.js";
import { toast } from "./ui.js";
import { centerOn } from "./view.js";

/* Mi ubicación: punto azul con círculo de precisión; se actualiza mientras la app está abierta. */
let meMk = null, meAcc = null, meWatch = null;

function showMe(pos, fly) {
    const ll = [pos.coords.latitude, pos.coords.longitude], acc = Math.min(pos.coords.accuracy || 0, 3000);
    if (!meMk) {
        meAcc = L.circle(ll, { radius: acc, color: "#2F7DF6", weight: 1, opacity: .5, fillColor: "#2F7DF6", fillOpacity: .12, interactive: false }).addTo(map);
        meMk = L.marker(ll, { keyboard: false, interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: "", html: '<div class="me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(map);
    }
    else {
        meMk.setLatLng(ll);
        meAcc.setLatLng(ll).setRadius(acc);
    }
    if (fly)
        centerOn(ll[0], ll[1], Math.max(Z(), 12));
}

export function locateMe() {
    if (!navigator.geolocation) {
        toast("Este navegador no da la ubicación");
        centerOn(HOME.lat, HOME.lng, 9);
        return;
    }
    $("m-home").classList.add("busy");
    navigator.geolocation.getCurrentPosition(pos => {
        $("m-home").classList.remove("busy");
        $("m-home").classList.add("on");
        showMe(pos, true);
        if (meWatch === null)
            meWatch = navigator.geolocation.watchPosition(p => showMe(p, false), () => { }, { enableHighAccuracy: true, maximumAge: 15000 });
    }, err => {
        $("m-home").classList.remove("busy");
        toast(err.code === 1 ? "Sin permiso de ubicación: actívalo en Ajustes › Safari/Privacidad" : "No se ha podido obtener tu ubicación");
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
}
