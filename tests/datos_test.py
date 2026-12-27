import io, json, os, re, sys, tempfile, unittest
from unittest import mock

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "scripts"))
import build_site, comun, fetch_areas, fetch_photos, geocode_aprox, validar  # noqa: E402


def point(**k):
    return {"id": "vi-a", "nombre": "A", "capa": "visita", "tipos": ["castillo"], "lat": 42.0, "lng": 2.0,
            "ac7m": "si", "precio": "gratis", "nivel": 1, "url": "https://a.es/", **k}


class Response(io.BytesIO):
    headers = {}


def silent(fn, *a):
    with mock.patch("sys.stdout", io.StringIO()):
        return fn(*a)


class Validar(unittest.TestCase):
    def check(self, *items):
        return validar.validate({"actualizado": "2026-01-01", "items": list(items)}, {"items": []}, {}, {"places": 0, "areas": 0})

    def test_correcto(self):
        self.assertEqual(self.check(point(), point(id="na-carança")), [])

    def test_detecta_errores(self):
        for bad in ({"url": "javascript:alert(1)"}, {"url": "sin esquema"}, {"lat": None}, {"lat": 10.0}, {"tipos": ["otro"]}, {"nivel": 3},
                    {"capa": "x"}, {"capa": "evento", "fecha_inicio": "2026-02-30"},
                    {"capa": "evento", "fecha_inicio": "2026-02-10", "fecha_fin": "2026-02-01"}):
            self.assertTrue(self.check(point(**bad)), bad)

    def test_repetidos_y_perdida_de_datos(self):
        self.assertTrue(self.check(point(), point()))
        self.assertTrue(validar.validate({"actualizado": "2026-01-01", "items": []}, {"items": []}, {}))


class Areas(unittest.TestCase):
    def run_with(self, body, before):
        with tempfile.TemporaryDirectory() as d:
            areas, places = os.path.join(d, "a.json"), os.path.join(d, "p.json")
            comun.dump_items(areas, {}, [{"id": str(i)} for i in range(before)])
            comun.dump_items(places, {}, [])
            with mock.patch.multiple(fetch_areas, AREAS=areas, PLACES=places), mock.patch("time.sleep"), \
                    mock.patch("urllib.request.urlopen", lambda *a, **k: Response(json.dumps(body).encode())):
                try:
                    silent(fetch_areas.main)
                    ok = True
                except SystemExit:
                    ok = False
            return ok, comun.load(areas)["items"]

    def test_respuesta_vacia_o_cortada_no_borra_nada(self):
        for body in ({"elements": []}, {"elements": [], "remark": "runtime error: Query timed out"}):
            ok, items = self.run_with(body, 10)
            self.assertFalse(ok)
            self.assertEqual(len(items), 10)

    def test_guarda_y_limpia_la_web(self):
        el = {"type": "node", "id": 1, "lat": 42, "lon": 2, "tags": {"tourism": "caravan_site", "website": "javascript:alert(1)"}}
        ok, items = self.run_with({"elements": [el, {**el, "id": 2, "tags": {"tourism": "caravan_site", "website": "www.a.es"}}]}, 2)
        self.assertTrue(ok)
        self.assertEqual([i["url"] for i in items], ["https://www.openstreetmap.org/node/1", "https://www.a.es"])


class Fotos(unittest.TestCase):
    def run_main(self, args, photos, state, found, alive):
        with tempfile.TemporaryDirectory() as d:
            f = {k: os.path.join(d, k) for k in ("PLACES", "AREAS", "PHOTOS", "PHOTOS_STATE")}
            comun.dump_items(f["PLACES"], {}, [point()])
            comun.dump_map(f["PHOTOS"], photos)
            comun.dump_map(f["PHOTOS_STATE"], state)
            with mock.patch.multiple(fetch_photos, DATA=d, **f), mock.patch.object(sys, "argv", ["x", *args]), \
                    mock.patch.object(fetch_photos, "image_ok", lambda u: alive), mock.patch.object(fetch_photos, "work", lambda a: (a[0]["id"], dict(found))):
                silent(fetch_photos.main)
            return comun.load(f["PHOTOS"]), comun.load(f["PHOTOS_STATE"])

    old = {"vi-a": {"img": "https://a.es/1.jpg", "fecha": "2026-01-01"}}

    def test_all_no_pierde_fotos_por_un_fallo(self):
        photos, _ = self.run_main(["--all"], self.old, {}, {"error": "red"}, True)
        self.assertEqual(photos, self.old)

    def test_una_foto_cae_al_segundo_fallo(self):
        photos, state = self.run_main([], self.old, {}, {"error": "sin-imagen"}, False)
        self.assertEqual(photos, self.old)
        self.assertIn("fallo", state["vi-a"])
        photos, state = self.run_main([], self.old, {"vi-a": {"rev": "", "fallo": "2026-01-01"}}, {"error": "sin-imagen"}, False)
        self.assertEqual(photos, {})

    def test_fallo_de_red_se_reintenta_hasta_tres_veces(self):
        state, seen = {}, []
        for _ in range(4):
            _, state = self.run_main([], {}, state, {"error": "red", "fecha": fetch_photos.TODAY}, True)
            seen.append(state["vi-a"]["intentos"])
        self.assertEqual(seen, [1, 2, 3, 3])


class Geo(unittest.TestCase):
    def test_no_repite_busquedas_ni_reescribe_sin_cambios(self):
        with tempfile.TemporaryDirectory() as d:
            places, state = os.path.join(d, "p"), os.path.join(d, "g")
            comun.write_text(places, json.dumps({"items": [point(aprox=True)]}, indent=3))
            before = open(places).read()
            search = mock.Mock(return_value=[])
            with mock.patch.multiple(geocode_aprox, PLACES=places, GEO_STATE=state, search=search), mock.patch("time.sleep"):
                silent(geocode_aprox.main)
                n = search.call_count
                silent(geocode_aprox.main)
            self.assertEqual((n, search.call_count), (2, 2))
            self.assertEqual(open(places).read(), before)


class Montaje(unittest.TestCase):
    def test_todo_lo_que_carga_la_pagina_lo_guarda_el_service_worker(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "s")
            v = build_site.build(out)
            read = lambda f: open(os.path.join(out, f), encoding="utf-8").read()  # noqa: E731
            shell = json.loads(re.search(r"const SHELL = (\[.*?\]);", read("sw.js"))[1])
            used = set(re.findall(r'(?:src|href)="(assets/[^"]+\.(?:js|css)[^"]*)"', read("index.html")))
            for f in os.listdir(os.path.join(out, "assets/js")):
                used |= {"assets/js/" + m for m in re.findall(r'from "\./([^"]+)"', read("assets/js/" + f))}
            self.assertTrue(used and all(u.endswith("?v=" + v) for u in used))
            self.assertLessEqual(used, set(shell))
            for s in shell:
                self.assertTrue(os.path.exists(os.path.join(out, s.split("?")[0])), s)
            self.assertEqual(sorted(os.listdir(os.path.join(out, "data"))), ["areas.json", "photos.json", "places.json"])
            self.assertEqual(v, build_site.build(out))


if __name__ == "__main__":
    unittest.main()
