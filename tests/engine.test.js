/* Test del motor Alconchelopoly — ejecutar con: node tests/engine.test.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'engine.js'), 'utf8'), ctx);
// los `const` de nivel superior viven en el entorno léxico del contexto, no en el sandbox
const Engine = vm.runInContext('Engine', ctx);
const TABLERO = vm.runInContext('TABLERO', ctx);
const MONEY_START = vm.runInContext('MONEY_START', ctx);

let ok = 0;
function t(nombre, fn) {
  try { fn(); ok++; console.log('  ✓ ' + nombre); }
  catch (e) { console.error('  ✗ ' + nombre + '\n    ' + e.message); process.exitCode = 1; }
}

function nuevaPartida(n = 3) {
  return Engine.crearPartida({
    jugadores: Array.from({ length: n }, (_, i) => ({ nombre: 'P' + i, ficha: 'f' + i })),
  });
}

// Fuerza los dados: vals es la secuencia de Math.random (0..1) que consumirá rnd().
// El motor vive en su propio contexto vm con su propio Math: hay que stubbear ESE.
function conDados(vals, fn) {
  const vmMath = vm.runInContext('Math', ctx);
  const orig = vmMath.random;
  let i = 0;
  vmMath.random = () => vals[i++ % vals.length];
  try { return fn(); } finally { vmMath.random = orig; }
}

console.log('— Creación —');
t('crear partida: dinero y propiedades inicializadas', () => {
  const s = nuevaPartida(3);
  assert.strictEqual(s.jugadores.length, 3);
  s.jugadores.forEach(j => assert.strictEqual(j.dinero, MONEY_START));
  assert.strictEqual(Object.keys(s.propiedades).length, 28); // 22 propiedades + 4 peñas + 2 servicios
  assert.strictEqual(s.fase, 'turno');
  assert.strictEqual(s.mazoSuerte.length, 14);
  assert.strictEqual(s.mazoCaja.length, 14);
});

console.log('— Alquileres —');
t('alquiler base y monopolio x2', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 1), 3);   // 60€ x 0.05
  s.propiedades[3].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 1), 6);   // monopolio marrón => x2
});
t('alquiler con casas y hotel', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0; s.propiedades[3].owner = 0;
  s.propiedades[1].houses = 3;
  const r3 = Engine.alquilerDe(s, 1);               // 60 x 1.20 = 72
  assert.strictEqual(r3, 72);
  s.propiedades[1].houses = 4; s.propiedades[1].hotel = true;
  const rh = Engine.alquilerDe(s, 1);               // 60 x 3.00 = 180
  assert.strictEqual(rh, 180);
  assert.ok(rh > r3 && r3 > 6);
});
t('peñas: 25/50/100/200 según cantidad', () => {
  const s = nuevaPartida(2);
  s.propiedades[5].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 5), 25);
  s.propiedades[15].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 5), 50);
  s.propiedades[25].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 5), 100);
  s.propiedades[35].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 5), 200);
});
t('servicios: Bar y Tienda según dados', () => {
  const s = nuevaPartida(2);
  s.propiedades[12].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 12, [3, 4]), 28);  // 7 x 4 (uno)
  s.propiedades[28].owner = 0;
  assert.strictEqual(Engine.alquilerDe(s, 12, [3, 4]), 70);  // 7 x 10 (ambos)
});
t('propiedad hipotecada no cobra alquiler', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0; s.propiedades[1].hipotecado = true;
  assert.strictEqual(Engine.alquilerDe(s, 1), 0);
});

console.log('— Compra y subasta —');
t('comprar propiedad descuenta dinero', () => {
  const s = nuevaPartida(2);
  Engine.offerCompra(s, 1);
  const r = Engine.comprar(s, 0);
  assert.ok(r.ok);
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START - 60);
  assert.strictEqual(s.propiedades[1].owner, 0);
  assert.strictEqual(s.fase, 'turno');
});
t('no se puede comprar sin dinero', () => {
  const s = nuevaPartida(2);
  s.jugadores[0].dinero = 10;
  Engine.offerCompra(s, 39); // Era de los Saez, 400€
  const r = Engine.comprar(s, 0);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(s.propiedades[39].owner, null);
});
t('subasta: el mejor postor se lleva la propiedad', () => {
  const s = nuevaPartida(2);
  Engine.offerCompra(s, 5);
  Engine.rechazarCompra(s);
  assert.strictEqual(s.fase, 'subasta');
  Engine.subastaPujar(s, 0, 100);       // turno de subasta empieza por el que rechazó (0)
  Engine.subastaPasar(s, 1);
  assert.strictEqual(s.propiedades[5].owner, 0);
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START - 100);
  assert.strictEqual(s.fase, 'turno');
});
t('subasta sin pujas: se queda en el banco', () => {
  const s = nuevaPartida(2);
  Engine.offerCompra(s, 5);
  Engine.rechazarCompra(s);
  Engine.subastaPasar(s, 0);
  assert.strictEqual(s.propiedades[5].owner, null);
  assert.strictEqual(s.fase, 'turno');
});
t('rechazar con subastas desactivadas: al banco directamente', () => {
  const s = nuevaPartida(2);
  s.reglas.subastas = false;
  Engine.offerCompra(s, 5);
  Engine.rechazarCompra(s);
  assert.strictEqual(s.fase, 'turno');
  assert.strictEqual(s.propiedades[5].owner, null);
});

console.log('— Construcción y hipotecas —');
t('construir requiere monopolio y va parejo', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0;
  assert.strictEqual(Engine.construir(s, 0, 1).ok, false); // sin monopolio
  s.propiedades[3].owner = 0;
  const r = Engine.construir(s, 0, 1);
  assert.ok(r.ok);
  assert.strictEqual(s.propiedades[1].houses, 1);
  assert.strictEqual(Engine.construir(s, 0, 1).ok, false); // edifica_igual
  Engine.construir(s, 0, 3);
  Engine.construir(s, 0, 1);
  assert.strictEqual(s.propiedades[1].houses, 2);
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START - 3 * 50); // 3 casas x 50€
});
t('hotel reemplaza 4 casas', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0; s.propiedades[3].owner = 0;
  s.jugadores[0].dinero = 100000;
  for (let i = 0; i < 4; i++) { Engine.construir(s, 0, 1); Engine.construir(s, 0, 3); }
  const r = Engine.construir(s, 0, 1);
  assert.ok(r.ok);
  assert.strictEqual(s.propiedades[1].hotel, true);
  assert.strictEqual(s.propiedades[1].houses, 4);
});
t('vender casas va parejo', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0; s.propiedades[3].owner = 0;
  s.jugadores[0].dinero = 10000;
  // llegar a (pos1, pos3) = (2, 2) jugando legalmente
  Engine.construir(s, 0, 1); // (1,0)
  Engine.construir(s, 0, 3); // (1,1)
  Engine.construir(s, 0, 1); // (2,1)
  Engine.construir(s, 0, 3); // (2,2)
  const r = Engine.venderCasa(s, 0, 1);
  assert.ok(r.ok);
  assert.strictEqual(s.propiedades[1].houses, 1); // queda (1,2)
  assert.strictEqual(s.jugadores[0].dinero, 10000 - 4 * 50 + 25);
  const r2 = Engine.venderCasa(s, 0, 1);
  assert.strictEqual(r2.ok, false);               // vende_igual: pos1 < pos3
  const r3 = Engine.venderCasa(s, 0, 3);
  assert.ok(r3.ok);
  assert.strictEqual(s.propiedades[1].houses, 1); // queda (1,1)
  assert.strictEqual(s.jugadores[0].dinero, 10000 - 4 * 50 + 2 * 25);
});
t('hipotecar: valor mitad, levantar con 10% interés', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0;
  const antes = s.jugadores[0].dinero;
  const r = Engine.hipotecar(s, 0, 1);
  assert.ok(r.ok);
  assert.strictEqual(r.valor, 30);
  assert.strictEqual(s.jugadores[0].dinero, antes + 30);
  const r2 = Engine.levantarHipoteca(s, 0, 1);
  assert.ok(r2.ok);
  assert.strictEqual(r2.coste, 33); // 30 + 3 (10%)
  assert.strictEqual(s.jugadores[0].dinero, antes + 30 - 33);
  assert.strictEqual(s.propiedades[1].hipotecado, false);
});
t('no se hipoteca con casas', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0; s.propiedades[3].owner = 0;
  s.propiedades[1].houses = 1; s.propiedades[3].houses = 1;
  assert.strictEqual(Engine.hipotecar(s, 0, 1).ok, false); // con_casas
});

console.log('— Cárcel —');
t('ir a la cárcel y salir pagando 50€', () => {
  const s = nuevaPartida(2);
  Engine.irCarcel(s, 0);
  assert.strictEqual(s.jugadores[0].pos, 10);
  assert.strictEqual(s.jugadores[0].carcel, true);
  const r = Engine.pagarSalidaCarcel(s, 0);
  assert.ok(r.ok);
  assert.strictEqual(s.jugadores[0].carcel, false);
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START - 50);
});
t('carta «sale de la cárcel gratis»: salida sin pagar', () => {
  const s = nuevaPartida(2);
  Engine.irCarcel(s, 0);
  s.jugadores[0].cartaSal = true;
  const r = Engine.pagarSalidaCarcel(s, 0);
  assert.ok(r.ok);
  assert.strictEqual(r.gratis, true);
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START);
  assert.strictEqual(s.jugadores[0].cartaSal, false);
});
t('3er intento sin dobles: paga 50€ y sale moviendo', () => {
  const s = nuevaPartida(2);
  Engine.irCarcel(s, 0);
  s.jugadores[0].turnosCarcel = 2;
  conDados([0.9, 0.05], () => Engine.tirar(s)); // 6 y 1: sin dobles
  assert.strictEqual(s.jugadores[0].carcel, false);
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START - 50);
  assert.strictEqual(s.jugadores[0].pos, 17); // 10 + 7
});
t('dobles en la cárcel: sale y mueve', () => {
  const s = nuevaPartida(2);
  Engine.irCarcel(s, 0);
  conDados([0.5, 0.5], () => Engine.tirar(s)); // 4 y 4
  assert.strictEqual(s.jugadores[0].carcel, false);
  assert.strictEqual(s.jugadores[0].pos, 18); // 10 + 8
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START);
});
t('tres dobles seguidos: a la cárcel', () => {
  const s = nuevaPartida(2);
  conDados([0.5, 0.5, 0.5, 0.5, 0.5, 0.5], () => {
    Engine.tirar(s); Engine.tirar(s); Engine.tirar(s);
  });
  assert.strictEqual(s.jugadores[0].pos, 10);
  assert.strictEqual(s.jugadores[0].carcel, true);
});

console.log('— Pagos, liquidación y quiebra —');
t('pagar más de lo disponible vende casas automáticamente', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0; s.propiedades[3].owner = 0;
  s.propiedades[1].houses = 2; s.propiedades[3].houses = 2;
  s.jugadores[0].dinero = 10;
  const r = Engine.pagar(s, 0, 100, 1);
  assert.ok(r.ok);
  assert.strictEqual(s.jugadores[0].dinero, 10);            // 10 + 4x25 - 100
  assert.strictEqual(s.jugadores[1].dinero, MONEY_START + 100);
  assert.strictEqual(s.propiedades[1].houses, 0);
  assert.strictEqual(s.propiedades[3].houses, 0);
});
t('deuda impagable: quiebra directa', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0;                                // 60€, sin casas
  s.jugadores[0].dinero = 5;
  const r = Engine.pagar(s, 0, 60, null);                    // falta 55; hipotecar solo da 30
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.quiebra, true);
  assert.strictEqual(s.jugadores[0].fuera, true);
});
t('quiebra: pasa las propiedades al acreedor', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0;
  s.jugadores[0].dinero = 0;
  Engine.pagar(s, 0, 500, 1);
  assert.strictEqual(s.jugadores[0].fuera, true);
  assert.strictEqual(s.propiedades[1].owner, 1);
  assert.strictEqual(s.fase, 'terminado');
  assert.strictEqual(s.ganador, 1);
});

console.log('— Cartas —');
t('carta de cobro y de pago', () => {
  const s = nuevaPartida(2);
  const antes = s.jugadores[0].dinero;
  Engine.cartaEfecto(s, 0, { type: 'cobro', amount: 100, texto: 'x' });
  assert.strictEqual(s.jugadores[0].dinero, antes + 100);
  Engine.cartaEfecto(s, 0, { type: 'pago', amount: 40, texto: 'x' });
  assert.strictEqual(s.jugadores[0].dinero, antes + 60);
});
t('carta avanzar_a mueve y resuelve la casilla', () => {
  const s = nuevaPartida(2);
  s.jugadores[0].pos = 20;
  const r = Engine.cartaEfecto(s, 0, { type: 'avanzar_a', pos: 28, texto: 'x' });
  assert.strictEqual(s.jugadores[0].pos, 28);
  assert.strictEqual(r.resolver, true);
});
t('carta ir_carcel envía a la cárcel', () => {
  const s = nuevaPartida(2);
  const r = Engine.cartaEfecto(s, 0, { type: 'ir_carcel', texto: 'x' });
  assert.strictEqual(s.jugadores[0].pos, 10);
  assert.strictEqual(s.jugadores[0].carcel, true);
  assert.strictEqual(r.resolver, false);
});
t('recorrer: cada vecino paga 10€', () => {
  const s = nuevaPartida(3);
  const antes = [s.jugadores[1].dinero, s.jugadores[2].dinero];
  Engine.cartaEfecto(s, 0, { type: 'recorrer', amount: 10, texto: 'x' });
  assert.strictEqual(s.jugadores[1].dinero, antes[0] - 10);
  assert.strictEqual(s.jugadores[2].dinero, antes[1] - 10);
  assert.strictEqual(s.jugadores[0].dinero, MONEY_START + 20);
});
t('reparación: 25 por casa y 100 por hotel', () => {
  const s = nuevaPartida(2);
  s.propiedades[1].owner = 0; s.propiedades[1].houses = 2;
  s.propiedades[3].owner = 0; s.propiedades[3].hotel = true; s.propiedades[3].houses = 4;
  const antes = s.jugadores[0].dinero;
  Engine.cartaEfecto(s, 0, { type: 'reparacion', texto: 'x' });
  assert.strictEqual(s.jugadores[0].dinero, antes - (2 * 25 + 100));
});

console.log('— Simulación aleatoria (4 jugadores IA) —');
t('simulación estable: invariantes mantenidas', () => {
  const s = nuevaPartida(4);
  s.jugadores.forEach(j => { j.ia = true; });

  function resolverCasilla(id, desdeCarta) {
    const j = s.jugadores[id];
    const pos = j.pos;
    const c = Engine.casilla({}, pos);
    if (['propiedad', 'pena', 'servicio'].includes(c.type)) {
      const p = s.propiedades[pos];
      if (p.owner === null) {
        Engine.offerCompra(s, pos);
        if (Engine.iaDecidirCompra(s) === 'comprar' && j.dinero >= c.price) Engine.comprar(s, id);
        else Engine.rechazarCompra(s);
      } else if (p.owner !== id && !p.hipotecado) {
        const renta = Engine.alquilerDe(s, pos, s.dados);
        if (renta > 0) Engine.pagar(s, id, renta, p.owner);
      }
    } else if (c.type === 'impuesto') {
      Engine.pagar(s, id, c.amount, null);
    } else if ((c.type === 'suerte' || c.type === 'caja') && !desdeCarta) {
      const mazo = c.type === 'suerte' ? s.mazoSuerte : s.mazoCaja;
      const carta = Engine.robarCarta(s, mazo);
      const res = Engine.cartaEfecto(s, id, carta);
      if (res.resolver) resolverCasilla(id, true);
    }
  }

  let pasos = 0;
  while (s.fase !== 'terminado' && pasos < 30000) {
    pasos++;
    const id = s.turno;
    const j = s.jugadores[id];
    if (j.fuera) { Engine.finTurno(s); continue; }

    if (s.fase === 'subasta') {
      const bidder = s.subasta.turnoSubasta;
      const puja = Engine.iaPujarSubasta(s);
      if (puja) Engine.subastaPujar(s, bidder, puja);
      else Engine.subastaPasar(s, bidder);
      continue;
    }
    if (s.fase === 'compra') {
      if (Engine.iaDecidirCompra(s) === 'comprar' && j.dinero >= Engine.casilla({}, s.oferta.pos).price) {
        Engine.comprar(s, id);
      } else {
        Engine.rechazarCompra(s);
      }
      continue;
    }

    // turno normal
    const r = Engine.tirar(s);
    if (!r.ok) { Engine.finTurno(s); continue; }
    if (r.mover) resolverCasilla(id, false);
    if (s.fase === 'terminado') break;
    if (s.fase === 'turno' && !j.fuera) {
      Engine.iaGestionar(s);
      if (r.finTurno) Engine.finTurno(s);
    }

    // invariantes
    s.jugadores.forEach(pl => {
      if (!pl.fuera) assert.ok(pl.dinero >= 0, `dinero negativo: ${pl.nombre} => ${pl.dinero}`);
    });
    Object.keys(s.propiedades).forEach(posStr => {
      const pos = Number(posStr);
      const p = s.propiedades[pos];
      if (p.owner !== null) assert.ok(s.jugadores[p.owner], 'owner inválido en ' + pos);
      assert.ok(p.houses >= 0 && p.houses <= 4, 'houses inválidas en ' + pos);
      assert.ok(!(p.hotel && p.hipotecado), 'hotel e hipoteca a la vez en ' + pos);
    });
  }
  const vivos = s.jugadores.filter(p => !p.fuera).length;
  console.log(`    (simulación: ${pasos} pasos — fase: ${s.fase}, vivos: ${vivos}, ganador: ${s.ganador})`);
});

console.log(`\n${ok} tests pasados${process.exitCode ? ' (CON FALLOS)' : ''}`);