# ¿Adónde vamos? — notas para Claude

Web estática (sin compilar: módulos JS nativos) publicada en GitHub Pages: https://josedavide.github.io/donde-vamos/
Ideas de salidas en autocaravana (7 m, familia con niños) desde Mataró, radio ~5 h de coche.

## Estructura
- `index.html` — marcado y política de contenido (CSP). Leaflet 1.9.4 va dentro del repo (`assets/vendor/leaflet`).
- `assets/js/` — la lógica, en módulos (un tema por fichero):
  - Sin DOM, con pruebas: `config` (capas, tipos), `state` (`S`), `util`, `model` (fechas, distancias, filtros), `store` (guardados).
  - Mapa: `basemap` (Leaflet y estilos), `symbols` (puntos), `view` (encuadre y `refresh`), `locate`.
  - Interfaz: `shell` (barra, panel, hojas), `explore` (búsqueda, filtros, lista), `detail`, `saved`, `trips`, `ui`, `prefs`, `viewport`.
  - `data` (carga: primero sitios, luego áreas y fotos) y `main` (arranque).
  - Los puntos se pintan en un único canvas (`SymLayer`, sprites pre-renderizados) por rendimiento:
    no usar marcadores DOM ni clusters.
  - `basemap` y los módulos sin DOM no deben importar interfaz: el resto se importa en círculo y solo funciona
    porque nada de eso se usa mientras se cargan los módulos.
- `assets/app.css` — estilos; tokens de color en `:root` (claro/oscuro).
- `data/places.json` — `{"actualizado":"YYYY-MM-DD","items":[...]}`, un punto por línea.
- `data/photos.json` — `{id:{img,src,site,fecha}}` generado por `scripts/fetch_photos.py`, solo fotos buenas. No editar a mano.
  Fallos y revisiones van en `photos_estado.json`; intentos de coordenadas, en `geocode_estado.json`. No se publican.
- `data/areas.json` — áreas de autocaravanas y campings de OpenStreetMap (`scripts/fetch_areas.py`).
  Se regenera entero cada semana; no editar a mano. Las pernoctas revisadas a mano van en places.json
  y tienen prioridad (el script descarta las de OSM a <250 m de una revisada).
- `data/fuentes.json` — registro de fuentes (turismo comarcal/municipal, agendas, blogs) con
  `ultima_revision`. Sirve para actualizar de forma incremental (ver abajo).
- GitHub Action `enriquecer.yml` (lunes y tras cada cambio de places.json): áreas OSM →
  `scripts/geocode_aprox.py` (afina coordenadas `aprox`) → fotos → validar → commit → publicar.
  Si falla la semanal, abre una incidencia en GitHub.
- GitHub Action `pages.yml`: pruebas → `scripts/validar.py` → `scripts/build_site.py` → publicar. Es el único sitio que publica.
- `scripts/build_site.py` — monta `_site/` y pone `?v=` (huella del contenido) a estilos y módulos, y rellena la lista de `sw.js`.
- `sw.js` — service worker (PWA instalable): el programa se guarda completo por versión; datos red primero;
  teselas y fuentes caché primero. Las teselas necesitan `crossOrigin` para poder guardarse.
- Datos del usuario (favoritos, vistos, salidas) viven en `localStorage` del navegador
  (`dv-est`, `dv-ui`); hay exportar/importar JSON en Guardados. Cambiar `S.est` solo con `mutate()` de `store.js`:
  relee lo guardado (otra pestaña), escribe y devuelve false si no se pudo. Guarda copia de cada sitio en `sitios`,
  para no perderlo cuando sale de los datos.
- Los datos vienen de fuera: texto con `esc()`, enlaces con `httpUrl()`, imágenes con `imgUrl()`.

## Móvil (≤820 px)
- Mapa a pantalla completa; búsqueda y chips flotan arriba (`#mtop`, lo rellena `renderHead`).
- Lista en hoja inferior (`.panel`) con 3 posiciones (`setSnap`: asomada / media / completa); la ficha
  (`.card`) es otra hoja (`setCSnap`); los filtros abren en `#fsheet` modal. Gestos en `makeSheet`.
- Al buscar una zona, `S.hl` resalta sus puntos (halo amarillo) y atenúa el resto; el seleccionado pulsa.

## Niveles
- `nivel: 1` destacado (merece el viaje / imprescindible de la comarca). Se ve siempre.
- `nivel: 2` complemento si estás por la zona. Solo aparece en el mapa con zoom ≥ 9 (o al buscar),
  y alimenta la sección "Qué hacer cerca con niños" de cada ficha. La mayoría de puntos nuevos son 2.
- `aprox: true` = coordenadas del centro del pueblo; la ficha avisa "ubicación aproximada".

## Política de actualización (incremental)
- No re-descargar ni re-verificar todo. Cada semana: borrar eventos pasados, añadir eventos NUEVOS,
  1-3 escapadas nuevas de blogs/foros y revisar solo las fuentes de `fuentes.json` con
  `ultima_revision` más antigua (unas 10-15 por semana), actualizando su fecha.
- Un punto existente solo se toca si una fuente indica un cambio (cierre, precio, obras).
- Áreas oficiales: las trae OSM automáticamente; a mano solo las que falten en OSM.

## Actualizar datos
1. Editar `data/places.json` (mantener un objeto por línea, ids estables: cambiar un id pierde favoritos/vistos).
2. Actualizar `actualizado`.
3. Eventos pasados (`fecha_fin` < hoy) se pueden borrar; la app ya los oculta.
4. Validar: `python3 scripts/validar.py` (también lo exige la publicación).
5. Commit + push a `main` → se publica solo (`pages.yml`). Las fotos de puntos nuevos se buscan solas.

## Esquema de un punto
```
id            slug único con prefijo ev- | vi- | na- | pe- | ru-
nombre, capa  capa: evento | visita | naturaleza | pernocta | ruta
tipos         vocabulario cerrado: feria, fiesta, mercado, medieval, festival, gastronomia, musica,
              navidad, ciudad, pueblo, castillo, museo, monumento, parque-animales, parque-tematico,
              playa, montana, paseo, lago, rio, cueva, mirador, tren, area-ac, camping, parking
lat, lng      WGS84
municipio, zona, pais (ES | FR | AD)
fecha_inicio, fecha_fin   YYYY-MM-DD (solo eventos; si es un día, iguales)
horario, temporada        texto breve o null
ninos         bool
ac7m          si | cerca | no | desconocido  (acceso/aparcamiento con autocaravana de 7 m)
precio        gratis | pago | desconocido;  precio_txt opcional
descripcion   ≤ ~220 caracteres, redactada con palabras propias (no copiar la fuente)
consejo       opcional, consejo práctico (foros/opiniones) con palabras propias
url, fuente   fuente principal (oficial si existe)
verificado    YYYY-MM-DD
nivel         1 | 2
aprox         true si las coordenadas son del centro del pueblo (opcional)
```
Capa `ruta` añade: `dias`, `km_total`, `paradas:[{nombre,lat,lng,dia,tipo,nota}]`, `fuentes:[{nombre,url}]`.

## Fuentes habituales
Agenda: agenda.cat / turismo comarcales / Tourisme Occitanie / Pyrénées-Orientales / Aragón, Andorra.
Pernocta: park4night, Caramaps, áreas municipales. Rutas: foros y blogs de autocaravanas.

## Probar en local
- `npm test` — pruebas de la lógica y de los scripts (Node 22 y Python 3, sin instalar nada).
- `python3 -m http.server` en la raíz y abrir http://localhost:8000. Así el programa no se guarda para usar sin cobertura.
- Para probar sin cobertura: `python3 scripts/build_site.py` y servir `_site/`; abrir, parar el servidor y recargar.
