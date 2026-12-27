#!/usr/bin/env python3
"""Busca una foto representativa de cada punto y la guarda en data/photos.json.

Orden de búsqueda por punto:
  1. og:image / twitter:image de la página fuente (url del punto).
  2. Si esa imagen es "genérica" (la comparten 3+ puntos: logos, portadas de
     agenda…) o no hay, la primera imagen grande del contenido de la página.
  3. Wikipedia (ca, es, fr): artículo cuyo título se parezca al nombre y cuyas
     coordenadas estén a < 3 km del punto → imagen principal.
  4. Wikimedia Commons: fotos geolocalizadas a < 250 m (solo visita/naturaleza).
Después comprueba que la imagen se descarga sin cabecera Referer (hotlink) y
que no es diminuta.

Uso:  python scripts/fetch_photos.py [--all] [--limit N] [--recheck N]
  --all      vuelve a buscar también para los puntos que ya tienen foto
  --recheck  cuántas fotos ya encontradas comprobar en cada pasada (las más antiguas primero)
No descarga imágenes: guarda la URL original y el enlace a la fuente.
photos.json lleva solo las fotos buenas; los fallos y revisiones van en photos_estado.json.
"""
import json, os, re, sys, time, argparse, html, threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlparse, quote, urlencode
import urllib.request, urllib.error

from comun import AREAS, DATA, PHOTOS, PHOTOS_STATE, PLACES, dump_map, km, load, write_text

UA = "Mozilla/5.0 (compatible; donde-vamos/1.1; +https://josedavide.github.io/donde-vamos/)"
WIKI_UA = "donde-vamos/1.1 (https://github.com/josedavide/donde-vamos; mapa de salidas familiar)"
META_RE = [
    r'<meta[^>]+property=["\']og:image(?::secure_url)?["\'][^>]+content=["\']([^"\']+)',
    r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image(?::secure_url)?["\']',
    r'<meta[^>]+name=["\']twitter:image(?::src)?["\'][^>]+content=["\']([^"\']+)',
    r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']twitter:image(?::src)?["\']',
    r'<link[^>]+rel=["\']image_src["\'][^>]+href=["\']([^"\']+)',
]
BAD = re.compile(r"logo|favicon|icon|sprite|placeholder|default|blank|avatar|cookie|banner|pixel|loading|spacer|\.svg|\.gif", re.I)
BAD_TITLE = re.compile(r"map|mapa|plano|logo|escut|escudo|bandera|flag|coat|senyal|señal|cartell|plànol|diagram|esquema", re.I)
TODAY = time.strftime("%Y-%m-%d")
STATS = Counter()
ERRS = []
WIKI_LOCK = threading.Lock()   # Wikimedia pide ≤ ~1 petición/s por bot
WIKI_LAST = [0.0]


def safe_url(u):
    return quote(u, safe=":/?&=#%+,;@!$'()*[]~")


def get(url, timeout=15, headers=None, maxbytes=700_000):
    req = urllib.request.Request(safe_url(url), headers={"User-Agent": UA, "Accept-Language": "es,ca;q=0.9,fr;q=0.8", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(maxbytes), r.headers, r.geturl()


def page_candidates(url):
    """Devuelve (lista de imágenes candidatas en orden, nombre del sitio)."""
    try:
        data, hdr, final = get(url)
    except Exception as e:  # noqa: BLE001
        return None, type(e).__name__
    if "html" not in (hdr.get("Content-Type") or ""):
        return [], ""
    page = data.decode(hdr.get_content_charset() or "utf-8", "replace")
    cands = []
    for rx in META_RE:
        for m in re.finditer(rx, page, re.I):
            u = urljoin(final, html.unescape(m.group(1).strip()))
            if u.startswith("http") and not BAD.search(u.rsplit("/", 1)[-1]) and u not in cands:
                cands.append(u)
    # imágenes del contenido (lazy: data-src / srcset)
    for m in re.finditer(r'<img[^>]+>', page, re.I):
        tag = m.group(0)
        src = re.search(r'(?:data-src|data-lazy-src|data-original)=["\']([^"\']+)', tag) or re.search(r'\ssrc=["\']([^"\']+)', tag)
        if not src:
            continue
        u = html.unescape(src.group(1)).strip()
        if not re.search(r"\.(jpe?g|webp|png)(\?|$)", u, re.I) or BAD.search(u):
            continue
        w = re.search(r'width=["\']?(\d+)', tag)
        h = re.search(r'height=["\']?(\d+)', tag)
        if (w and int(w.group(1)) < 300) or (h and int(h.group(1)) < 200):
            continue
        u = urljoin(final, u)
        if u not in cands:
            cands.append(u)
        if len(cands) >= 6:
            break
    m = re.search(r'<meta[^>]+property=["\']og:site_name["\'][^>]+content=["\']([^"\']+)', page, re.I)
    site = html.unescape(m.group(1)).strip()[:40] if m else urlparse(final).netloc.removeprefix("www.")
    return cands, site


def wiki_get(url):
    """Petición a la API de Wikimedia: serializada, 0,6 s entre llamadas, reintento si 429."""
    for attempt in range(3):
        with WIKI_LOCK:
            wait = WIKI_LAST[0] + 0.6 - time.time()
            if wait > 0:
                time.sleep(wait)
            try:
                data, _, _ = get(url, headers={"User-Agent": WIKI_UA})
                WIKI_LAST[0] = time.time()
                return json.loads(data)
            except urllib.error.HTTPError as e:
                WIKI_LAST[0] = time.time() + (8 if e.code == 429 else 0)
                if e.code != 429 or attempt == 2:
                    raise
    return {}


def wiki_api(lang, params):
    return wiki_get(f"https://{lang}.wikipedia.org/w/api.php?" + urlencode({"format": "json", "formatversion": 2, **params}))


def clean_name(name):
    name = re.sub(r"\(.*?\)", "", name)
    name = re.split(r" [–-] | y | i |: ", name)[0]
    return name.strip()


def wikipedia_image(p):
    q = clean_name(p["nombre"])
    if len(q) < 4:
        return None
    for lang in ("ca", "es", "fr"):
        try:
            STATS["wiki_req"] += 1
            r = wiki_api(lang, {"action": "query", "generator": "search", "gsrsearch": q, "gsrlimit": 3,
                                "prop": "pageimages|coordinates", "piprop": "original|thumbnail", "pithumbsize": 1000})
        except Exception as e:  # noqa: BLE001
            STATS["wiki_err"] += 1
            if len(ERRS) < 5:
                ERRS.append(f"wiki {lang} {q!r}: {e}")
            continue
        for pg in (r.get("query", {}).get("pages") or []):
            co = (pg.get("coordinates") or [{}])[0]
            if "lat" not in co:
                continue
            if km(p["lat"], p["lng"], co["lat"], co["lon"]) > 3:
                continue
            img = ((pg.get("thumbnail") or pg.get("original") or {}).get("source") or "").split("?")[0]  # miniatura de 1000 px: carga rápida
            if img and not BAD_TITLE.search(img.rsplit("/", 1)[-1]) and re.search(r"\.(jpe?g|png|webp)$", img, re.I):
                STATS["wiki_hit"] += 1
                return {"img": img, "src": f"https://{lang}.wikipedia.org/wiki/{quote(pg['title'].replace(' ', '_'))}", "site": "Wikipedia", "fecha": TODAY}
    return None


def commons_image(p):
    try:
        url = "https://commons.wikimedia.org/w/api.php?" + urlencode({
            "action": "query", "format": "json", "formatversion": 2, "generator": "geosearch",
            "ggscoord": f"{p['lat']}|{p['lng']}", "ggsradius": 250, "ggsnamespace": 6, "ggslimit": 12,
            "prop": "imageinfo", "iiprop": "url|size|mime", "iiurlwidth": 1000})
        pages = wiki_get(url).get("query", {}).get("pages") or []
    except Exception:  # noqa: BLE001
        return None
    best = None
    for pg in pages:
        ii = (pg.get("imageinfo") or [{}])[0]
        if ii.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
            continue
        if BAD_TITLE.search(pg.get("title", "")) or ii.get("width", 0) < 600:
            continue
        if not best or ii.get("width", 0) > best[0]:
            best = (ii.get("width", 0), (ii.get("thumburl") or ii.get("url") or "").split("?")[0], ii.get("descriptionurl"))
    if best:
        return {"img": best[1], "src": best[2], "site": "Wikimedia Commons", "fecha": TODAY}
    return None


def image_ok(url):
    """Comprueba que la imagen se sirve sin Referer y que no es diminuta."""
    try:
        req = urllib.request.Request(safe_url(url), headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15", "Accept": "image/avif,image/webp,image/*,*/*;q=0.8"})
        with urllib.request.urlopen(req, timeout=12) as r:
            ct = r.headers.get("Content-Type", "")
            head = r.read(4096)
        if not ct.startswith("image/"):
            return False
        cl = int(r.headers.get("Content-Length") or 0)
        return cl == 0 or cl > 6000
    except Exception:  # noqa: BLE001
        return False


def work(args):
    try:
        return _work(args)
    except Exception as e:  # noqa: BLE001
        print("error", args[0]["id"], repr(e))
        return args[0]["id"], {"error": "red", "fecha": TODAY}


def _work(args):
    p, generic = args
    url = p.get("url")
    cands, site = ([], "") if not url or "openstreetmap.org" in url or generic is None else page_candidates(url)
    down = cands is None
    if down:
        cands, site = [], ""
    for u in cands:
        if u in generic:
            continue
        if image_ok(u):
            return p["id"], {"img": u, "src": url, "site": site or urlparse(url).netloc.removeprefix("www."), "fecha": TODAY}
    if p.get("capa") in ("visita", "naturaleza", "evento", "ruta"):
        w = wikipedia_image(p)
        if w and image_ok(w["img"]):
            return p["id"], w
    if p.get("capa") in ("visita", "naturaleza"):
        c = commons_image(p)
        if c and image_ok(c["img"]):
            return p["id"], c
    return p["id"], {"error": "red" if down else "sin-imagen", "fecha": TODAY, "wiki": 1}


def recheck(photos, state, items, n):
    """Comprueba las n fotos que hace más tiempo que no se miran. Devuelve los ids cuya foto
    ha fallado en dos revisiones de días distintos (un fallo suelto puede ser pasajero)."""
    known = {p["id"] for p in items}
    ids = sorted((k for k in photos if k in known), key=lambda k: state.get(k, {}).get("rev") or photos[k].get("fecha") or "")[:n]
    dead = set()
    with ThreadPoolExecutor(8) as ex:
        for pid, ok in zip(ids, ex.map(lambda k: image_ok(photos[k]["img"]), ids)):
            st = state.get(pid, {})
            if ok:
                state[pid] = {"rev": TODAY}
            elif st.get("fallo") and st["fallo"] != TODAY:
                dead.add(pid)
            else:
                state[pid] = {"rev": st.get("rev", ""), "fallo": TODAY}
    print(f"Fotos revisadas: {len(ids)}; caídas: {len(dead)}", flush=True)
    return dead


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--retry-days", type=int, default=60, help="reintentar los fallidos hace más de N días")
    ap.add_argument("--recheck", type=int, default=250, help="cuántas fotos ya encontradas comprobar en cada pasada")
    a = ap.parse_args()
    items = load(PLACES)["items"]
    items += [x for x in load(AREAS, {"items": []})["items"] if x.get("url") and "openstreetmap.org" not in x["url"]]
    ids = {p["id"] for p in items}
    photos = {k: v for k, v in load(PHOTOS, {}).items() if k in ids}
    state = {k: v for k, v in load(PHOTOS_STATE, {}).items() if k in ids}
    uses = Counter(v["img"] for v in photos.values())
    generic = {u for u, n in uses.items() if n >= 3}
    for pid in [k for k, v in photos.items() if v["img"] in generic]:  # desmarcar las genéricas para reintentarlas
        state[pid] = {"error": "generica", "fecha": photos.pop(pid).get("fecha", "")}
    dead = recheck(photos, state, items, a.recheck) if a.recheck else set()
    cutoff = time.strftime("%Y-%m-%d", time.localtime(time.time() - a.retry_days * 86400))

    def pending(p):
        pid, v = p["id"], state.get(p["id"]) or {}
        if a.all or pid in dead:
            return True
        if pid in photos:
            return False
        if v.get("error") == "red" and v.get("intentos", 1) < 3:  # la web no respondió: puede ser pasajero
            return True
        return not v or v.get("error") == "generica" or (v.get("fecha") or "") < cutoff or (v.get("error") == "sin-imagen" and not v.get("wiki"))
    todo = [p for p in items if pending(p)]
    if a.limit:
        todo = todo[: a.limit]
    print(f"Consultando {len(todo)} puntos…", flush=True)
    before = {k: dict(v) for k, v in state.items()}
    ok = 0

    def keep(pid, res):
        nonlocal ok
        if res.get("img"):
            photos[pid] = res
            state.pop(pid, None)
            ok += 1
        elif pid in photos and pid not in dead:
            pass  # --all: un fallo de hoy no borra una foto que ya teníamos
        else:
            photos.pop(pid, None)
            if res.get("error") == "red":
                res["intentos"] = (before.get(pid) or {}).get("intentos", 0) + 1
            state[pid] = res

    with ThreadPoolExecutor(8) as ex:
        for pid, res in ex.map(work, [(p, generic) for p in todo]):
            keep(pid, res)
    # una misma imagen en 3+ sitios no representa a ninguno: segunda pasada solo con Wikipedia/Commons
    uses = Counter(v["img"] for v in photos.values())
    gen_ids = {k for k, v in photos.items() if uses[v["img"]] >= 3}
    again = [p for p in items if p["id"] in gen_ids and not (before.get(p["id"], {}).get("wiki") and (before[p["id"]].get("fecha") or "") >= cutoff)]
    for pid in gen_ids:
        photos.pop(pid)
        state[pid] = {"error": "generica", "fecha": before.get(pid, {}).get("fecha", TODAY), "wiki": before.get(pid, {}).get("wiki", 0)}
    print(f"Genéricas: {len(gen_ids)}; probando Wikipedia/Commons en {len(again)}…", flush=True)
    with ThreadPoolExecutor(6) as ex:
        for pid, res in ex.map(work, [(p, None) for p in again]):
            keep(pid, res if res.get("img") else {"error": "generica", "fecha": TODAY, "wiki": 1})
    print("Wikipedia:", dict(STATS), *ERRS, sep="\n")
    dump_map(PHOTOS, photos)
    dump_map(PHOTOS_STATE, state)
    write_text(os.path.join(DATA, "photos_stats.json"), json.dumps({"fecha": TODAY, "consultados": len(todo), "caidas": len(dead), "genericas": len(again), "wiki": dict(STATS), "errores": ERRS}, ensure_ascii=False, indent=1))
    print(f"Nuevas fotos: {ok}. Puntos con foto: {len(photos)}/{len(items)}")


if __name__ == "__main__":
    sys.exit(main())
