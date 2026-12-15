# 🌾 Alconchelopoly

El juego de mesa clásico estilo Monopoli, ambientado en **Alconchel de Ariza (Zaragoza)**:
sus calles, sus peñas (Los Buitres, El puto cerrojo, El Navajuelo y La Casica),
el **Bar del Pueblo**, la **Tienda de Ana y Luis Miguel** y las Eras —siendo la
**Era de los Saez** la zona más cara del tablero (400 €).

Se puede jugar **en el navegador** (sitio web estático, hosteable en cualquier
servidor) o como **aplicación instalable** para Windows y Linux (Electron).

---

## Estructura del proyecto

```
index.html          — página única del juego
css/style.css       — tema rural (papel de era, madera y verdes de campo)
js/data.js          — TODO el contenido editable: tablero, cartas, fichas,
                      colores, textos de historia del pueblo
js/engine.js        — motor del juego (lógica pura, sin DOM, testeable en Node)
js/ui.js            — interfaz: tablero 11×11, dados, modales, turnos, IA,
                      guardado en localStorage
electron/           — envoltorio de escritorio (main.js + preload.js)
tests/              — engine.test.js (30 pruebas) y ui.smoke.js (15 pruebas
                      de interfaz con jsdom)
assets/             — icono de la aplicación (icon.png / icon.ico)
dist/               — instaladores generados (AppImage, .deb, setup .exe)
```

## Jugar en el navegador

No necesita instalación ni servidor: basta con abrir `index.html` con doble
clic. Para publicarlo **online**, sube la carpeta a cualquier hosting estático
(GitHub Pages, Netlify, Cloudflare Pages, tu propio servidor…): son solo
HTML/CSS/JS, sin backend.

> Nota: «online» aquí significa *jugable desde una web*. El multijugador por
> red en tiempo real requeriría un servidor de juego, que no forma parte
> de esta versión (se juega contra la IA o en el mismo dispositivo).

## Jugar como aplicación de escritorio

```bash
npm install        # instala electron y electron-builder
npm start          # arranca la app en desarrollo
```

## Generar instaladores

```bash
npm run dist:linux   # AppImage + .deb  →  dist/
npm run dist:win     # instalador NSIS (.exe)  →  dist/
npm run dist         # ambos a la vez
```

El instalador de Windows se puede construir desde Linux sin problemas
(electron-builder descarga las herramientas necesarias). En Windows también
funciona directamente con `npm run dist:win`.

## Pruebas

```bash
npm test        # motor del juego (30 pruebas en Node)
npm run test:ui # interfaz completa en jsdom (15 comprobaciones)
npm run test:all
```

## Personalizar el juego

Todo el contenido vive en **`js/data.js`** y está pensado para editarse a mano:

- `TABLERO`: las 40 casillas (nombres, precios, grupos de color, descripciones).
- `CARTAS_SUERTE` / `CARTAS_CAJA`: 14 cartas de cada mazo.
- `FICHAS`: los 8 jugadores (burro, tractor, cabra, bota, botijo, gallo,
  sombrero y bici).
- `VECINOS`: vecinos del pueblo con nombre propio (Ángel, Juancar, …), cada
  uno con su ficha recomendada y su rol; son los nombres que vienen por
  defecto en la pantalla de configuración de la partida.
- `HISTORIA_PUEBLO`: textos con guiños a la historia y tradiciones del pueblo.
- `MONEY_START`, `SALARIO`, `DENOMINACIONES`: economía del juego.

> **Importante:** los nombres de calles son nombres rurales aragoneses
> verosímiles pero **no están verificados** con el callejero real de
> Alconchel de Ariza (la investigación en internet se desestimó a propósito).
> Sustitúyelos fácilmente en `js/data.js` por las calles reales del pueblo:
> cada casilla tiene su `nombre`, su `desc` (descripcioncillo con guiño rural)
> y su `price`.

## Reglas (resumen)

- 40 casillas, 22 propiedades en 8 grupos de color, 4 peñas, Bar y Tienda.
- Al pasar por la Plaza del Pueblo (Salida) cobras 200 €.
- monopolio → alquiler ×2; casas y hoteles con construcción **pareja**.
- Peñas: 25/50/100/200 € según cuántas tenga el dueño.
- Bar y Tienda: 4× (o 10× con los dos) lo que caiga en los dados.
- Si rechazas una compra, la propiedad se **subasta** (regla configurable).
- Cárcel («el rincón de pensar del Bar»): dobles, 50 € o la carta.
- Hipotecas al 50 % del precio, con 10 % de interés al levantar.
- Sin dinero ni qué liquidar → **quiebra** y el acreedor se lleva todo.
- Gana el último jugador en pie.