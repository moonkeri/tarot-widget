# Guia de configuracion en StreamElements y OBS

Esta guia instala el widget de Tarot para Twitch en StreamElements y en OBS, y
incluye las comprobaciones finales del aislamiento entre el panel privado y el
widget visible.

## Que se va a instalar

El proyecto usa dos widgets distintos dentro de un mismo overlay de
StreamElements:

- **Widget display**: el que se ve en OBS. Solo muestra las cartas asignadas.
- **Widget control**: el panel privado. Se abre en una pestana del navegador y
  permite elegir las cartas.

Los dos widgets usan **exactamente el mismo HTML, CSS, campos y archivos
JavaScript**. Lo unico que cambia es el campo `mode` y, en el panel, el campo
`deckUrl`.

## Antes de empezar: dos advertencias

1. La URL del overlay de StreamElements contiene un token de tu cuenta.
   **No la compartas, no la muestres en directos y no la pegues en un issue
   publico.** La URL del widget control tambien es privada.
2. Reemplaza `TU-USUARIO` por tu nombre de usuario de GitHub en los dos sitios
   indicados abajo. `TU-USUARIO` es un placeholder, no una parte funcional del
   widget.

## 1. Publicar el mazo en GitHub Pages

El mazo son 78 imagenes y el archivo `deck/deck.json` que las indexa. Ambos se
publican como sitio estatico.

1. Sube el repositorio a GitHub.
2. Abre **Settings -> Pages** en el repositorio.
3. En **Build and deployment**, selecciona **Deploy from a branch**.
4. Elige la rama `main` y la carpeta `/ (root)`, y guarda.
5. Espera a que GitHub termine la publicacion. La URL tendra esta forma:
   `https://TU-USUARIO.github.io/tarot-widget/`.

Comprueba que estas dos URLs responden en el navegador:

- `https://TU-USUARIO.github.io/tarot-widget/deck/deck.json`
- `https://TU-USUARIO.github.io/tarot-widget/deck/cards/major-00-fool.svg`

Si la segunda no existe todavia, el repositorio esta usando los placeholders de
desarrollo; continua y consulta la seccion [Usar imagenes reales](#usar-imagenes-reales).

## 2. Reemplazar `TU-USUARIO` en el repositorio

Hay dos valores que deben apuntar a tu publicacion:

1. `scripts/card-names.mjs`: cambia
   `https://TU-USUARIO.github.io/tarot-widget/deck/`.
2. `widget/fields.json`: cambia
   `https://TU-USUARIO.github.io/tarot-widget/deck/deck.json`.

El primer valor es el `baseUrl` por defecto que usa `scripts/generate-deck.mjs`
al regenerar `deck/deck.json`. El segundo es el valor inicial del campo
`deckUrl` del widget control.

Despues, regenera el mazo y publica los cambios:

```bash
npm run deck
git add scripts/card-names.mjs widget/fields.json deck/deck.json
git commit -m "docs: configura las URLs del mazo"
git push
```

Comprueba que `deck/deck.json` ya no contiene `TU-USUARIO` y que las URLs de
cada carta son absolutas. Por ejemplo:

```bash
grep -n "TU-USUARIO" scripts/card-names.mjs widget/fields.json deck/deck.json
```

El comando no debe mostrar ninguna linea.

> No reemplaces `TU-USUARIO` dentro de `widget/index.html`: ese archivo no
> contiene la URL del mazo. Los scripts se cargan desde el tab **JS** de
> StreamElements, no como `<script src>` en el HTML.

## 3. Crear el overlay y los dos widgets

1. En StreamElements, abre el panel de control de tu canal y crea un overlay.
2. Abre el editor del overlay y anade dos widgets **Custom Widget**.
3. Ponles nombres que te permitan distinguirlos, por ejemplo `Tarot Display` y
   `Tarot Control`.

### Configurar cada widget

En **cada uno** de los dos widgets, pega lo siguiente:

- Tab **HTML**: el contenido de `widget/index.html`.
- Tab **CSS**: el contenido de `widget/styles.css`.
- Tab **FIELDS**: el contenido de `widget/fields.json`.
- Tab **JS**: el contenido de los seis archivos JavaScript en el orden exacto
  indicado abajo.

El HTML no lleva etiquetas `<script>` y no debes pegar ningun
`<script src="...">` en ese tab. Todo el JavaScript va en el tab **JS**.

### Orden obligatorio del tab JS

Pega los seis archivos como scripts clasicos, **en este orden y sin nada entre
medio**:

1. `widget/deck-logic.js`
2. `widget/control-logic.js`
3. `widget/display-logic.js`
4. `widget/display.js`
5. `widget/control-app.js`
6. `widget/bootstrap.js`

`bootstrap.js` va al final porque es el archivo que registra el evento
`onWidgetLoad` y, al dispararse, inicializa el modo correcto llamando a
`TarotControlApp.init` o `TarotDisplayApp.init`. Esos objetos globales deben
existir antes, asi que los cinco archivos anteriores tienen que estar
evaluados cuando `bootstrap.js` se carga. El tab JS es largo, pero
StreamElements lo acepta: puedes pegar los seis archivos en un unico bloque
separado por lineas en blanco. Lo importante es conservar el orden, no pegar
nada entre medio y no envolver cada archivo en una etiqueta `<script>`:
StreamElements ya envuelve el tab JS en su propio `<script>`, pega solo el
codigo.

### Valores de los campos

En el widget **display**:

- `mode = display`
- `storeKey = tarotState`
- Los demas campos pueden quedar con sus valores por defecto.

En el widget **control**:

- `mode = control`
- `storeKey = tarotState`
- `deckUrl = https://TU-USUARIO.github.io/tarot-widget/deck/deck.json`
- Los demas campos pueden quedar con sus valores por defecto.

Los dos widgets deben usar el mismo `storeKey`, porque es la clave por la que
comparten la tirada mediante `SE_API.store`.

Guarda cada widget antes de continuar.

### Copiar las URLs de los widgets

StreamElements no muestra la URL de un widget en un campo de texto: hay que
copiarla desde el menu de tres puntos del widget.

- En la lista de widgets del overlay, abre el menu de tres puntos del widget
  **Tarot Display** y elige **Copy URL**. Esa es la URL del overlay con el token
  que va en OBS.
- Abre el menu de tres puntos del widget **Tarot Control** y elige **Copy
  URL**. Esa es la URL del panel de control que se abre en el navegador.

## 4. Anadir la fuente de navegador en OBS

1. En OBS, abre **Sources -> + -> Browser**.
2. Ponle nombre, por ejemplo `Tarot`.
3. En **URL**, pega la **URL del overlay** de StreamElements que copiaste en el
   paso anterior (**Copy URL** del widget **Tarot Display**), no una ruta local
   ni la URL de GitHub Pages.
4. En **Width** y **Height**, usa el tamano de tu overlay (por ejemplo
   `1280 x 720`), que es lo que espera el widget para que las cartas se escalen
   bien.
5. Desactiva **Shutdown source when not visible**.
6. Desactiva **Refresh browser when scene becomes active**.

Las dos ultimas opciones son importantes: si se activan, OBS puede destruir la
fuente o recargarla al cambiar de escena, y la tirada puede desaparecer de la
pantalla hasta que el display la restaure.

> **La URL del overlay contiene un token de tu cuenta.** No la publiques ni la
> compartas. OBS la guarda localmente; revisala antes de enviar capturas de
> configuracion.

## 5. Abrir el panel de control

1. Abre la **URL del widget control** en una pestana del navegador. Para
   obtenerla, abre el menu de tres puntos del widget **Tarot Control** en la
   lista de widgets del overlay y elige **Copy URL**. Es la URL del segundo
   Custom Widget dentro del overlay, no la URL publica del overlay.
2. Comprueba que aparece el panel con los layouts, los slots, el buscador y las
   78 thumbnails.
3. Deja esta pestana abierta durante la transmision: es el control privado y
   el chat no la ve.

Los dos widgets deben estar dentro del **mismo overlay** para compartir el
`SE_API.store` de la cuenta.

## Usar imagenes reales

El repositorio incluye 78 imagenes SVG de ejemplo. Sirven para probar el
flujo completo, pero no son la baraja final.

Para usar tus imagenes:

1. Reemplaza cada archivo de `deck/cards/` conservando el nombre. Los formatos
   admitidos son `.jpg`, `.jpeg`, `.png`, `.webp` y `.svg`.
2. Si has cambiado el nombre de un archivo, usa el patron del generador:
   `major-NN-slug` para los arcana mayores y `minor-<rank>-<suit>` para los
   menores.
3. Regenera el indice:

   ```bash
   npm run deck
   ```

4. Publica `deck/cards/` y `deck/deck.json` en GitHub Pages.
5. Recarga el panel de control y comprueba que las thumbnails muestran tus
   imagenes.

Si mantienes los nombres originales, puedes anadir una imagen raster con el
mismo nombre base y una extension real; el generador da prioridad al archivo
raster sobre el placeholder `.svg`.

La **lista completa de los 78 nombres de archivo** esta en el
[README](../README.md#cargar-tus-imagenes-reales), para que puedas renombrar
sin adivinar.

Si el mazo esta incompleto, `npm run deck` escribe el `deck.json` igualmente y
avisa por stderr de cuantas cartas faltan y de como hay que llamar a cada
archivo que falta (los nombres base de la lista del README). Si el directorio
no tiene ninguna carta valida, no escribe nada y termina con codigo de error 1.

Mientras uses los placeholders, el flujo de la tirada sigue siendo valido: solo
cambian las ilustraciones. Si una URL de imagen no resuelve (por ejemplo, si
no has publicado las imagenes o si no has reemplazado `TU-USUARIO`), el display
sustituye la imagen por el placeholder disenado con `?` y muestra el nombre de
la carta en gris. El mismo placeholder aparece cuando el estado no trae
ninguna URL para esa carta.

# Verificacion final

Las comprobaciones siguientes se hacen con el proyecto ya configurado. Deja
OBS abierto y el panel de control visible en otra pestana.

## Si ves un recuadro rojo en OBS

Si en OBS aparece un **recuadro rojo con texto blanco**, el widget **no arranco**. Es un
aviso deliberado, no un fallo silencioso: significa que a falta un archivo JavaScript o que
los seis se pegaron en el orden equivocado.

Los mensajes que puedes ver y que hacer:

| Mensaje | Causa | Que hacer |
|---|---|---|
| `No se pudo cargar el display: falta display.js.` | No se pegó `display.js` en el tab JS. | Pega los seis archivos (ver el orden obligatorio mas arriba). |
| `No se pudo cargar el display: falta deck-logic.js o TarotDeck no esta disponible.` | Falta `deck-logic.js`, o se pego **despues** de `display.js`. | Revisa que `deck-logic.js` sea el **primer** archivo del tab JS. |
| `No se pudo cargar el panel de control: falta control-app.js.` | No se pegó `control-app.js` en el tab JS. | Pega los seis archivos. |
| `No se pudo cargar el panel de control: falta deck-logic.js o TarotDeck no esta disponible.` | Falta `deck-logic.js`, o se pego **despues** de `control-app.js`. | Revisa que `deck-logic.js` sea el **primer** archivo del tab JS. |

Tambien puedes ver el aviso si un archivo se pego con un error de JavaScript dentro: en ese
caso el archivo siguiente no se carga y el aviso aparece por el archivo que falta.

**El aviso desaparece solo cuando arreglas y vuelves a guardar el widget.** No hace falta
reiniciar OBS.

Si el recuadro no aparece pero tampoco ves cartas, el problema es otro: mira la seccion B
(verificar el flujo completo) para confirmar que el panel de control esta funcionando.

---

## A. Verificar el aislamiento del widget display

> Haz estas comprobaciones en la **URL del widget display**, no en la del
> control. Abre las devtools del navegador y usa la consola como evaluador de
> expresiones. El widget no necesita escribir nada en la consola.

- [ ] **No hay thumbnails en el DOM.** En la consola, ejecuta:

  ```js
  document.querySelectorAll('#deck-grid .card-thumb').length === 0
  ```

  El resultado debe ser `true`. La clase correcta es `.card-thumb`; no
  `.deck-card`.

- [ ] **El campo de busqueda no es visible.** Ejecuta:

  ```js
  document.getElementById('deck-search').offsetParent === null
  ```

  El resultado debe ser `true`. El input esta en el HTML compartido de los dos
  widgets; lo que se comprueba es que no sea visible, no que no exista. El input
  queda dentro de `#control-panel`, que sigue oculto en modo display, y el CSS
  aplica `display: none !important` a los elementos `[hidden]` que cuelgan de
  `#tarot-root`.

- [ ] **El panel de control esta oculto.** Ejecuta:

  ```js
  document.getElementById('control-panel').hidden === true
  ```

  El resultado debe ser `true`. El JavaScript del panel si esta cargado en el
  display, porque el tab JS es identico; el bootstrap solo lo inicializa en
  modo `control`. Lo que se comprueba es que el panel no sea visible, no que
  su codigo no exista.

- [ ] **El display no pide el catalogo.** En la pestana **Network** de las
  devtools, recarga la URL del display y filtra por `deck.json`. No debe haber
  ninguna peticion a `deck.json`. Solo pueden aparecer imagenes de cartas que ya
  esten asignadas.

- [ ] **La imagen mostrada viene del estado.** En el panel control, selecciona
  un slot, asigna una carta y vuelve al display. En la consola del display,
  ejecuta:

  ```js
  Array.from(document.querySelectorAll('#display-layout img.card-img'))
    .map(img => ({ src: img.src, name: img.closest('.card').querySelector('.card-name').textContent }))
  ```

  La URL mostrada debe ser la misma que figura en `assigned.image` del estado
  guardado. Para comprobarlo, en la consola del panel control ejecuta:

  ```js
  TarotControlApp._state().slots
  ```

  Compara el valor `image` de cada slot con el `src` anterior. El selector usa
  `img.card-img` para no incluir el recuadro con `?` de las cartas que llegan
  sin URL. No debe haber ninguna peticion a `deck.json` al asignar.

> Este es el requisito central de aislamiento. Si el display cargara el
> catalogo, una persona que inspeccionase el DOM podria ver el buscador y las
> 78 cartas del mazo.

## B. Verificar el flujo completo en OBS

- [ ] Elige el layout **3 en fila** en el panel. En OBS se reservan tres huecos
  (no se ve nada todavia: los slots vacios son invisibles hasta que les
  asignas una carta).
- [ ] Escribe `luna` en el buscador. Aparece **La Luna**.
- [ ] Selecciona el slot 1 en el panel y haz click en **La Luna**. La carta
  queda asignada a la posicion 1.
- [ ] En el panel, pulsa **DOWN** en esa carta. En OBS la imagen aparece rotada
  180 grados y el nombre **La Luna** sigue horizontal y legible.
- [ ] Cambia el layout a **Cruz (5)**. Los slots se resetean y OBS queda sin
  cartas.
- [ ] Asigna cinco cartas. En OBS aparecen las cinco cartas de la cruz en las
  posiciones correctas: Norte, Oeste, Centro, Este y Sur.
- [ ] Pulsa **Limpiar** en el panel. OBS queda vacio.

## C. Verificar que la tirada sobrevive a un refresh

- [ ] Asigna tres cartas en el panel y comprueba que aparecen en OBS.
- [ ] En OBS, haz click derecho sobre la fuente `Tarot` y elige **Refresh**.
  Las tres cartas deben seguir ahi.
- [ ] Recarga la pestana del panel de control. Las tres cartas deben seguir
  seleccionadas.
- [ ] Reinicia OBS por completo, abre la escena y comprueba que la tirada sigue
  ahi.

Si las cartas desaparecen al recargar el display, el display no esta restaurando
el estado desde `SE_API.store`. Si desaparecen al recargar el panel, el panel
no esta restaurando el estado.

## D. Comprobacion final de seguridad

- [ ] La URL pegada en OBS es la **URL del overlay de StreamElements**, no un
  archivo local ni la URL de GitHub Pages.
- [ ] Las fuentes de OBS tienen desactivadas **Shutdown source when not
  visible** y **Refresh browser when scene becomes active**.
- [ ] No has compartido la URL del overlay ni la URL del widget control: ambas
  pueden contener informacion privada de la cuenta.
- [ ] Los dos widgets usan el mismo `storeKey` (`tarotState`).
- [ ] El widget control tiene `deckUrl` apuntando al `deck.json` publicado y
  el widget display no necesita ese campo.
