"""Piezas compartidas por los scripts de datos."""
import json, math, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
PLACES = os.path.join(DATA, "places.json")
AREAS = os.path.join(DATA, "areas.json")
PHOTOS = os.path.join(DATA, "photos.json")                 # solo fotos buenas: es lo que descarga la web
PHOTOS_STATE = os.path.join(DATA, "photos_estado.json")    # fallos y revisiones: no se publica
GEO_STATE = os.path.join(DATA, "geocode_estado.json")      # intentos de geocodificación: no se publica
UA = "donde-vamos/1.0 (+https://github.com/josedavide/donde-vamos)"


def km(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    return 6371 * 2 * math.asin(math.sqrt(math.sin((c - a) / 2) ** 2 + math.cos(a) * math.cos(c) * math.sin((d - b) / 2) ** 2))


def load(path, default=None):
    """Lee un JSON. Si no existe devuelve `default`; si está roto, falla (no se pisa un fichero dañado)."""
    if default is not None and not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write_text(path, text):
    """Escritura atómica: o queda el fichero nuevo entero o el anterior."""
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def dump_items(path, head, items):
    """Formato de places.json y areas.json: cabecera y un objeto por línea."""
    h = "".join(f'{json.dumps(k)}:{json.dumps(v, ensure_ascii=False)},' for k, v in head.items())
    body = ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in items)
    write_text(path, "{" + h + '"items":[\n' + body + "\n]}\n")


def dump_map(path, data):
    write_text(path, json.dumps(dict(sorted(data.items())), ensure_ascii=False, indent=0) + "\n")


def http_url(u):
    """Dirección web válida o None. Añade https:// si solo falta el esquema."""
    u = (u or "").strip()
    if re.match(r"https?://[^\s/]+\.[^\s]+$", u, re.I):
        return u
    if re.match(r"[\w-]+(\.[\w-]+)+([/?#]\S*)?$", u):
        return "https://" + u
    return None
