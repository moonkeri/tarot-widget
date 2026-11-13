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
deck/cards/   imagenes de las cartas
widget/       el HTML, CSS, fields y JS compartidos por los dos widgets
scripts/      generadores del mazo y de los placeholders
tests/        pruebas con node:test
docs/         documentacion
```

## El mazo y GitHub Pages

El mazo se sirve desde **GitHub Pages**: las 78 imagenes de las cartas y el `deck.json`
que las indexa se publican como sitio estatico y el widget los carga por URL desde ahi.
El panel de control lee los datos de la carta desde ese mismo origen, de modo que el mazo
siempre es el mismo para OBS y para el panel, sin depender de un servidor propio.

## Desarrollo

```bash
npm test              # ejecuta las pruebas
npm run placeholders  # genera los placeholders de las cartas
npm run deck          # genera el mazo
```

## Uso

No hay dos HTML distintos: existe un unico `widget/index.html`, **identico** para los dos
widgets. Se pega en el tab **HTML** del editor de widgets de StreamElements (junto con
`widget/styles.css`, `widget/fields.json` y los archivos JS del tab **JS**). No se abre
desde disco ni se carga por URL: el widget corre bajo `streamelements.com` y lo unico que
consume de GitHub Pages es el mazo.

1. Publica el mazo con GitHub Pages y reemplaza `TU-USUARIO` por tu usuario en las URLs.
2. En StreamElements, crea un overlay y **dos Custom Widgets** (uno para OBS, otro para el
   panel). Pega el mismo contenido en los cuatro tabs de cada uno; lo unico que cambia
   son los fields: `mode = display` en el de OBS y `mode = control` (con `deckUrl`) en el
   del panel.
3. En OBS, anade una *fuente de navegador* (Browser Source) apuntando a la **URL del
   overlay** — contiene un token de tu cuenta, no la compartas.
4. Abre la **URL del widget control** en una pestana del navegador (es privada, no la ve
   el chat).

La guia paso a paso esta en [`docs/SE-GUIDE.md`](docs/SE-GUIDE.md).

El estado se comparte entre ambas piezas mediante `SE_API.store`, por lo que ambos
documentos deben cargarse bajo el contexto de StreamElements.
