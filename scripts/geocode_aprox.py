#!/usr/bin/env python3
"""Afina las coordenadas de los puntos marcados "aprox": true (centro del pueblo)
buscándolos por nombre en Nominatim (OpenStreetMap). Solo acepta resultados a
menos de 12 km de la posición actual. Respeta 1 petición/segundo.
Los que no encuentra se anotan en data/geocode_estado.json (se reintentan a los 60 días) y se quedan como están (y la app sigue avisando).
"""
import json, re, time, urllib.parse, urllib.request

from comun import GEO_STATE, PLACES, UA, dump_items, dump_map, km, load

RETRY_DAYS = 60  # los que no se encuentran no se vuelven a buscar cada semana


def search(q, p):
    vb = f"{p['lng']-0.15},{p['lat']+0.12},{p['lng']+0.15},{p['lat']-0.12}"
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": q, "format": "jsonv2", "limit": 3, "countrycodes": "es,fr,ad", "viewbox": vb, "bounded": 1})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "es,ca"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def clean(name):
    name = re.sub(r"\(.*?\)", "", name)
    return re.split(r" [–-] | y ", name)[0].strip()


def main():
    raw = load(PLACES)
    today = time.strftime("%Y-%m-%d")
    cutoff = time.strftime("%Y-%m-%d", time.localtime(time.time() - RETRY_DAYS * 86400))
    approx = {p["id"] for p in raw["items"] if p.get("aprox")}
    tried = {k: v for k, v in load(GEO_STATE, {}).items() if k in approx}
    todo = [p for p in raw["items"] if p.get("aprox") and tried.get(p["id"], "") < cutoff]
    fixed = 0
    for p in todo:
        failed = False
        for q in (f"{clean(p['nombre'])}, {p.get('municipio','')}", clean(p["nombre"])):
            try:
                res = search(q, p)
            except Exception as e:  # noqa: BLE001
                print("error", p["id"], e); res = []; failed = True
            time.sleep(1.1)
            res = [r for r in res if r.get("addresstype") not in ("city", "town", "village", "municipality", "county", "state")]
            if res:
                r = res[0]; lat, lng = float(r["lat"]), float(r["lon"])
                if km(p["lat"], p["lng"], lat, lng) < 12:
                    p["lat"], p["lng"] = round(lat, 5), round(lng, 5)
                    p.pop("aprox", None); p["geo"] = "osm"; fixed += 1
                    break
        if p.get("aprox") and not failed:
            tried[p["id"]] = today
        elif not p.get("aprox"):
            tried.pop(p["id"], None)
    if fixed:
        dump_items(PLACES, {k: v for k, v in raw.items() if k != "items"}, raw["items"])
    dump_map(GEO_STATE, tried)
    print(f"Coordenadas afinadas: {fixed} de {len(todo)}")


if __name__ == "__main__":
    main()
