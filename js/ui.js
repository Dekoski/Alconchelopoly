/* =====================================================================
   ALCONCHELOPOLY — Interfaz (DOM)
   =====================================================================
   Capa de presentación y orquestación de turnos. Toda la lógica del
   juego vive en engine.js; aquí solo se pinta el tablero, se recogen
   las decisiones del jugador humano y se automatan los turnos de la IA.
   ===================================================================== */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const COLORES_JUGADOR = ['#d62828', '#4361ee', '#2a9d8f', '#e76f51', '#9b5de5', '#588157'];
  const SAVE_KEY = 'alconchelopoly_partida_v1';

  const MOTIVOS = {
    dinero: 'No tienes dinero suficiente.',
    no_tuya: 'Esa propiedad no es tuya.',
    sin_monopolio: 'Hace falta tenerlas todas del mismo color.',
    grupo_hipotecado: 'No se puede construir: hay un grupo hipotecado.',
    hipotecada: 'La propiedad está hipotecada.',
    edifica_igual: 'Hay que construir parejo (mismas casas en todo el grupo).',
    ya_tiene_hotel: 'Ya tiene hotel.',
    max: 'Ya está al máximo.',
    vende_igual: 'Hay que vender parejo.',
    con_casas: 'Para hipotecar hay que vender antes las casas.',
    ya_hipotecada: 'Ya está hipotecada.',
    no_hipotecada: 'No está hipotecada.',
    nada_que_vender: 'No hay nada que vender.',
    no_es_tu_turno: 'No es tu turno.',
    puja_baja: 'La puja debe ser mayor que la actual.',
    no_es_propiedad: 'Aquí no se puede construir.',
  };

  let S = null;                       // estado del motor
  let bloqueado = false;              // la IA o una animación están actuando
  let esperandoTirada = false;        // el humano debe pulsar «Tirar dados»
  let resolveCompra = null;           // promesa de la decisión comprar/subastar
  let resolveSubasta = null;          // promesa de la decisión de puja
  let resolveCarta = null;            // promesa de «continuar» tras leer carta

  /* ---------------- geometría del tablero (11x11, sentido antihorario) ---------------- */

  function gridDe(pos) {
    if (pos === 0)  return { r: 11, c: 11, lado: 'esq' };
    if (pos < 10)   return { r: 11, c: 11 - pos, lado: 'abajo' };
    if (pos === 10) return { r: 11, c: 1, lado: 'esq' };
    if (pos < 20)   return { r: 21 - pos, c: 1, lado: 'izq' };
    if (pos === 20) return { r: 1, c: 1, lado: 'esq' };
    if (pos < 30)   return { r: 1, c: pos - 19, lado: 'arriba' };
    if (pos === 30) return { r: 1, c: 11, lado: 'esq' };
    return { r: pos - 29, c: 11, lado: 'der' };
  }

  function iconoCasilla(c) {
    switch (c.type) {
      case 'salida': return '🏁';
      case 'caja': return '📦';
      case 'suerte': return '🍀';
      case 'carcel': return '🚔';
      case 'visita': return '🌾';
      case 'ir_a_carcel': return '👮';
      case 'impuesto': return '💶';
      case 'pena': return '🍻';
      case 'servicio': return c.pos === 12 ? '🍺' : '🏪';
      default: return '';
    }
  }

  /* ---------------- construcción del tablero ---------------- */

  function construirTablero() {
    const board = $('#board');
    board.innerHTML = '';

    const centro = document.createElement('div');
    centro.id = 'centro';
    centro.innerHTML = `
      <div id="centro-logo">🌾</div>
      <div id="centro-titulo">ALCONCHELOPOLY</div>
      <div id="centro-sub">Alconchel de Ariza · Zaragoza</div>
      <div id="centro-mazo-s" title="Suerte">🍀</div>
      <div id="centro-mazo-c" title="Caja de la Comunidad">📦</div>
      <div id="centro-mensaje"></div>`;
    board.appendChild(centro);

    TABLERO.forEach((c) => {
      const g = gridDe(c.pos);
      const d = document.createElement('div');
      d.className = 'casilla lado-' + g.lado;
      d.dataset.pos = String(c.pos);
      d.style.gridRow = String(g.r);
      d.style.gridColumn = String(g.c);
      const color = c.group ? COLORES[c.group].color : null;
      const franja = color ? `<div class="franja" style="background:${color}"></div>` : '';
      const icono = iconoCasilla(c);
      const precio = (c.price != null) ? `<div class="precio">${c.price}€</div>` : '';
      d.innerHTML = franja +
        `<div class="casilla-inner">
           ${icono ? `<div class="icono">${icono}</div>` : ''}
           <div class="nombre">${c.nombre}</div>
           ${precio}
           <div class="marcas"></div>
         </div>`;
      d.addEventListener('click', () => verCasilla(c.pos));
      board.appendChild(d);
    });
  }

  function actualizarTablero() {
    if (!S) return;
    document.querySelectorAll('.casilla').forEach((d) => {
      const pos = Number(d.dataset.pos);
      const p = S.propiedades[pos];
      const marcas = d.querySelector('.marcas');
      let html = '';
      if (p) {
        if (p.owner !== null) {
          const j = S.jugadores[p.owner];
          html += `<span class="dueno" style="background:${COLORES_JUGADOR[p.owner % COLORES_JUGADOR.length]}" title="${j.nombre}">${j.nombre.charAt(0).toUpperCase()}</span>`;
        }
        if (p.hipotecado) html += `<span class="hipo" title="Hipotecada">📜</span>`;
        if (p.hotel) html += `<span class="casa-icono" title="Hotel">🏨</span>`;
        else if (p.houses > 0) html += `<span class="casa-icono" title="${p.houses} casas">${'🏠'.repeat(p.houses)}</span>`;
      }
      // fichas de los jugadores en la casilla
      const aqui = S.jugadores.filter((j) => !j.fuera && j.pos === pos);
      if (aqui.length) {
        html += `<span class="fichas">${aqui.map((j) => {
          const f = FICHAS.find((x) => x.id === j.ficha);
          return `<span class="ficha" title="${j.nombre}">${f ? f.icono : '🎲'}</span>`;
        }).join('')}</span>`;
      }
      marcas.innerHTML = html;
      d.classList.toggle('activa', S.jugadores[S.turno] && S.jugadores[S.turno].pos === pos && S.fase !== 'terminado');
    });
  }

  /* ---------------- paneles laterales ---------------- */

  function actualizarJugadores() {
    const zona = $('#jugadores');
    if (!S) { zona.innerHTML = ''; return; }
    zona.innerHTML = S.jugadores.map((j, i) => {
      const f = FICHAS.find((x) => x.id === j.ficha);
      const color = COLORES_JUGADOR[i % COLORES_JUGADOR.length];
      const esTurno = i === S.turno && S.fase !== 'terminado';
      const props = Object.values(S.propiedades).filter((p) => p.owner === i).length;
      const estado = [
        j.fuera ? '💀 fuera' : '',
        !j.fuera && j.carcel ? `🚔 en la Cárcel (intento ${j.turnosCarcel + 1}/3)` : '',
        !j.fuera && j.cartaSal ? '🃏 sale gratis' : '',
        j.ia && !j.fuera ? '🤖 IA' : '',
      ].filter(Boolean).join(' · ');
      return `<div class="jugador ${esTurno ? 'turno' : ''} ${j.fuera ? 'fuera' : ''}" style="--c:${color}">
        <span class="j-ficha">${f ? f.icono : '🎲'}</span>
        <span class="j-nombre">${j.nombre}</span>
        <span class="j-dinero">${j.dinero}€</span>
        <span class="j-props" title="Propiedades">${props}🏠</span>
        ${estado ? `<span class="j-estado">${estado}</span>` : ''}
      </div>`;
    }).join('');
  }

  function puedeGestionar() {
    return S && S.fase === 'turno' && !bloqueado &&
      S.jugadores[S.turno] && !S.jugadores[S.turno].ia && !S.jugadores[S.turno].fuera;
  }

  function actualizarGestion() {
    const zona = $('#gestion');
    if (!S || !puedeGestionar()) { zona.innerHTML = ''; return; }
    const id = S.turno;
    const mias = Object.keys(S.propiedades).map(Number)
      .filter((pos) => S.propiedades[pos].owner === id)
      .sort((a, b) => a - b);
    if (!mias.length) { zona.innerHTML = '<div class="gestion-vacia">No tienes propiedades todavía. ¡A por ellas!</div>'; return; }
    const filas = mias.map((pos) => {
      const c = TABLERO[pos];
      const p = S.propiedades[pos];
      const color = c.group ? COLORES[c.group].color : '#999';
      const cb = Engine.puedeConstruir(S, id, pos);
      const vb = Engine.puedeVenderCasa(S, id, pos);
      const nivel = p.hotel ? '🏨' : (p.houses ? '🏠'.repeat(p.houses) : '—');
      return `<div class="gestion-fila">
        <span class="g-color" style="background:${color}"></span>
        <span class="g-nombre" title="${c.nombre}">${c.nombre}</span>
        <span class="g-nivel">${nivel}${p.hipotecado ? ' 📜' : ''}</span>
        <span class="g-btns">
          <button class="btn mini" data-acc="construir" data-pos="${pos}" ${cb.ok ? '' : 'disabled'} title="${cb.ok ? 'Construar por ' + cb.coste + '€' : (MOTIVOS[cb.motivo] || '')}">🏠+</button>
          <button class="btn mini" data-acc="vender" data-pos="${pos}" ${vb.ok ? '' : 'disabled'} title="${vb.ok ? 'Vender por ' + vb.refund + '€' : (MOTIVOS[vb.motivo] || '')}">🏠−</button>
          ${p.hipotecado
            ? `<button class="btn mini" data-acc="levantar" data-pos="${pos}" title="Levantar hipoteca">🔓</button>`
            : `<button class="btn mini" data-acc="hipotecar" data-pos="${pos}" ${p.houses === 0 && !p.hotel ? '' : 'disabled'} title="Hipotecar">📜</button>`}
        </span>
      </div>`;
    }).join('');
    zona.innerHTML = `<div class="gestion-titulo">🚜 Gestionar — turno de ${S.jugadores[id].nombre}</div>${filas}`;
    zona.querySelectorAll('button[data-acc]').forEach((b) => {
      b.addEventListener('click', () => accionGestion(b.dataset.acc, Number(b.dataset.pos)));
    });
  }

  function accionGestion(acc, pos) {
    if (!puedeGestionar()) return;
    const id = S.turno;
    let r;
    if (acc === 'construir') r = Engine.construir(S, id, pos);
    if (acc === 'vender') r = Engine.venderCasa(S, id, pos);
    if (acc === 'hipotecar') r = Engine.hipotecar(S, id, pos);
    if (acc === 'levantar') r = Engine.levantarHipoteca(S, id, pos);
    if (r && !r.ok && r.motivo) toast(MOTIVOS[r.motivo] || 'No se puede hacer.');
    render();
    guardar();
  }

  function actualizarLog() {
    const zona = $('#log');
    if (!S) { zona.innerHTML = ''; return; }
    zona.innerHTML = S.log.slice(-60).map((l) => `<div class="log-line">${l}</div>`).join('');
    zona.scrollTop = zona.scrollHeight;
  }

  function actualizarTurnoInfo() {
    const info = $('#turno-info');
    const msg = $('#centro-mensaje');
    if (!S) { info.textContent = ''; if (msg) msg.textContent = ''; return; }
    if (S.fase === 'terminado') {
      const g = S.jugadores[S.ganador];
      info.textContent = `🏆 ${g.nombre} gana la partida`;
      if (msg) msg.textContent = '🏆';
      return;
    }
    const j = Engine.actual(S);
    let txt = `Turno de ${j.nombre}`;
    if (j.ia) txt += ' (IA pensando…)';
    if (j.carcel) txt += ' — en la Cárcel';
    info.textContent = txt;
    if (msg) msg.textContent = j.ficha ? (FICHAS.find((f) => f.id === j.ficha) || {}).icono || '' : '';
  }

  function render() {
    if (!S) return;
    actualizarTablero();
    actualizarJugadores();
    actualizarGestion();
    actualizarLog();
    actualizarTurnoInfo();
    $('#btn-tirar').disabled = !esperandoTirada || bloqueado;
  }

  /* ---------------- modales y avisos ---------------- */

  function modal(html, opts) {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-tarjeta">${html}</div>`;
    root.classList.remove('oculto');
    if (opts && opts.cerrable !== false) {
      root.onclick = (e) => { if (e.target === root) cerrarModal(); };
    } else {
      root.onclick = null;
    }
    return root;
  }
  function cerrarModal() {
    const root = $('#modal-root');
    root.classList.add('oculto');
    root.innerHTML = '';
    root.onclick = null;
  }
  function modalAbierto() { return !$('#modal-root').classList.contains('oculto'); }

  let toastTimer = null;
  function toast(texto) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = texto;
    t.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('visible'), 2800);
  }

  /* ---------------- ficha de propiedad ---------------- */

  function detallePropiedad(pos) {
    const c = TABLERO[pos];
    const p = S.propiedades[pos];
    const color = c.group ? COLORES[c.group].color : null;
    let rentasHTML = '';
    if (c.type === 'propiedad') {
      const r = Engine._internos.rentas(pos);
      rentasHTML = `<table class="rentas">
        <tr><td>Alquiler base</td><td>${r[0]}€ ${color ? `<em>(×2 = ${r[0] * 2}€ con todo el grupo)</em>` : ''}</td></tr>
        <tr><td>1 casa</td><td>${r[1]}€</td></tr>
        <tr><td>2 casas</td><td>${r[2]}€</td></tr>
        <tr><td>3 casas</td><td>${r[3]}€</td></tr>
        <tr><td>4 casas</td><td>${r[4]}€</td></tr>
        <tr><td>Hotel 🏨</td><td>${r[5]}€</td></tr>
        <tr><td>Cada casa</td><td>${c.house}€</td></tr>
      </table>`;
    } else if (c.type === 'pena') {
      rentasHTML = `<div class="renta-nota">🍻 La renta de la peña depende de cuántas peñas tenga el dueño:
        <b>1 → 25€ · 2 → 50€ · 3 → 100€ · 4 → 200€</b></div>`;
    } else if (c.type === 'servicio') {
      rentasHTML = `<div class="renta-nota">${pos === 12 ? '🍺 El Bar' : '🏪 La Tienda'} cobra según lo que caiga en los dados:
        <b>4× la tirada</b> si el dueño tiene un servicio, <b>10×</b> si tiene los dos.</div>`;
    }
    const ownerHTML = p.owner === null ? 'Sin dueño — en el banco del pueblo.'
      : `De <b>${S.jugadores[p.owner].nombre}</b>${p.hipotecado ? ' · 📜 HIPOTECADA (no cobra alquiler)' : ''}`;
    const casasHTML = p && (p.hotel || p.houses > 0)
      ? ` · ${p.hotel ? '🏨 Hotel' : '🏠'.repeat(p.houses) + ' ' + p.houses + ' casas'}` : '';

    modal(`
      <div class="det-color" style="background:${color || '#8d6e47'}"></div>
      <h2>${iconoCasilla(c) ? iconoCasilla(c) + ' ' : ''}${c.nombre}</h2>
      <p class="det-desc">${c.desc || ''}</p>
      ${c.price != null ? `<p><b>Precio:</b> ${c.price}€ · <b>Hipoteca:</b> ${Math.floor(c.price / 2)}€</p>` : ''}
      ${c.amount != null ? `<p><b>Coste:</b> ${c.amount}€</p>` : ''}
      <p>${ownerHTML}${casasHTML}</p>
      ${rentasHTML}
      <div class="modal-btns"><button class="btn" onclick="document.querySelector('#modal-root').classList.add('oculto')">Cerrar</button></div>
    `);
  }

  function verCasilla(pos) {
    const c = TABLERO[pos];
    if (['propiedad', 'pena', 'servicio'].includes(c.type) && S) detallePropiedad(pos);
    else modal(`<h2>${iconoCasilla(c)} ${c.nombre}</h2><p class="det-desc">${c.desc || ''}</p>
      <div class="modal-btns"><button class="btn" onclick="document.querySelector('#modal-root').classList.add('oculto')">Cerrar</button></div>`);
  }

  /* ---------------- cartas ---------------- */

  function mostrarCarta(carta, tipoMazo) {
    return new Promise((resolve) => {
      resolveCarta = resolve;
      const titulo = tipoMazo === 'suerte' ? '🍀 SUERTE' : '📦 CAJA DE LA COMUNIDAD';
      modal(`
        <div class="carta-titulo">${titulo}</div>
        <div class="carta-texto">${carta.texto}</div>
        <div class="modal-btns"><button class="btn big" id="m-carta-ok">Seguir</button></div>
      `, { cerrable: false });
      $('#m-carta-ok').addEventListener('click', () => {
        cerrarModal();
        const r = resolveCarta; resolveCarta = null;
        if (r) r();
      });
    });
  }

  /* ---------------- compra ---------------- */

  function esperarCompraHumana() {
    return new Promise((resolve) => {
      resolveCompra = resolve;
      renderCompraModal();
    });
  }

  function renderCompraModal() {
    const pos = S.oferta.pos;
    const c = TABLERO[pos];
    const j = Engine.actual(S);
    const color = c.group ? COLORES[c.group].color : '#8d6e47';
    modal(`
      <div class="det-color" style="background:${color}"></div>
      <h2>${iconoCasilla(c)} ${c.nombre}</h2>
      <p class="det-desc">${c.desc || ''}</p>
      <p>¿La quieres, <b>${j.nombre}</b>? Precio: <b>${c.price}€</b> (tienes ${j.dinero}€).</p>
      <div class="modal-btns">
        <button class="btn big" id="m-comprar" ${j.dinero >= c.price ? '' : 'disabled'}>🔑 Comprar por ${c.price}€</button>
        <button class="btn" id="m-subastar">🔨 Subastarla</button>
      </div>
      ${j.dinero < c.price ? '<p class="aviso">No te alcanza el dinero…</p>' : ''}
    `, { cerrable: false });
    $('#m-comprar').addEventListener('click', () => {
      const r = Engine.comprar(S, S.turno);
      if (!r.ok) { toast(MOTIVOS[r.motivo] || 'No se puede comprar.'); return; }
      cerrarModal();
      const res = resolveCompra; resolveCompra = null;
      if (res) res();
    });
    $('#m-subastar').addEventListener('click', () => {
      Engine.rechazarCompra(S);
      cerrarModal();
      const res = resolveCompra; resolveCompra = null;
      if (res) res();
    });
  }

  /* ---------------- subasta ---------------- */

  async function buzonSubasta() {
    while (S.fase === 'subasta') {
      renderSubasta();
      const bidder = S.subasta.turnoSubasta;
      if (S.jugadores[bidder].ia) {
        await sleep(650);
        if (S.fase !== 'subasta') break;
        const puja = Engine.iaPujarSubasta(S);
        if (puja) Engine.subastaPujar(S, bidder, puja);
        else Engine.subastaPasar(S, bidder);
        render();
      } else {
        await new Promise((resolve) => { resolveSubasta = resolve; });
        render();
      }
    }
    if (S.fase !== 'subasta') cerrarModal();
  }

  function renderSubasta() {
    const s = S.subasta;
    if (!s) return;
    const c = TABLERO[s.pos];
    const bidder = S.jugadores[s.turnoSubasta];
    const color = c.group ? COLORES[c.group].color : '#8d6e47';
    const pujaTxt = s.pujaActual > 0
      ? `Puja actual: <b>${s.pujaActual}€</b> (${S.jugadores[s.mejorPostor].nombre})`
      : 'Todavía sin pujas.';
    const esHumano = !bidder.ia;
    modal(`
      <div class="det-color" style="background:${color}"></div>
      <h2>🔨 Subasta: ${c.nombre}</h2>
      <p class="det-desc">${pujaTxt}</p>
      <p>Le toca pujar a <b>${bidder.nombre}</b>${esHumano ? ' (tú)' : ' 🤖'}.</p>
      ${esHumano ? `
        <div class="subasta-controles">
          <input type="number" id="m-puja" min="1" max="${bidder.dinero}" step="10"
                 value="${Math.max(10, s.pujaActual + 10)}" />
          <button class="btn big" id="m-pujar">Pujar</button>
          <button class="btn" id="m-pasar">Me paso</button>
        </div>
        <p class="aviso">Tienes ${bidder.dinero}€. Se acepta cualquier puja.</p>` : ''}
    `, { cerrable: false });
    if (esHumano) {
      $('#m-pujar').addEventListener('click', () => {
        const monto = parseInt($('#m-puja').value, 10);
        const r = Engine.subastaPujar(S, S.subasta.turnoSubasta, monto);
        if (!r.ok) { toast(MOTIVOS[r.motivo] || 'Puja no válida.'); return; }
        const res = resolveSubasta; resolveSubasta = null;
        if (res) res();
      });
      $('#m-pasar').addEventListener('click', () => {
        Engine.subastaPasar(S, S.subasta.turnoSubasta);
        const res = resolveSubasta; resolveSubasta = null;
        if (res) res();
      });
    }
  }

  /* ---------------- cárcel (opciones del humano) ---------------- */

  function opcionesCarcel(id) {
    return new Promise((resolve) => {
      const j = S.jugadores[id];
      const puedePagar = j.dinero >= 50;
      modal(`
        <h2>🚔 Estás en el rincón de pensar del Bar</h2>
        <p class="det-desc">Tres formas de salir: tira dobles, paga la multa o usa tu carta.</p>
        <div class="modal-btns columna">
          <button class="btn big" id="c-tirar">🎲 Intentar la Suerte (tirar dados)</button>
          <button class="btn" id="c-pagar" ${puedePagar ? '' : 'disabled'}>💶 Pagar 50€ y salir</button>
          ${j.cartaSal ? '<button class="btn" id="c-carta">🃏 Usar «Sale de la Cárcel gratis»</button>' : ''}
        </div>
      `, { cerrable: false });
      $('#c-tirar').addEventListener('click', () => { cerrarModal(); resolve(); });
      $('#c-pagar').addEventListener('click', () => {
        const r = Engine.pagarSalidaCarcel(S, id);
        if (!r.ok) { toast(MOTIVOS[r.motivo] || 'No puedes pagar la multa.'); return; }
        cerrarModal(); render(); resolve();
      });
      const bc = $('#c-carta');
      if (bc) bc.addEventListener('click', () => {
        Engine.pagarSalidaCarcel(S, id);
        cerrarModal(); render(); resolve();
      });
    });
  }

  /* ---------------- resolución de casillas ---------------- */

  async function resolverCasilla(id, desdeCarta) {
    const j = S.jugadores[id];
    const c = TABLERO[j.pos];
    const p = S.propiedades[j.pos];

    if (['propiedad', 'pena', 'servicio'].includes(c.type)) {
      if (p.owner === null) {
        Engine.offerCompra(S, j.pos);
        render();
        if (j.ia) {
          await sleep(600);
          if (Engine.iaDecidirCompra(S) === 'comprar' && j.dinero >= c.price) Engine.comprar(S, id);
          else Engine.rechazarCompra(S);
          render();
        } else {
          esperandoTirada = false;
          await esperarCompraHumana();
          render();
        }
        await buzonSubasta();
      } else if (p.owner !== id && !p.hipotecado) {
        const renta = Engine.alquilerDe(S, j.pos, S.dados);
        if (renta > 0) {
          Engine.pagar(S, id, renta, p.owner);
          render();
          await sleep(650);
        }
      }
    } else if (c.type === 'impuesto') {
      Engine.pagar(S, id, c.amount, null);
      render();
      await sleep(500);
    } else if (c.type === 'ir_a_carcel') {
      Engine.irCarcel(S, id);
      render();
      await sleep(750);
    } else if ((c.type === 'suerte' || c.type === 'caja') && !desdeCarta) {
      const mazo = c.type === 'suerte' ? S.mazoSuerte : S.mazoCaja;
      const carta = Engine.robarCarta(S, mazo);
      await mostrarCarta(carta, c.type);
      const res = Engine.cartaEfecto(S, id, carta);
      render();
      guardar();
      if (res.resolver) await resolverCasilla(id, true);
    }
  }

  async function resolverResultado(r, id) {
    if (!r.ok) return;
    if (r.tresDobles) { await sleep(850); return; }
    if (!r.mover) { await sleep(550); return; }
    await resolverCasilla(id, false);
  }

  /* ---------------- turnos ---------------- */

  async function animarDados(dados) {
    const d1 = $('#dado1'), d2 = $('#dado2');
    d1.classList.add('girando'); d2.classList.add('girando');
    for (let i = 0; i < 8; i++) {
      d1.textContent = String(1 + Math.floor(Math.random() * 6));
      d2.textContent = String(1 + Math.floor(Math.random() * 6));
      await sleep(45);
    }
    d1.textContent = String(dados[0]);
    d2.textContent = String(dados[1]);
    d1.classList.remove('girando'); d2.classList.remove('girando');
  }

  async function turnoIA(id) {
    const j = S.jugadores[id];
    await sleep(550);
    let r = Engine.tirar(S);
    if (!r.ok) return;
    await animarDados(S.dados);
    render();
    await resolverResultado(r, id);
    while (!r.finTurno && S.fase !== 'terminado' && !j.fuera) {
      await sleep(550);
      r = Engine.tirar(S);
      if (!r.ok) return;
      await animarDados(S.dados);
      render();
      await resolverResultado(r, id);
    }
    if (!j.fuera && S.fase !== 'terminado') {
      Engine.iaGestionar(S);
      Engine.finTurno(S);
      render();
      guardar();
    }
  }

  // Bucle principal: avanza turnos de IA hasta dejar el turno a un humano.
  async function ciclo() {
    while (true) {
      if (S.fase === 'terminado') { finPartida(); return; }
      const j = Engine.actual(S);
      if (j.fuera) { Engine.finTurno(S); render(); continue; }
      if (j.ia) {
        bloqueado = true;
        esperandoTirada = false;
        render();
        await turnoIA(j.id);
        bloqueado = false;
        continue;
      }
      // turno humano
      render();
      if (j.carcel) await opcionesCarcel(j.id);
      esperandoTirada = true;
      render();
      return;
    }
  }

  async function onTirar() {
    if (!esperandoTirada || bloqueado || !S || S.fase !== 'turno') return;
    esperandoTirada = false;
    const id = S.turno;
    const r = Engine.tirar(S);
    if (!r.ok) { toast('No se puede tirar ahora.'); esperandoTirada = true; render(); return; }
    await animarDados(S.dados);
    render();
    await resolverResultado(r, id);
    guardar();
    if (S.fase === 'terminado') { finPartida(); return; }
    if (S.jugadores[id].fuera) { Engine.finTurno(S); render(); await ciclo(); return; }
    if (r.finTurno) {
      Engine.finTurno(S);
      render();
      await ciclo();
    } else {
      render();
      toast('🎲 ¡Dobles! Vuelves a tirar.');
      esperandoTirada = true;
      render();
    }
  }

  function finPartida() {
    render();
    const g = S.jugadores[S.ganador];
    modal(`
      <h2>🏆 ¡Fin de la partida!</h2>
      <p class="carta-texto"><b>${g.nombre}</b> se queda todo el pueblo:
      las Eras, las peñas, el Bar y la Tienda de Ana y Luis Miguel.</p>
      <div class="modal-btns">
        <button class="btn big" id="f-nueva">🔄 Jugar otra vez</button>
        <button class="btn" id="f-cerrar">Ver el tablero</button>
      </div>
    `, { cerrable: false });
    $('#f-nueva').addEventListener('click', () => { cerrarModal(); abrirSetup(); });
    $('#f-cerrar').addEventListener('click', cerrarModal);
  }

  /* ---------------- guardado / carga ---------------- */

  function guardar() {
    if (!S) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* sin almacenamiento */ }
  }
  function hayGuardada() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
  }
  function borrarGuardada() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* nada */ }
  }

  async function reanudarPendiente() {
    // tras cargar una partida guardada a media de compra o subasta
    if (S.fase === 'compra') {
      const id = S.turno;
      const j = S.jugadores[id];
      if (j.fuera) { Engine.finTurno(S); return reanudarPendiente(); }
      if (j.ia) {
        if (Engine.iaDecidirCompra(S) === 'comprar' && j.dinero >= TABLERO[S.oferta.pos].price) Engine.comprar(S, id);
        else Engine.rechazarCompra(S);
        render();
      } else {
        esperandoTirada = false;
        await esperarCompraHumana();
        render();
      }
      await buzonSubasta();
    } else if (S.fase === 'subasta') {
      await buzonSubasta();
    }
  }

  async function cargarPartida() {
    let datos;
    try { datos = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { datos = null; }
    if (!datos || !datos.jugadores) { toast('No hay ninguna partida guardada.'); return; }
    S = datos;
    cerrarSetup();
    construirTablero();
    $('#dado1').textContent = String(S.dados[0]);
    $('#dado2').textContent = String(S.dados[1]);
    render();
    await reanudarPendiente();
    if (S.fase !== 'terminado') await ciclo();
    else finPartida();
  }

  /* ---------------- configuración de partida nueva ---------------- */

  function abrirSetup() {
    const root = $('#setup');
    root.classList.remove('oculto');
    let n = 4;
    // Nombres por defecto: los vecinos del pueblo (data.js), cada uno con
    // su ficha recomendada y su rol como pista al pasar el ratón.
    const nombresPorDefecto = VECINOS.map((v) => v.nombre);

    function fila(i) {
      const v = VECINOS[i];
      const fichaVecino = v && FICHAS.some((f) => f.id === v.ficha) ? v.ficha : null;
      return `<div class="setup-jugador" data-i="${i}">
        <span class="setup-color" style="background:${COLORES_JUGADOR[i % COLORES_JUGADOR.length]}"></span>
        <input type="text" class="setup-nombre" maxlength="18" value="${nombresPorDefecto[i] || 'Jugador ' + (i + 1)}"${v ? ` title="${v.rol}"` : ''} />
        <select class="setup-ficha">${FICHAS.map((f, k) =>
          `<option value="${f.id}" ${fichaVecino ? (f.id === fichaVecino ? 'selected' : '') : (k === i % FICHAS.length ? 'selected' : '')}>${f.icono} ${f.nombre}</option>`).join('')}</select>
        <label class="setup-ia"><input type="checkbox" class="setup-check-ia" ${i > 0 ? 'checked' : ''} /> 🤖 IA</label>
      </div>`;
    }
    function pintar() {
      root.innerHTML = `
        <div class="setup-tarjeta">
          <h1>🌾 ALCONCHELOPOLY</h1>
          <p class="setup-sub">El Monopoli de Alconchel de Ariza</p>
          <div class="setup-fila">
            <label>Jugadores:
              <select id="setup-num">${[2, 3, 4, 5, 6].map((k) => `<option ${k === n ? 'selected' : ''}>${k}</option>`).join('')}</select>
            </label>
            <label class="setup-reglas"><input type="checkbox" id="setup-subastas" checked /> 🔨 Subastas al rechazar una compra</label>
          </div>
          <div id="setup-jugadores">${Array.from({ length: n }, (_, i) => fila(i)).join('')}</div>
          <div class="modal-btns">
            <button class="btn big" id="setup-empezar">▶ Empezar la partida</button>
            ${hayGuardada() ? '<button class="btn" id="setup-continuar">💾 Continuar la guardada</button>' : ''}
            <button class="btn ghost" id="setup-historia">📖 Historia del pueblo</button>
          </div>
          <p class="setup-nota">Cada jugador empieza con ${MONEY_START}€. Al pasar por la Plaza del Pueblo se cobran ${SALARIO}€.</p>
        </div>`;
      $('#setup-num').addEventListener('change', (e) => { n = parseInt(e.target.value, 10); pintar(); });
      const bh = $('#setup-historia');
      if (bh) bh.addEventListener('click', mostrarHistoria);
      const bc = $('#setup-continuar');
      if (bc) bc.addEventListener('click', cargarPartida);
      $('#setup-empezar').addEventListener('click', empezar);
    }

    function empezar() {
      const jugadores = [];
      root.querySelectorAll('.setup-jugador').forEach((div) => {
        const i = Number(div.dataset.i);
        const nombre = div.querySelector('.setup-nombre').value.trim() || ('Jugador ' + (i + 1));
        const ficha = div.querySelector('.setup-ficha').value;
        const ia = div.querySelector('.setup-check-ia').checked;
        jugadores.push({ nombre, ficha, ia });
      });
      if (jugadores.filter((j) => !j.ia).length === 0) {
        toast('Al menos un jugador debe ser humano (desmarca la IA).');
        return;
      }
      S = Engine.crearPartida({ jugadores, reglas: { subastas: $('#setup-subastas').checked } });
      root.classList.add('oculto');
      construirTablero();
      $('#dado1').textContent = '?';
      $('#dado2').textContent = '?';
      esperandoTirada = false;
      render();
      guardar();
      ciclo();
    }

    pintar();
  }

  function cerrarSetup() {
    $('#setup').classList.add('oculto');
  }

  /* ---------------- ayuda e historia ---------------- */

  function mostrarHistoria() {
    modal(`
      <h2>📖 Alconchel de Ariza</h2>
      <div class="historia">${HISTORIA_PUEBLO.map((t) => `<p>${t}</p>`).join('')}</div>
      <div class="modal-btns"><button class="btn" onclick="document.querySelector('#modal-root').classList.add('oculto')">Cerrar</button></div>
    `);
  }

  function mostrarAyuda() {
    modal(`
      <h2>❓ Cómo se juega</h2>
      <div class="historia">
        <p>🎲 <b>Tira los dados</b> y muévete por el tablero en el sentido de las agujas del reloj… bueno, en este pueblo se va en el sentido de la sombra: antihorario.</p>
        <p>🔑 Al caer en calle, camino o peña sin dueño, puedes <b>comprarla</b> o <b>subastarla</b>.</p>
        <p>🏠 Con el grupo de un color completo puedes <b>construir casas</b> (siempre parejo) y convertir 4 casas en un <b>hotel</b>. El alquiler se dispara.</p>
        <p>🍻 Las <b>peñas</b> (Los Buitres, El puto cerrojo, El Navajuelo y La Casica) funcionan como las estaciones: cobras más cuanto más tienes.</p>
        <p>🍺🏪 El <b>Bar del Pueblo</b> y la <b>Tienda de Ana y Luis Miguel</b> cobran según lo que caiga en los dados.</p>
        <p>📜 Si te falta dinero puedes <b>hipotecar</b> (mitad del precio) y levantarla después con un 10% de interés. El motor vende casas e hipoteca solo si no puedes pagar… si tampoco basta, <b>quiebras</b>.</p>
        <p>🚔 <b>Ir a la Cárcel</b> (el rincón de pensar del Bar): sales tirando dobles, pagando 50€ o con la carta. Tres dobles seguidos y te marchan.</p>
        <p>🌾 La zona más cara son <b>las Eras</b>… y especialmente la <b>Era de los Saez</b> (400€). Quien la tenga que pagar, que pague.</p>
        <p>🏆 Gana el último que quede en pie, con el pueblo entero (y la tienda) para él.</p>
      </div>
      <div class="modal-btns"><button class="btn" onclick="document.querySelector('#modal-root').classList.add('oculto')">Cerrar</button></div>
    `);
  }

  /* ---------------- arranque ---------------- */

  function init() {
    $('#btn-tirar').addEventListener('click', onTirar);
    $('#btn-nueva').addEventListener('click', abrirSetup);
    $('#btn-historia').addEventListener('click', mostrarHistoria);
    $('#btn-ayuda').addEventListener('click', mostrarAyuda);
    construirTablero();
    if (hayGuardada()) {
      modal(`
        <h2>🌾 ALCONCHELOPOLY</h2>
        <p class="det-desc">Hay una partida guardada de Alconchel de Ariza.</p>
        <div class="modal-btns columna">
          <button class="btn big" id="i-continuar">💾 Continuar la partida guardada</button>
          <button class="btn" id="i-nueva">🔄 Empezar una partida nueva</button>
        </div>
      `, { cerrable: false });
      $('#i-continuar').addEventListener('click', () => { cerrarModal(); cargarPartida(); });
      $('#i-nueva').addEventListener('click', () => { cerrarModal(); borrarGuardada(); abrirSetup(); });
    } else {
      abrirSetup();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();