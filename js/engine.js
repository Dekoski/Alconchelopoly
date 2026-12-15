/* =====================================================================
   ALCONCHELOPOLY — Motor del juego (lógica pura, sin DOM)
   =====================================================================
   Reglas del Monopoli clásico adaptadas al pueblo:
   - 22 propiedades (calles/caminos), 4 peñas (estaciones),
     2 servicios (Bar del Pueblo y Tienda de Ana y Luis Miguel),
     cartas de Suerte y Caja de la Comunidad, impuestos, cárcel.
   - Monopolio => alquiler x2; casas y hotel; hipotecas; subastas;
     dobles => tirar otra vez; 3 dobles seguidos => cárcel; quiebra.
   ===================================================================== */

const Engine = (() => {

  /* ---------------------------- utilidades ---------------------------- */

  const rnd = (n) => Math.floor(Math.random() * n) + 1; // 1..n

  const casilla = (state, pos) => TABLERO[((pos % 40) + 40) % 40];

  // Posiciones con propiedad/peña/servicio inicializadas
  function initPropiedades(state) {
    TABLERO.forEach(c => {
      if (['propiedad', 'pena', 'servicio'].includes(c.type)) {
        state.propiedades[c.pos] = { owner: null, houses: 0, hotel: false, hipotecado: false };
      }
    });
  }

  // Grupos de casillas cobrables (mismo color); las peñas cuentan como grupo
  // para la renta 25/50/100/200, los servicios también (aunque su renta es otra).
  const GRUPOS = {};
  TABLERO.forEach(c => {
    if (['propiedad', 'pena', 'servicio'].includes(c.type) && c.group) {
      (GRUPOS[c.group] = GRUPOS[c.group] || []).push(c.pos);
    }
  });

  const grupoDe = (pos) => casilla({}, pos).group;
  const propiedadesDelGrupo = (pos) => GRUPOS[grupoDe(pos)] || [pos];
  const esPenya = (pos) => casilla({}, pos).type === 'pena';
  const esServicio = (pos) => casilla({}, pos).type === 'servicio';

  function ownerDe(state, pos) {
    const p = state.propiedades[pos];
    return p ? p.owner : null;
  }

  function ownsGroup(state, jugadorId, group) {
    return propiedadesDelGrupoPorGroup(group).every(pos => {
      const p = state.propiedades[pos];
      return p && p.owner === jugadorId;
    });
  }
  function propiedadesDelGrupoPorGroup(group) { return GRUPOS[group] || []; }

  function countGrupo(state, jugadorId, group) {
    return propiedadesDelGrupoPorGroup(group).filter(pos => state.propiedades[pos].owner === jugadorId).length;
  }

  /* ---------------------------- alquileres ---------------------------- */

  // Alquiler base y tabla de casas por precio (equilibrado tipo Monopoli)
  function rentas(pos) {
    const p = casilla({}, pos).price;
    let f;
    if (p <= 120)      f = [0.05, 0.25, 0.60, 1.20, 2.00, 3.00];
    else if (p <= 240) f = [0.08, 0.45, 1.00, 1.70, 2.60, 3.60];
    else               f = [0.11, 0.50, 1.20, 2.00, 2.70, 3.50];
    return f.map(x => Math.round(p * x));
  }

  function alquilerDe(state, pos, dados) {
    const p = state.propiedades[pos];
    if (!p || p.owner === null || p.hipotecado) return 0;
    const c = casilla({}, pos);

    if (esPenya(pos)) {
      const n = countGrupo(state, p.owner, 'pena');
      return [0, 25, 50, 100, 200][n] || 25;
    }
    if (esServicio(pos)) {
      const total = dados ? dados[0] + dados[1] : 7;
      const ownsBoth = state.propiedades[12].owner === p.owner && state.propiedades[28].owner === p.owner;
      return total * (ownsBoth ? 10 : 4);
    }
    // propiedad normal
    const r = rentas(pos);
    if (p.hotel) return r[5];
    if (p.houses > 0) return r[p.houses];
    if (ownsGroup(state, p.owner, c.group)) return r[0] * 2; // monopolio
    return r[0];
  }

  /* ---------------------------- creation ---------------------------- */

  function crearPartida(config) {
    const state = {
      jugadores: config.jugadores.map((j, i) => ({
        id: i,
        nombre: j.nombre || ('Jugador ' + (i + 1)),
        ficha: j.ficha,
        ia: !!j.ia,
        dinero: config.dineroInicial || MONEY_START,
        pos: 0,
        carcel: false,
        turnosCarcel: 0,
        cartaSal: false,
        fuera: false,
      })),
      turno: 0,
      doblesSeguidos: 0,
      dados: [1, 1],
      propiedades: {},
      reglas: { subastas: config.reglas ? config.reglas.subastas !== false : true },
      fase: 'turno',          // 'turno' | 'compra' | 'subasta' | 'terminado'
      ganador: null,
      log: [],
      subasta: null,
      cartaPendiente: null,
      mazoSuerte: [],
      mazoCaja: [],
      ultimaCarta: null,
    };
    initPropiedades(state);
    state.mazoSuerte = barajar(CARTAS_SUERTE.slice());
    state.mazoCaja = barajar(CARTAS_CAJA.slice());
    log(state, `¡Comienza la partida en Alconchel de Ariza! Cada jugador parte con ${state.jugadores[0].dinero}€.`);
    return state;
  }

  function barajar(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function log(state, texto) {
    state.log.push(texto);
    if (state.log.length > 200) state.log.shift();
  }

  const jugador = (state, id) => state.jugadores[id];
  const actual = (state) => state.jugadores[state.turno];

  /* ---------------------------- movimiento ---------------------------- */

  function mover(state, id, pasos) {
    const j = jugador(state, id);
    const old = j.pos;
    j.pos = (old + pasos) % 40;
    if (pasos > 0 && (j.pos < old || j.pos === 0)) {
      cobrar(state, id, SALARIO);
      log(state, `${nombre(state, id)} pasa por la Plaza del Pueblo y cobra ${SALARIO}€.`);
    }
    return j.pos;
  }

  function nombre(state, id) { return jugador(state, id).nombre; }

  function cobrar(state, id, monto) {
    jugador(state, id).dinero += monto;
  }

  /* ---------------------------- cárcel ---------------------------- */

  function irCarcel(state, id) {
    const j = jugador(state, id);
    j.pos = 10;
    j.carcel = true;
    j.turnosCarcel = 0;
    state.doblesSeguidos = 0;
    log(state, `🚔 ${nombre(state, id)} va directo a la Cárcel (el rincón de pensar del Bar).`);
  }

  function pagarSalidaCarcel(state, id) {
    const j = jugador(state, id);
    if (j.cartaSal) {
      j.cartaSal = false;
      j.carcel = false;
      j.turnosCarcel = 0;
      log(state, `${nombre(state, id)} usa la carta «Sale de la Cárcel gratis».`);
      return { ok: true, gratis: true };
    }
    if (j.dinero < 50) return { ok: false, motivo: 'dinero' };
    pagar(state, id, 50, null);
    j.carcel = false;
    j.turnosCarcel = 0;
    log(state, `${nombre(state, id)} paga la multa de 50€ y sale de la Cárcel.`);
    return { ok: true };
  }

  /* ---------------------------- pagos y quiebra ---------------------------- */

  function puedePagar(state, id, monto) {
    const j = jugador(state, id);
    if (j.dinero >= monto) return true;
    return liquidacionPosible(state, id, monto) !== null;
  }

  // Devuelve una lista de ventas/hipotecas necesaria para poder pagar, o null.
  // SIMULACIÓN PURA: no modifica el estado (se copia a un objeto auxiliar).
  function liquidacionPosible(state, id, monto) {
    const j = jugador(state, id);
    let falta = monto - j.dinero;
    if (falta <= 0) return [];
    const plan = [];
    const misProps = Object.keys(state.propiedades)
      .map(Number)
      .filter(pos => state.propiedades[pos].owner === id)
      .sort((a, b) => (state.propiedades[a].hotel ? 0 : state.propiedades[a].houses) - (state.propiedades[b].hotel ? 0 : state.propiedades[b].houses) || casilla({}, a).price - casilla({}, b).price);

    const sim = {};
    misProps.forEach(pos => {
      const p = state.propiedades[pos];
      sim[pos] = { houses: p.houses, hotel: p.hotel, hipotecado: p.hipotecado };
    });

    // 1) vender casas y hoteles (de nivel más bajo a más alto)
    for (const pos of misProps) {
      const s = sim[pos];
      while (falta > 0 && (s.hotel || s.houses > 0) && !s.hipotecado) {
        plan.push({ tipo: 'vender_casa', pos });
        if (s.hotel) { s.hotel = false; s.houses = 4; } else { s.houses--; }
        falta -= Math.floor(casilla({}, pos).house / 2);
      }
    }
    // 2) hipotecar
    for (const pos of misProps) {
      const s = sim[pos];
      if (falta <= 0) break;
      if (!s.hipotecado && s.houses === 0 && !s.hotel) {
        plan.push({ tipo: 'hipotecar', pos });
        s.hipotecado = true;
        falta -= Math.floor(casilla({}, pos).price / 2);
      }
    }
    if (falta > 0) return null; // no se puede
    return plan;
  }

  function aplicarPlan(state, id, plan) {
    for (const paso of plan) {
      if (paso.tipo === 'vender_casa') venderCasaForzada(state, id, paso.pos, true);
      if (paso.tipo === 'hipotecar') hipotecar(state, id, paso.pos, true);
    }
  }

  function pagar(state, id, monto, acreedorId) {
    const j = jugador(state, id);
    if (j.dinero < monto) {
      // el llamador (UI/IA) debe liquidez antes; si no, quiebra
      if (!puedePagar(state, id, monto)) {
        banquenta(state, id, acreedorId);
        return { ok: false, quiebra: true };
      }
      const plan = liquidacionPosible(state, id, monto);
      aplicarPlan(state, id, plan);
      log(state, `${nombre(state, id)} vende casas e hipoteca para poder pagar.`);
    }
    j.dinero -= monto;
    if (acreedorId !== null && acreedorId !== undefined) {
      jugador(state, acreedorId).dinero += monto;
    }
    return { ok: true };
  }

  function banquenta(state, id, acreedorId) {
    const j = jugador(state, id);
    log(state, `💸 ${nombre(state, id)} entra en QUIEBRA. El pueblo lo recordará.`);
    Object.keys(state.propiedades).forEach(posStr => {
      const pos = Number(posStr);
      const p = state.propiedades[pos];
      if (p.owner !== id) return;
      if (acreedorId !== null && acreedorId !== undefined) {
        p.owner = acreedorId; // las hipotecas siguen; las casas y hoteles se quedan con la propiedad
        log(state, `${nombre(state, acreedorId)} hereda ${casilla({}, pos).nombre}.`);
      } else {
        p.owner = null; p.houses = 0; p.hotel = false; p.hipotecado = false;
      }
    });
    j.dinero = 0;
    j.fuera = true;
    j.carcel = false;
    comprobarFin(state);
  }

  function comprobarFin(state) {
    const vivos = state.jugadores.filter(j => !j.fuera);
    if (vivos.length === 1) {
      state.fase = 'terminado';
      state.ganador = vivos[0].id;
      log(state, `🏆 ¡${vivos[0].nombre} gana la partida! Se lleva la Era de los Saez y la tienda de Ana y Luis Miguel.`);
    }
  }

  /* ---------------------------- propiedades ---------------------------- */

  function comprar(state, id) {
    const pos = state.oferta.pos;
    const c = casilla({}, pos);
    const j = jugador(state, id);
    if (j.dinero < c.price) return { ok: false, motivo: 'dinero' };
    pagar(state, id, c.price, null);
    state.propiedades[pos].owner = id;
    state.fase = 'turno';
    state.oferta = null;
    log(state, `🔑 ${nombre(state, id)} compra ${c.nombre} por ${c.price}€.`);
    return { ok: true };
  }

  function offerCompra(state, pos) {
    const c = casilla({}, pos);
    state.oferta = { pos };
    state.fase = 'compra';
    log(state, `${nombre(state, state.turno)} puede comprar ${c.nombre} por ${c.price}€ (o subastarla).`);
    return state.oferta;
  }

  function rechazarCompra(state) {
    const pos = state.oferta.pos;
    state.oferta = null;
    if (state.reglas.subastas) {
      iniciarSubasta(state, pos);
    } else {
      state.fase = 'turno';
      log(state, `${casilla({}, pos).nombre} se queda en el banco (sin subasta).`);
    }
    return state.subasta;
  }

  /* ---------------------------- subasta ---------------------------- */

  function iniciarSubasta(state, pos) {
    state.fase = 'subasta';
    state.subasta = {
      pos,
     pujaActual: 0,
      mejorPostor: null,
      pasados: [],
      turnoSubasta: siguienteVivo(state, state.turno),
    };
    log(state, `🔨 Se subasta ${casilla({}, pos).nombre}. ¡Se acepta cualquier puja!`);
  }

  function siguienteVivo(state, desde) {
    const n = state.jugadores.length;
    for (let i = 0; i < n; i++) {
      const idx = (desde + i) % n;
      if (!state.jugadores[idx].fuera) return idx;
    }
    return desde;
  }

  function subastaPujar(state, id, monto) {
    const s = state.subasta;
    if (!s || state.fase !== 'subasta') return { ok: false };
    if (s.turnoSubasta !== id) return { ok: false, motivo: 'no_es_tu_turno' };
    const j = jugador(state, id);
    if (monto <= s.pujaActual) return { ok: false, motivo: 'puja_baja' };
    if (monto > j.dinero) return { ok: false, motivo: 'dinero' };
    s.pujaActual = monto;
    s.mejorPostor = id;
    log(state, `${nombre(state, id)} puja ${monto}€ por ${casilla({}, s.pos).nombre}.`);
    pasarTurnoSubasta(state);
    return { ok: true };
  }

  function subastaPasar(state, id) {
    const s = state.subasta;
    if (!s || state.fase !== 'subasta') return { ok: false };
    if (s.turnoSubasta !== id) return { ok: false, motivo: 'no_es_tu_turno' };
    if (!s.pasados.includes(id)) s.pasados.push(id);
    log(state, `${nombre(state, id)} se pasa de la subasta.`);
    pasarTurnoSubasta(state);
    return { ok: true };
  }

  function pasarTurnoSubasta(state) {
    const s = state.subasta;
    const vivos = state.jugadores.filter(j => !j.fuera && !s.pasados.includes(j.id));
    if (vivos.length <= 1) {
      // terminó: el mejor postor (si lo hay) se lo lleva
      if (s.mejorPostor !== null) {
        const j = jugador(state, s.mejorPostor);
        pagar(state, s.mejorPostor, s.pujaActual, null);
        state.propiedades[s.pos].owner = s.mejorPostor;
        log(state, `🔨 ${nombre(state, s.mejorPostor)} gana la subasta de ${casilla({}, s.pos).nombre} por ${s.pujaActual}€.`);
      } else {
        log(state, `🔨 Nadie pujó por ${casilla({}, s.pos).nombre}. Se queda en el banco.`);
      }
      state.subasta = null;
      state.fase = 'turno';
      return { fin: true };
    }
    s.turnoSubasta = siguienteVivo(state, (s.turnoSubasta + 1) % state.jugadores.length);
    // saltar a los que se pasaron
    while (s.pasados.includes(s.turnoSubasta)) {
      s.turnoSubasta = siguienteVivo(state, (s.turnoSubasta + 1) % state.jugadores.length);
    }
    return { fin: false };
  }

  /* ---------------------------- construir / vender ---------------------------- */

  function puedeConstruir(state, id, pos) {
    const c = casilla({}, pos);
    if (c.type !== 'propiedad') return { ok: false, motivo: 'no_es_propiedad' };
    const p = state.propiedades[pos];
    if (p.owner !== id) return { ok: false, motivo: 'no_tuya' };
    if (p.hipotecado) return { ok: false, motivo: 'hipotecada' };
    if (!ownsGroup(state, id, c.group)) return { ok: false, motivo: 'sin_monopolio' };
    // ninguna del grupo hipotecada
    if (propiedadesDelGrupo(pos).some(x => state.propiedades[x].hipotecado)) {
      return { ok: false, motivo: 'grupo_hipotecado' };
    }
    if (p.hotel) return { ok: false, motivo: 'ya_tiene_hotel' };
    const grupo = propiedadesDelGrupo(pos);
    const minH = Math.min(...grupo.map(x => state.propiedades[x].houses + (state.propiedades[x].hotel ? 5 : 0)));
    const miNivel = p.houses + (p.hotel ? 5 : 0);
    if (miNivel >= 5) return { ok: false, motivo: 'max' };
    if (miNivel > minH) return { ok: false, motivo: 'edifica_igual' }; // construir pareja
    const coste = c.house;
    if (jugador(state, id).dinero < coste) return { ok: false, motivo: 'dinero' };
    return { ok: true, coste };
  }

  function construir(state, id, pos) {
    const chk = puedeConstruir(state, id, pos);
    if (!chk.ok) return chk;
    const c = casilla({}, pos);
    const p = state.propiedades[pos];
    pagar(state, id, chk.coste, null);
    if (p.houses === 4) {
      p.hotel = true; // el hotel ocupa el sitio de las 4 casas
      log(state, `🏨 ${nombre(state, id)} levanta un HOTEL en ${c.nombre}.`);
    } else {
      p.houses++;
      log(state, `🏠 ${nombre(state, id)} construye una casa en ${c.nombre} (nivel ${p.houses}).`);
    }
    return { ok: true };
  }

  function puedeVenderCasa(state, id, pos) {
    const p = state.propiedades[pos];
    if (!p || p.owner !== id) return { ok: false, motivo: 'no_tuya' };
    if (!p.hotel && p.houses === 0) return { ok: false, motivo: 'nada_que_vender' };
    const grupo = propiedadesDelGrupo(pos);
    const maxNivel = Math.max(...grupo.map(x => state.propiedades[x].houses + (state.propiedades[x].hotel ? 5 : 0)));
    const miNivel = p.houses + (p.hotel ? 5 : 0);
    if (miNivel < maxNivel) return { ok: false, motivo: 'vende_igual' }; // vender parejo
    return { ok: true, refund: Math.floor(casilla({}, pos).house / 2) };
  }

  function venderCasa(state, id, pos, silencio) {
    const chk = puedeVenderCasa(state, id, pos);
    if (!chk.ok) return chk;
    return venderCasaForzada(state, id, pos, silencio);
  }

  // Versión sin la regla de "vender parejo": se usa al liquidar para pagar deudas.
  function venderCasaForzada(state, id, pos, silencio) {
    const p = state.propiedades[pos];
    const c = casilla({}, pos);
    if (!p || p.owner !== id) return { ok: false, motivo: 'no_tuya' };
    if (!p.hotel && p.houses === 0) return { ok: false, motivo: 'nada_que_vender' };
    const refund = Math.floor(c.house / 2);
    const eraHotel = p.hotel;
    if (p.hotel) { p.hotel = false; p.houses = 4; }
    else { p.houses--; }
    cobrar(state, id, refund);
    if (!silencio) log(state, `${nombre(state, id)} vende ${eraHotel ? 'un hotel' : 'una casa'} de ${c.nombre} por ${refund}€.`);
    return { ok: true, refund };
  }

  /* ---------------------------- hipotecas ---------------------------- */

  function hipotecar(state, id, pos, silencio) {
    const p = state.propiedades[pos];
    const c = casilla({}, pos);
    if (!p || p.owner !== id) return { ok: false, motivo: 'no_tuya' };
    if (p.hipotecado) return { ok: false, motivo: 'ya_hipotecada' };
    if (p.houses > 0 || p.hotel) return { ok: false, motivo: 'con_casas' };
    const valor = Math.floor(c.price / 2);
    p.hipotecado = true;
    cobrar(state, id, valor);
    if (!silencio) log(state, `📜 ${nombre(state, id)} hipoteca ${c.nombre} y cobra ${valor}€.`);
    return { ok: true, valor };
  }

  function levantarHipoteca(state, id, pos) {
    const p = state.propiedades[pos];
    const c = casilla({}, pos);
    if (!p || p.owner !== id || !p.hipotecado) return { ok: false, motivo: 'no_hipotecada' };
    const coste = Math.floor(c.price / 2) + Math.floor(Math.floor(c.price / 2) * 0.1); // valor + 10% interés
    const r = pagar(state, id, coste, null);
    if (!r.ok) return r;
    p.hipotecado = false;
    log(state, `${nombre(state, id)} levanta la hipoteca de ${c.nombre} pagando ${coste}€ (con el 10% de interés).`);
    return { ok: true, coste };
  }

  /* ---------------------------- cartas ---------------------------- */

  function robarCarta(state, mazo) {
    if (mazo.length === 0) {
      const base = mazo === state.mazoSuerte ? CARTAS_SUERTE : CARTAS_CAJA;
      return base[Math.floor(Math.random() * base.length)];
    }
    return mazo.pop();
  }

  function cartaEfecto(state, id, carta) {
    const j = jugador(state, id);
    state.ultimaCarta = carta;
    log(state, `🃏 Carta (${carta.type}): ${carta.texto}`);
    switch (carta.type) {
      case 'cobro':
        cobrar(state, id, carta.amount);
        break;
      case 'pago':
        pagar(state, id, carta.amount, null);
        break;
      case 'ir_carcel':
        irCarcel(state, id);
        break;
      case 'sal_carcel':
        if (j.carcel) { j.carcel = false; j.turnosCarcel = 0; log(state, `${nombre(state, id)} sale de la Cárcel con la carta.`); }
        else { j.cartaSal = true; log(state, `${nombre(state, id)} guarda la carta "Sale de la cárcel gratis" para cuando la necesite.`); }
        break;
      case 'recorrer':
        state.jugadores.forEach(o => {
          if (o.id !== id && !o.fuera) {
            pagar(state, o.id, carta.amount, id);
          }
        });
        break;
      case 'reparacion': {
        const pc = carta.pCasa || 25;   // tarifa estándar; la carta del levante trae la suya
        const ph = carta.pHotel || 100;
        let total = 0;
        Object.keys(state.propiedades).forEach(posStr => {
          const pos = Number(posStr);
          const p = state.propiedades[pos];
          if (p.owner !== id) return;
          total += p.hotel ? ph : p.houses * pc; // el hotel sustituye a las casas
        });
        if (total > 0) pagar(state, id, total, null);
        break;
      }
      case 'avanzar_a': {
        const destino = carta.pos;
        const actual = j.pos;
        if (destino === 0) {
          j.pos = 0;
          cobrar(state, id, SALARIO);
          log(state, `${nombre(state, id)} va a la Plaza del Pueblo y cobra ${SALARIO}€.`);
        } else {
          const pasos = (destino - actual + 40) % 40 || 40;
          mover(state, id, pasos);
        }
        return { resolver: true }; // hay que resolver la casilla de destino
      }
    }
    return { resolver: false };
  }

  /* ---------------------------- turno ---------------------------- */

  function tirar(state) {
    const j = actual(state);
    if (state.fase !== 'turno') return { ok: false, motivo: 'fase' };

    const d1 = rnd(6), d2 = rnd(6);
    state.dados = [d1, d2];
    const dobles = d1 === d2;
    const total = d1 + d2;
    log(state, `🎲 ${nombre(state, j.id)} tira ${d1} y ${d2} (${total}).`);

    if (j.carcel) {
      j.turnosCarcel++;
      if (dobles) {
        log(state, `🎲 ${nombre(state, j.id)} tira dobles y sale de la Cárcel.`);
        j.carcel = false;
        j.turnosCarcel = 0;
        mover(state, j.id, total);
        return { ok: true, dobles: false, mover: true, finTurno: true };
      }
      if (j.turnosCarcel >= 3) {
        log(state, `${nombre(state, j.id)} agota los 3 intentos y paga 50€ para salir.`);
        const r = pagar(state, j.id, 50, null);
        if (r.ok) {
          j.carcel = false;
          j.turnosCarcel = 0;
          mover(state, j.id, total);
          return { ok: true, dobles: false, mover: true, finTurno: true };
        }
        return { ok: true, dobles: false, mover: false, finTurno: true };
      }
      log(state, `${nombre(state, j.id)} sigue en el rincón de pensar (intento ${j.turnosCarcel}/3).`);
      return { ok: true, dobles: false, mover: false, finTurno: true };
    }

    if (dobles) {
      state.doblesSeguidos++;
      if (state.doblesSeguidos >= 3) {
        log(state, `🚨 ¡Tres dobles seguidos! ${nombre(state, j.id)} se va a la Cárcel.`);
        irCarcel(state, j.id);
        return { ok: true, dobles: true, tresDobles: true, mover: false, finTurno: true };
      }
    } else {
      state.doblesSeguidos = 0;
    }

    mover(state, j.id, total);
    return { ok: true, dobles, mover: true, finTurno: !dobles };
  }

  function finTurno(state) {
    if (state.fase === 'terminado') return;
    state.oferta = null;
    state.subasta = null;
    state.cartaPendiente = null;
    state.fase = 'turno';
    let sig = state.turno;
    for (let i = 0; i < state.jugadores.length; i++) {
      sig = (sig + 1) % state.jugadores.length;
      if (!state.jugadores[sig].fuera) break;
    }
    state.turno = sig;
    state.doblesSeguidos = 0;
  }

  /* ---------------------------- IA sencilla ---------------------------- */

  function iaDecidirCompra(state) {
    const j = actual(state);
    const pos = state.oferta ? state.oferta.pos : null;
    if (pos === null) return 'rechazar';
    const c = casilla({}, pos);
    const reserva = 120;
    if (j.dinero - c.price >= reserva) return 'comprar';
    return 'rechazar';
  }

  function iaPujarSubasta(state) {
    const s = state.subasta;
    if (!s) return null;
    const j = jugador(state, s.turnoSubasta);
    if (!j.ia) return null;
    const valor = casilla({}, s.pos).price;
    const tope = Math.min(Math.floor(valor * 0.7), j.dinero - 60);
    const siguiente = s.pujaActual === 0 ? 10 : s.pujaActual + 10;
    if (siguiente <= tope) return siguiente;
    return null; // se pasa
  }

  function iaGestionar(state) {
    // la IA construye si tiene monopolio y holgura, y levanta hipotecas si puede
    const j = actual(state);
    if (!j.ia) return;
    // levantar hipotecas prioritarias si tiene mucho dinero
    if (j.dinero > 600) {
      Object.keys(state.propiedades).map(Number).forEach(pos => {
        const p = state.propiedades[pos];
        if (p.owner === j.id && p.hipotecado && j.dinero > 600) levantarHipoteca(state, j.id, pos);
      });
    }
    // construir
    let construyo = true;
    while (construyo && j.dinero > 400) {
      construyo = false;
      Object.keys(state.propiedades).map(Number).forEach(pos => {
        const p = state.propiedades[pos];
        if (p.owner === j.id && puedeConstruir(state, j.id, pos).ok && j.dinero > 400) {
          construir(state, j.id, pos);
          construyo = true;
        }
      });
    }
  }

  /* ---------------------------- API pública ---------------------------- */

  return {
    crearPartida, tirar, mover, finTurno, irCarcel, pagarSalidaCarcel,
    comprar, rechazarCompra, offerCompra,
    subastaPujar, subastaPasar,
    construir, venderCasa, venderCasaForzada, hipotecar, levantarHipoteca,
    pagar, cobrar, banquenta,
    alquilerDe, puedeConstruir, puedeVenderCasa, puedePagar,
    cartaEfecto, robarCarta,
    iaDecidirCompra, iaPujarSubasta, iaGestionar,
    nombre, actual, casilla, log,
    _internos: { GRUPOS, rentas, liquidacionPosible },
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = Engine; }