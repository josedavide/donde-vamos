#!/usr/bin/env python3
"""Comprueba los datos antes de guardarlos o publicarlos. Sale con error si algo rompería la app.

Uso:  python scripts/validar.py
"""
import re, sys
from datetime import date

from comun import AREAS, PHOTOS, PLACES, http_url, load

CAPAS = {"evento", "visita", "naturaleza", "pernocta", "ruta"}
TIPOS = set("""feria fiesta mercado medieval festival gastronomia musica navidad ciudad pueblo castillo museo
monumento parque-animales parque-tematico playa montana paseo lago rio cueva mirador tren area-ac camping parking""".split())
AC7M = {"si", "cerca", "no", "desconocido"}
PRECIO = {"gratis", "pago", "desconocido"}
LAT, LNG = (38.4, 45.8), (-3.4, 6.4)
MINIMO = {"places": 1000, "areas": 1200}  # muy por debajo de lo normal: solo salta si se ha perdido algo


def is_date(s):
    try:
        return bool(re.fullmatch(r"\d{4}-\d\d-\d\d", s)) and bool(date.fromisoformat(s))
    except (TypeError, ValueError):
        return False


def check_point(p, curated):
    """Lista de problemas graves de un punto."""
    bad = []
    num = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)  # noqa: E731
    if not re.fullmatch(r"[^\W_][\w-]*", str(p.get("id") or "")):
        bad.append("id no válido")
    if not isinstance(p.get("nombre"), str) or not p["nombre"].strip():
        bad.append("sin nombre")
    if not num(p.get("lat")) or not num(p.get("lng")) or not (LAT[0] <= p["lat"] <= LAT[1] and LNG[0] <= p["lng"] <= LNG[1]):
        bad.append("coordenadas ausentes o fuera de la zona")
    if not isinstance(p.get("tipos"), list) or set(p["tipos"]) - TIPOS:
        bad.append(f"tipos fuera del vocabulario: {p.get('tipos')}")
    if p.get("ac7m") not in AC7M:
        bad.append(f"ac7m: {p.get('ac7m')}")
    if p.get("precio") not in PRECIO:
        bad.append(f"precio: {p.get('precio')}")
    if p.get("nivel") not in (1, 2):
        bad.append(f"nivel: {p.get('nivel')}")
    if p.get("url") and http_url(p["url"]) != p["url"]:
        bad.append(f"url no válida: {p['url']}")
    if curated:
        if p.get("capa") not in CAPAS:
            bad.append(f"capa: {p.get('capa')}")
        if p.get("capa") == "evento":
            a, b = p.get("fecha_inicio"), p.get("fecha_fin")
            if not is_date(a) or (b is not None and not is_date(b)):
                bad.append("fechas no válidas")
            elif b and b < a:
                bad.append("termina antes de empezar")
        if p.get("capa") == "ruta" and any(not num(s.get("lat")) or not num(s.get("lng")) for s in p.get("paradas") or []):
            bad.append("parada sin coordenadas")
    return bad


def validate(places, areas, photos, minimo=MINIMO):
    errors, seen = [], set()
    for name, data, curated in (("places", places, True), ("areas", areas, False)):
        items = data.get("items") or []
        if len(items) < minimo[name]:
            errors.append(f"{name}: solo {len(items)} puntos (mínimo {minimo[name]})")
        for p in items:
            errors += [f"{name}: {p.get('id')}: {m}" for m in check_point(p, curated)]
            if p.get("id") in seen:
                errors.append(f"{name}: {p.get('id')}: id repetido")
            seen.add(p.get("id"))
    if not is_date(places.get("actualizado")):
        errors.append("places: «actualizado» no es una fecha")
    errors += [f"photos: {k}: imagen no válida" for k, v in photos.items() if not re.match(r"https?://[^/\s]+/", v.get("img") or "")]
    return errors


def main():
    errors = validate(load(PLACES), load(AREAS), load(PHOTOS))
    for e in errors[:50]:
        print("ERROR", e)
    print(f"{len(errors)} errores" if errors else "Datos correctos")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
