#!/usr/bin/env python3
"""Prepara _site/ para publicar: copia la web y pone una versión común a todo el programa.

La versión sale del contenido, así que solo cambia cuando cambia el código. Va en las
direcciones (?v=...) de estilos y módulos y en la lista que guarda el service worker, de modo
que nunca se mezclan ficheros de dos versiones.

Uso:  python scripts/build_site.py [carpeta]
"""
import hashlib, json, os, re, shutil, sys

from comun import ROOT

PUBLIC_DATA = ["places.json", "areas.json", "photos.json"]
ICONS = ["assets/icon.svg", "assets/icon-192.png", "assets/apple-touch-icon.png"]


def build(out):
    if os.path.exists(out):
        shutil.rmtree(out)
    os.makedirs(os.path.join(out, "data"))
    for f in ("index.html", "manifest.webmanifest", "sw.js"):
        shutil.copy(os.path.join(ROOT, f), out)
    shutil.copytree(os.path.join(ROOT, "assets"), os.path.join(out, "assets"), ignore=shutil.ignore_patterns(".*"))
    for f in PUBLIC_DATA:
        shutil.copy(os.path.join(ROOT, "data", f), os.path.join(out, "data"))
    open(os.path.join(out, ".nojekyll"), "w").close()

    code = sorted(os.path.relpath(os.path.join(d, f), out).replace(os.sep, "/")
                  for d, _, fs in os.walk(os.path.join(out, "assets")) for f in fs if f.endswith((".js", ".css")))
    h = hashlib.sha256()
    for f in ["index.html", "manifest.webmanifest", "sw.js", *ICONS, *code]:
        with open(os.path.join(out, f), "rb") as fh:
            h.update(f.encode() + b"\0" + fh.read() + b"\0")
    v = h.hexdigest()[:10]

    def rewrite(path, fn):
        p = os.path.join(out, path)
        with open(p, encoding="utf-8") as fh:
            old = fh.read()
        new = fn(old)
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(new)
        return new

    for f in code:
        if f.startswith("assets/js/"):
            rewrite(f, lambda t: re.sub(r'(from "\./[\w-]+\.js)"', rf'\1?v={v}"', t))
    html = rewrite("index.html", lambda t: re.sub(r'((?:src|href)="assets/[^"?]+\.(?:js|css))"', rf'\1?v={v}"', t))
    missing = [f for f in code if not f.startswith("assets/js/") and f"{f}?v={v}" not in html]
    if missing or f"assets/js/main.js?v={v}" not in html:
        raise SystemExit(f"index.html no carga: {missing or 'main.js'}")
    shell = ["./", "manifest.webmanifest", *ICONS, *(f"{f}?v={v}" for f in code)]

    def fill(t):
        t, a = re.subn(r'const VERSION = "dev";', f'const VERSION = "{v}";', t)
        t, b = re.subn(r"const SHELL = \[\];", f"const SHELL = {json.dumps(shell)};", t)
        if (a, b) != (1, 1):
            raise SystemExit("sw.js no tiene los huecos de VERSION y SHELL")
        return t
    rewrite("sw.js", fill)
    return v


if __name__ == "__main__":
    target = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "_site"))
    print("Versión", build(target), "en", target)
