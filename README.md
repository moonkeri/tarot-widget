# Tarot Widget para Twitch

Widget de Tarot para Twitch, compuesto por dos piezas que se comunican a traves de
`SE_API.store` de StreamElements:

- **`control`**: panel de control privado. Se abre en una pestana del navegador y es
  donde el streamer elige las cartas (baraja, reparte, revela, limpia el estado).
- **`display`**: widget visible para el chat. Se carga en OBS como *fuente de navegador*
  (Browser Source) y muestra las cartas seleccionadas.

No hay build step, bundler ni transpilador: el proyecto es JavaScript puro y se sirve
tal cual. Tampoco hay dependencias: las pruebas usan el runner integrado de Node
(`node --test`).

## Estructura

```
deck/cards/   imagenes de las cartas
widget/       el widget display (OBS) y el panel control (pestana)
scripts/      generadores del mazo y de los placeholders
tests/        pruebas con node:test
docs/         documentacion
```

## El mazo y GitHub Pages

El mazo se sirve desde **GitHub Pages**: las imagenes de las cartas se publican como
sitio estatico y el widget las carga por URL desde ahi. El panel de control lee los
datos de la carta desde ese mismo origen, de modo que el mazo siempre es el mismo para
OBS y para el panel, sin depender de un servidor propio.

## Desarrollo

```bash
npm test              # ejecuta las pruebas
npm run placeholders  # genera los placeholders de las cartas
npm run deck          # genera el mazo
```

## Uso

1. Sirve el mazo con GitHub Pages y anota la URL base.
2. Abre `widget/control.html` en una pestana del navegador (es privado, no lo ve el chat).
3. En OBS, anade una *fuente de navegador* apuntando a `widget/display.html`.

El estado se comparte entre ambas piezas mediante `SE_API.store`, por lo que ambos
documentos deben cargarse bajo el contexto de StreamElements.
