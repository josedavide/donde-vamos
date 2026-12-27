# Auditoría de «¿Adónde vamos?» — 26/12/2026

Commit `9ee9af5`. Leído entero: `app.js`, `sw.js`, `index.html`, los tres scripts y los dos flujos de GitHub. No se había cambiado código al escribirla.

## Estado tras las correcciones (26/12/2026)

- **Corregido y probado:** A1, A2, A3, A5, S1, S2, S3, D1, D2, D3, D4, D7, E1, E2, E3, E4, E5.
- **Corregido, pendiente de verlo funcionar en GitHub:** A4 (aviso si falla), S4 y D5 (flujos nuevos).
- **Parcial:** D8 (ficha y lista ya se usan bien con teclado; no se ha hecho una revisión completa).
- **Sin hacer:** S5 (derechos y privacidad de las fotos ajenas), S6 (confirmar las coordenadas de casa),
  D6 (el vocabulario sigue repetido, pero ahora el validador detecta los tipos desconocidos), E6.
- Los números de línea y nombres de fichero de abajo son los de antes de reorganizar el código.

**Evidencia:** [P] probado en una copia local igual a la publicada · [C] visto en el código, los datos o los registros de GitHub. **Coste:** S (menos de una hora), M (unas horas), L (días).

## Prioridad alta

**A1. Sin cobertura la app sale en blanco. [P] · S**
`sw.js:22`. La copia se hace con `r.clone()` cuando la respuesta ya se ha consumido: falla en silencio y no se guardan `app.js?v=…`, los estilos ni Leaflet. La lista inicial guarda `app.js` sin `?v=`, que no es lo que pide la página publicada.
*Prueba:* tres cargas, servidor apagado → pantalla en blanco. Los datos sí estaban guardados.
*Arreglo:* clonar antes de devolver, incluir Leaflet en la copia inicial y que las versiones coincidan.

**A2. Las zonas del mapa ya vistas tampoco se guardan. [P] · S**
`sw.js:26`. Las teselas llegan como respuesta «opaca» (`ok = false`) y el código exige `r.ok`. La caché de 1500 teselas nunca se llega a crear.
*Arreglo:* pedir las teselas con `crossOrigin` en Leaflet, comprobando cada proveedor.

**A3. Se pueden perder favoritos y salidas. · M**
- Con dos pestañas abiertas, la última que guarda borra lo de la otra. [P]
- Si el navegador no deja guardar, la app dice igualmente «Guardado en favoritos». [P]
- Al reordenar una salida se eliminan para siempre los sitios que en ese momento no están cargados (evento retirado, fallo al bajar las áreas). [P]
- Un fichero importado con una fecha mal formada se acepta, se guarda y rompe la sección Salidas. [P: el error; C: que se guarda]
- Los eventos pasados se borran de los datos, y con ellos desaparecen de favoritos y salidas antiguas. [C]

*Arreglo:* fusionar con lo guardado antes de escribir y escuchar cambios de otras pestañas; avisar del fallo; validar lo importado; guardar en la salida nombre, fecha y coordenadas del sitio.

**A4. La actualización semanal falló cuatro semanas seguidas sin que se notara. [C] · S**
30/11, 7/12, 14/12 y 21/12: los datos se guardaron en el repositorio, pero no se publicaron («Get Pages site failed: Not Found»). Causa probable: el repositorio era privado y GitHub Pages quedó desactivado. Desde hoy vuelve a publicar.
*Arreglo:* si el repositorio debe ser privado, hace falta otro alojamiento o un plan de pago; en todo caso, un aviso visible cuando falle.

**A5. Los datos se publican sin ninguna validación. [P para Overpass, C para el resto] · S–M**
- Overpass puede responder «correcto» con datos incompletos. Con una respuesta vacía simulada, `fetch_areas.py` deja 0 áreas (hoy hay 1810) y el flujo lo publicaría.
- Un `places.json` roto también se publicaría y dejaría la app sin sitios.
- Los scripts escriben directamente sobre el fichero final.

*Arreglo:* un validador (esquema, ids, fechas, URL, caída brusca del número de sitios) obligatorio antes de publicar, y escritura a fichero temporal.

## Seguridad

No hay servidor, cuentas ni secretos en el repositorio, y los textos se escapan bien. No he logrado ejecutar código ajeno. Quedan refuerzos:

| Id | Hallazgo | Prioridad | Coste |
|---|---|---|---|
| S1 | Las webs que llegan de OpenStreetMap, editable por cualquiera, se ponen como enlace sin comprobar que sean `http(s)`: admite `javascript:`. Al pulsarlo en la prueba no se ejecutó nada (el visor bloqueó la ventana), así que no está demostrado como explotable. Hoy no hay ninguno, pero sí 4 direcciones mal formadas que dan enlaces rotos [P] | Media | S |
| S2 | La dirección de una foto puede inyectar estilos en la lista y tapar la pantalla [P, con un dato manipulado] | Media | S |
| S3 | Leaflet se carga de un tercero sin huella de integridad y no hay política de contenido (CSP). Mejor servirlo desde la propia web: ayuda también a A1 [C] | Media | S |
| S4 | El trabajo que lee cientos de webs ajenas tiene permiso para escribir en el repositorio y publicar; las acciones van por etiqueta, no por versión exacta [C] | Media | M |
| S5 | Las fotos se cargan desde 911 webs ajenas, que ven la IP del visitante. Al ser público, conviene revisar derechos: 137 son de park4night [C] | Baja | M |
| S6 | `HOME` publica unas coordenadas en Mataró. Parecen genéricas del centro; confirmar que no son las de casa [C] | Baja | S |

## Diseño

| Id | Hallazgo | Prioridad | Coste |
|---|---|---|---|
| D1 | `app.js` lo contiene todo en 521 líneas muy densas (hasta 800 caracteres), con estado global y HTML en cadenas. Cualquier cambio toca varias cosas a la vez. Separar en módulos nativos (datos, guardado, mapa, lista, ficha, salidas), sin necesidad de compilar | Alta a medio plazo | L |
| D2 | No hay pruebas ni revisión automática. Empezar por fechas, filtros, guardado e importación | Media | M |
| D3 | Cualquier error al arrancar se muestra como fallo de conexión. Una dirección terminada en `#%E0` lo provoca con los 3427 sitios ya cargados [P] | Media | S |
| D4 | El botón «atrás» no cierra la ficha, y abrir otro enlace a un sitio con la app abierta no hace nada [C] | Media | S |
| D5 | Los pasos de publicación están duplicados en dos flujos con colas distintas, que pueden pisarse. El semanal marca los ficheros con la versión anterior: la web sirve `?v=2cd67fd` con el commit `9ee9af5` [C] | Media | S |
| D6 | El vocabulario de tipos, capas y campos está repetido entre `app.js`, los scripts y `CLAUDE.md` [C] | Baja | S |
| D7 | Restos: código sin uso (`flush`, `dirty`, `writing`, `padL`, `estRef`, `askText`), panel `?debug`, `.pyc` en el repositorio y falta de `.gitignore` [C] | Baja | S |
| D8 | Accesibilidad: botones dentro de elementos con papel de botón, y la ficha no recibe el foco al abrirse [C] | Baja | M |

## Eficiencia

El mapa va muy bien: con los 3427 sitios, redibujar cuesta unos 2,5 ms, filtrar 4 ms y sugerir menos de 4 ms, en este Mac. **No merece la pena reescribirlo.** Lo mejorable es la descarga:

| Id | Hallazgo | Prioridad | Coste |
|---|---|---|---|
| E1 | La lista usa la foto original como miniatura: 216 KB de mediana (muestra de 120; máximo 6,6 MB), y se cargan las 40 a la vez. Hasta unos 8 MB por tanda, estimado. Usar `<img loading="lazy">` y miniaturas donde existan | Alta en móvil | S–M |
| E2 | Nada aparece hasta bajar los tres ficheros de datos (unos 530 KB comprimidos). Fotos y áreas pueden llegar después | Media | S |
| E3 | `photos.json` envía al navegador 542 registros de fotos fallidas que solo usa el script. Ahorro pequeño (unos 9 KB comprimidos), pero separa datos internos de publicados | Baja | S |
| E4 | Una foto ya encontrada no se vuelve a comprobar: 4 de 120 dieron error (403 o 404) | Baja | S |
| E5 | Los colores se releen del estilo unas 1850 veces por redibujado; bastaría leerlos una vez. Se notaría, si acaso, en móviles modestos | Baja | S |
| E6 | Los datos completos se guardan de nuevo cada semana; el repositorio crecerá, aunque hoy ocupa 1,4 MB | Baja | — |

## Orden propuesto

1. **Que no falle de viaje:** A1, A2, S3.
2. **Que no se pierda nada tuyo:** A3, D3.
3. **Que los datos no se rompan solos:** A4, A5, S1, S2, D5.
4. **Más ligera en el móvil:** E1, E2, D4.
5. **Ordenar el código:** D2 primero y después D1, D6 y D7.

## Qué no cubre

- No se ha probado en un iPhone o Android real, ni en Safari; las medidas son de escritorio.
- No se ha comprobado si la información de cada sitio es correcta, ni las webs de las fuentes.
- `app.css` no se ha revisado a fondo.
