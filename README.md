# Tarot Widget para Twitch

Widget de Tarot para Twitch, compuesto por dos piezas que se comunican a traves de
`SE_API.store` de StreamElements:

- **`control`**: panel de control privado. Se abre en una pestana del navegador y es
  donde el streamer elige las cartas (baraja, reparte, revela, limpia el estado).
- **`display`**: widget visible para el chat. Se carga en OBS como *fuente de navegador*
  (Browser Source) y muestra las cartas seleccionadas.

No hay build step, bundler ni transpilador: el proyecto es JavaScript puro y el codigo se
usa tal cual. Tampoco hay dependencias: las pruebas usan el runner integrado de Node
(`node --test`).

## Estructura

```
deck/cards/         imagenes de las cartas
deck/deck.json      catalogo con los datos y las URLs absolutas de las 78 cartas
widget/index.html   HTML comun a los dos widgets
widget/styles.css   CSS comun a los dos widgets
widget/fields.json  campos configurables de StreamElements
widget/*.js         logica y arranque de los dos widgets
scripts/            generadores del mazo y de los placeholders
tests/              pruebas con node:test
docs/               documentacion
```

## El mazo y GitHub Pages

El mazo se sirve desde **GitHub Pages**: las 78 imagenes de las cartas y el `deck.json`
que las indexa se publican como sitio estatico y el widget los carga por URL desde ahi.
El panel de control lee los datos de la carta desde ese mismo origen, de modo que el mazo
siempre es el mismo para OBS y para el panel, sin depender de un servidor propio.

Antes de publicar, reemplaza `TU-USUARIO` por tu usuario de GitHub en:

- `scripts/card-names.mjs`, que define el `baseUrl` por defecto del mazo.
- `widget/fields.json`, que define el `deckUrl` inicial del widget control.

Despues ejecuta `npm run deck` para regenerar `deck/deck.json` y publica ambos cambios.

## Cargar tus imagenes reales

El repositorio incluye 78 placeholders SVG de ejemplo. Sirven para calibrar el diseno
en OBS, pero no son la baraja final: tu mazo son las 78 ilustraciones que vas a subir.

El flujo es este:

```bash
# 1. Copia tus 78 archivos a deck/cards/ con los nombres de la lista de abajo.
#    Si conservas los placeholders, puedes dejarlos: el generador da prioridad
#    a la imagen real (.jpg/.jpeg/.png/.webp) sobre el placeholder .svg.
# 2. Regenera el deck.json (las URLs de imagen son absolutas)
npm run deck
# 3. Sube los cambios a GitHub
git add deck/ && git commit -m "feat: mazo real" && git push
```

El paso 2 debe imprimir:

```
78 cartas - 78 imagenes - 0 omitidas
```

### Los 78 nombres de archivo esperados

El **nombre base** (sin extension) tiene que coincidir exactamente con la lista. La
extension puede ser `.jpg`, `.jpeg`, `.png`, `.webp` o `.svg`.

Arcana mayores (22):

```
major-00-fool            major-11-justice
major-01-magician        major-12-hanged-man
major-02-high-priestess  major-13-death
major-03-empress         major-14-temperance
major-04-emperor         major-15-devil
major-05-hierophant      major-16-tower
major-06-lovers          major-17-star
major-07-chariot         major-18-moon
major-08-strength        major-19-sun
major-09-hermit          major-20-judgement
major-10-wheel-of-fortune major-21-world
```

Arcana menores (56): `minor-<rank>-<palo>`, con los palos `cups`, `coins`, `swords` y
`wands`, y los ranks `ace`, `two`, `three`, `four`, `five`, `six`, `seven`, `eight`,
`nine`, `ten`, `page`, `knight`, `queen`, `king`.

```
minor-ace-cups      minor-two-cups      minor-three-cups    minor-four-cups
minor-five-cups     minor-six-cups      minor-seven-cups    minor-eight-cups
minor-nine-cups     minor-ten-cups      minor-page-cups     minor-knight-cups
minor-queen-cups    minor-king-cups

minor-ace-coins     minor-two-coins     minor-three-coins   minor-four-coins
minor-five-coins    minor-six-coins     minor-seven-coins   minor-eight-coins
minor-nine-coins    minor-ten-coins     minor-page-coins    minor-knight-coins
minor-queen-coins   minor-king-coins

minor-ace-swords    minor-two-swords    minor-three-swords  minor-four-swords
minor-five-swords   minor-six-swords    minor-seven-swords  minor-eight-swords
minor-nine-swords   minor-ten-swords    minor-page-swords   minor-knight-swords
minor-queen-swords  minor-king-swords

minor-ace-wands     minor-two-wands     minor-three-wands   minor-four-wands
minor-five-wands    minor-six-wands     minor-seven-wands   minor-eight-wands
minor-nine-wands    minor-ten-wands     minor-page-wands    minor-knight-wands
minor-queen-wands   minor-king-wands
```

Si tu mazo tiene las cartas en otro orden o con otros nombres, renombralas: el generador
mapea por nombre de archivo, no por orden de lectura.

### Si el mazo esta incompleto

Puedes subir las imagenes **de a poco**: el generador escribe el `deck.json` igualmente y
avisa por stderr de cuantas cartas faltan y **como hay que llamar a cada archivo**:

```
El mazo esta incompleto: 40 de 78 cartas; faltan 38.
Faltan estos 38 archivos en "<la ruta de deck/cards>" (sin extension):
minor-two-cups, minor-three-cups, minor-six-cups, ... (la lista completa, los 38 nombres).
```

La lista no se trunca: son como mucho 78 nombres y son **los mismos nombres base de la
lista de arriba**, asi que puedes copiarlos tal cual al renombrar tus imagenes (la
extension puede ser `.jpg`, `.jpeg`, `.png`, `.webp` o `.svg`).

El codigo de salida es 0 en ese caso. Si el directorio no tiene **ninguna** carta valida,
el generador no escribe nada (deja intacto el `deck.json` que ya existia), avisa por stderr
y termina con codigo de salida 1.

### Opciones del generador

```bash
node scripts/generate-deck.mjs [--base-url <url>] [--out <ruta>] [--cards <dir>]
```

- `--cards <dir>`: de donde leer las imagenes (por defecto `deck/cards`).
- `--out <ruta>`: donde escribir el `deck.json` (por defecto `deck/deck.json`).
- `--base-url <url>`: el prefijo de las URLs de imagen del `deck.json`.

Las URLs de imagen del `deck.json` son **absolutas** porque el widget se sirve desde
`streamelements.com`, no desde GitHub Pages: una ruta relativa no resolveria ahi.

> **Si cambias el nombre del repositorio o tu usuario de GitHub**, actualiza el `baseUrl`
> de `scripts/card-names.mjs` y vuelve a correr `npm run deck`: el `deck.json` guarda las
> URLs completas, asi que si no lo regeneras las imagenes seguiran apuntando al sitio
> anterior.

## Desarrollo

```bash
npm test              # ejecuta las pruebas
npm run placeholders  # genera los placeholders de las cartas
npm run deck          # genera el mazo
```

Las pruebas usan el runner integrado de Node (`node --test`) y no requieren instalar
dependencias.

## Uso

No hay dos HTML distintos: existe un unico `widget/index.html`, **identico** para los dos
widgets. Se pega en el tab **HTML** del editor de widgets de StreamElements (junto con
`widget/styles.css`, `widget/fields.json` y los archivos JS del tab **JS**). No se abre
desde disco ni se carga por URL: el widget corre bajo `streamelements.com` y lo unico que
consume de GitHub Pages es el mazo.

En el tab **JS**, pega los seis archivos en este orden: `deck-logic.js`,
`control-logic.js`, `display-logic.js`, `display.js`, `control-app.js` y `bootstrap.js`.
`bootstrap.js` debe ir al final.

1. Publica el mazo con GitHub Pages y reemplaza `TU-USUARIO` por tu usuario en las URLs.
2. En StreamElements, crea un overlay y **dos Custom Widgets** (uno para OBS, otro para el
   panel). Pega el mismo contenido en los cuatro tabs de cada uno; lo unico que cambia
   son los fields: `mode = display` en el de OBS y `mode = control` (con `deckUrl`) en el
   del panel.
3. En OBS, anade una *fuente de navegador* (Browser Source) apuntando a la **URL del
   overlay** — contiene un token de tu cuenta, no la compartas.
4. Abre la **URL del widget control** en una pestana del navegador (es privada, no la ve
   el chat).

La guia paso a paso, los checklists de verificacion del aislamiento y las comprobaciones
en OBS estan en [`docs/SE-GUIDE.md`](docs/SE-GUIDE.md).

El estado se comparte entre ambas piezas mediante `SE_API.store`, por lo que ambos
documentos deben cargarse bajo el contexto de StreamElements.
