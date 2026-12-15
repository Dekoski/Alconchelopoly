/* =====================================================================
   Prueba de humo de la interfaz (jsdom, sin navegador)
   =====================================================================
   Carga index.html con jsdom, inicia una partida (1 humano + 3 IA),
   juega turnos reales pulsando los botones, atiende todos los modales
   (compra, subasta, cartas, cárcel) y al final recarga la página con la
   partida guardada para comprobar que se reanuda.
   ===================================================================== */
'use strict';

const path = require('path');
const fs = require('fs');
const { JSDOM, requestInterceptor } = require('jsdom');

const RAIZ = path.join(__dirname, '..');
const INDEX = path.join(RAIZ, 'index.html');
const SAVE_KEY = 'alconchelopoly_partida_v1';

// jsdom resuelve los recursos contra la url http://localhost/; interceptamos
// esas peticiones y servimos los ficheros reales del proyecto desde disco.
const interceptorLocal = requestInterceptor((request) => {
  let u;
  try { u = new URL(request.url); } catch (e) { return undefined; }
  if (u.hostname !== 'localhost') return undefined;
  const rel = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
  const file = path.join(RAIZ, rel);
  if (!fs.existsSync(file)) return undefined;
  const tipo = file.endsWith('.css') ? 'text/css'
    : file.endsWith('.js') ? 'application/javascript'
    : 'text/html';
  return new Response(fs.readFileSync(file), { headers: { 'Content-Type': tipo } });
});

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ ' + msg); }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cargarPartida(seedState) {
  const errores = [];
  const dom = await JSDOM.fromFile(INDEX, {
    runScripts: 'dangerously',
    resources: { interceptors: [interceptorLocal] },
    url: 'http://localhost/',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.addEventListener('error', (e) => errores.push(String(e.message || e.error)));
      if (seedState) window.localStorage.setItem(SAVE_KEY, seedState);
    },
  });
  // Esperar a que los scripts clásicos se ejecuten y el tablero se construya.
  const t0 = Date.now();
  while (Date.now() - t0 < 10000) {
    const d = dom.window.document;
    if (d.querySelectorAll('.casilla').length === 40) break;
    await sleep(50);
  }
  return { dom, errores };
}

function $(dom, sel) { return dom.window.document.querySelector(sel); }
function click(dom, sel) {
  const el = $(dom, sel);
  if (!el) return false;
  el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  return true;
}
function modalAbierto(dom) {
  const m = $(dom, '#modal-root');
  return m && !m.classList.contains('oculto');
}

async function main() {
  console.log('\n— Interfaz (jsdom) —');

  /* ---------- 1. arranque en limpio: pantalla de configuración ---------- */
  let { dom, errores } = await cargarPartida(null);
  let d = dom.window.document;

  ok(d.querySelectorAll('.casilla').length === 40, 'el tablero se construye con 40 casillas');
  ok(!$(dom, '#setup').classList.contains('oculto'), 'aparece la pantalla de configuración');
  ok(d.querySelectorAll('.setup-jugador').length === 4, 'la configuración trae 4 jugadores por defecto');

  /* ---------- 2. empezar la partida ---------- */
  click(dom, '#setup-empezar');
  await sleep(300);
  ok($(dom, '#setup').classList.contains('oculto'), 'la configuración se cierra al empezar');
  ok($(dom, '#jugadores').children.length === 4, 'se listan los 4 jugadores');
  ok(/Turno de/.test($(dom, '#turno-info').textContent), 'se indica de quién es el turno');

  /* ---------- 3. jugar turnos humanos atendiendo modales ---------- */
  let tiradasHumanas = 0;
  let modalesAtendidos = 0;
  let termino = false;
  const limite = Date.now() + 90000;

  while (Date.now() < limite && tiradasHumanas < 12 && !termino) {
    // modales: cartas, compra, subasta, cárcel, fin de partida
    if (modalAbierto(dom)) {
      if ($(dom, '#f-nueva') || $(dom, '#f-cerrar')) {
        click(dom, '#f-cerrar');
        termino = true;
        break;
      }
      if ($(dom, '#m-carta-ok')) { click(dom, '#m-carta-ok'); modalesAtendidos++; }
      else if ($(dom, '#m-comprar')) {
        const comprar = $(dom, '#m-comprar');
        click(dom, comprar.disabled ? '#m-subastar' : '#m-comprar');
        modalesAtendidos++;
      }
      else if ($(dom, '#m-pasar')) { click(dom, '#m-pasar'); modalesAtendidos++; }
      else if ($(dom, '#c-tirar')) { click(dom, '#c-tirar'); modalesAtendidos++; }
      else if ($(dom, '#i-continuar')) { click(dom, '#i-continuar'); }
      else await sleep(80);
      continue;
    }
    // turno humano: tirar dados
    const btn = $(dom, '#btn-tirar');
    if (btn && !btn.disabled) {
      click(dom, '#btn-tirar');
      tiradasHumanas++;
      await sleep(120);
      continue;
    }
    await sleep(100);
  }

  ok(tiradasHumanas >= 3, `el jugador humano tiró los dados ${tiradasHumanas} veces`);
  ok(modalesAtendidos >= 1, `se atendieron ${modalesAtendidos} modales (cartas/compra/subasta/cárcel)`);
  ok($(dom, '#log').children.length > 3, 'la crónica del pueblo se va llenando');
  ok(errores.length === 0, `sin errores de JavaScript en la página${errores.length ? ': ' + errores.join(' | ') : ''}`);

  // el dinero nunca es negativo
  const dineros = [...d.querySelectorAll('.j-dinero')].map((e) => parseInt(e.textContent, 10));
  ok(dineros.length === 4 && dineros.every((x) => x >= 0), 'ningún jugador tiene dinero negativo');

  /* ---------- 4. guardar y reanudar ---------- */
  const guardado = dom.window.localStorage.getItem(SAVE_KEY);
  ok(!!guardado, 'la partida queda guardada en localStorage');

  dom.window.close();

  if (guardado) {
    const segunda = await cargarPartida(guardado);
    const d2 = segunda.dom.window.document;
    ok(!$(segunda.dom, '#modal-root').classList.contains('oculto') || $(segunda.dom, '#btn-tirar'), 'al recargar hay forma de continuar');
    if ($(segunda.dom, '#i-continuar')) {
      click(segunda.dom, '#i-continuar');
      await sleep(400);
    }
    ok(segunda.dom.window.document.querySelectorAll('.casilla').length === 40, 'la partida guardada se reanuda con el tablero intacto');
    ok(segunda.errores.length === 0, `reanudar no produce errores${segunda.errores.length ? ': ' + segunda.errores.join(' | ') : ''}`);
    segunda.dom.window.close();
  }

  console.log(`\n${passed} pasadas, ${failed} fallidas\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });