/* =====================================================================
   ALCONCHELOPOLY — Datos del juego
   =====================================================================
   Todo el contenido editable del juego está aquí: tablero, precios,
   cartas, fichas y textos. Puedes cambiar nombres de calles, peñas,
   precios o cartas sin tocar el motor del juego (engine.js / ui.js).

   Nota: los nombres de calles/caminos son sugerencias adaptadas al
   mundo rural aragonés; sustitúyelos fácilmente por los nombres reales
   de las calles de Alconchel de Ariza si lo necesitas.
   ===================================================================== */

const MONEY_START = 1500;   // Dinero inicial de cada jugador (€)
const SALARIO = 200;        // Lo que se cobra al pasar por la Salida
const DENOMINACIONES = [500, 100, 50, 20, 10, 5, 1]; // billetes/monedas del banco

/* ---------------------------------------------------------------------
   FICHAS (los "componentes" clásicos adaptados al campo)
   ------------------------------------------------------------------- */
const FICHAS = [
  { id: 'burro',    nombre: 'El Burro',     icono: '🫏' },
  { id: 'tractor',  nombre: 'El Tractor',   icono: '🚜' },
  { id: 'cabra',    nombre: 'La Cabra',     icono: '🐐' },
  { id: 'bota',     nombre: 'La Bota',      icono: '🥾' },
  { id: 'botijo',   nombre: 'El Botijo',    icono: '🏺' },
  { id: 'gallo',    nombre: 'El Gallo',     icono: '🐓' },
  { id: 'sombrero', nombre: 'El Sombrero',  icono: '👒' },
  { id: 'bici',     nombre: 'La Bicicleta', icono: '🚲' },
];

/* ---------------------------------------------------------------------
   VECINOS (jugadores con nombre propio del pueblo)
   ficha: id de FICHAS recomendado para cada vecino
   ------------------------------------------------------------------- */
const VECINOS = [
  { nombre: 'Ángel',        rol: 'el del Bar del Pueblo',   ficha: 'botijo' },
  { nombre: 'Juancar',      rol: 'el alcalde',              ficha: 'sombrero' },
  { nombre: 'Jose Antonio', rol: 'El Labordeta',            ficha: 'gallo' },
  { nombre: 'Pili',         rol: 'la de la papelería',      ficha: 'cabra' },
  { nombre: 'Chus',         rol: 'el marido de Pili',       ficha: 'tractor' },
  { nombre: 'Mayes',        rol: 'la hermana del alcalde',  ficha: 'bici' },
];

/* ---------------------------------------------------------------------
   COLORES DE GRUPO (como en el Monopoli original)
   ------------------------------------------------------------------- */
const COLORES = {
  marron:   { nombre: 'Camino viejo',   color: '#8B5A2B' },
  celeste:  { nombre: 'Las afueras',    color: '#AAE0FA' },
  rosa:    { nombre: 'El centro',      color: '#D93A96' },
  naranja: { nombre: 'La plaza',       color: '#F7941D' },
  rojo:    { nombre: 'Los caminos',    color: '#ED1B24' },
  amarillo:{ nombre: 'La vega',        color: '#FEF200' },
  verde:   { nombre: 'El campo',       color: '#1FB25A' },
  azul:    { nombre: 'Las Eras',       color: '#0072BB' }, // la zona más cara
  pena:    { nombre: 'Peñas',          color: '#333333' },
  servicio:{ nombre: 'Servicios',      color: '#666666' },
};

/* ---------------------------------------------------------------------
   TABLERO — 40 casillas (posición 0 = Salida, sentido antihorario)
   type: 'propiedad' | 'pena' | 'servicio' | 'suerte' | 'caja' |
         'impuesto' | 'carcel' | 'visita' | 'ir_a_carcel' | 'salida'
   group: clave de COLORES (para propiedades y peñas)
   price, house: precio de compra y de cada casa (propiedades)
   ------------------------------------------------------------------- */
const TABLERO = [
  { pos: 0,  type: 'salida',   nombre: 'Salida — La Plaza del Pueblo', desc: 'Cobra 200€ al pasar por la Plaza. El pueblo entero se junta aquí en fiesta mayor.' },
  { pos: 1,  type: 'propiedad', nombre: 'Camino del Regatal',        group: 'marron',  price: 60,  house: 50,  desc: 'Camino junto a las tierras de regadío. Lo primero que pisa quien llega al pueblo.' },
  { pos: 2,  type: 'caja',     nombre: 'Caja de la Comunidad',       desc: 'Toma una carta de la Caja de la Comunidad.' },
  { pos: 3,  type: 'propiedad', nombre: 'Camino de la Vega',         group: 'marron',  price: 60,  house: 50,  desc: 'Entre huertos y chopos, el camino más tranquilo del pueblo.' },
  { pos: 4,  type: 'impuesto', nombre: 'Impuesto de Basuras',        amount: 200, desc: 'Paga 200€ al ayuntamiento de Juancar, el alcalde (o a la caja de la peña, que siempre está a tiempo).' },
  { pos: 5,  type: 'pena',     nombre: 'Peña Los Buitres',           group: 'pena', price: 200, desc: 'La peña más veterana: ahí se cocinan las migas y se discute de todo con buena música.' },
  { pos: 6,  type: 'propiedad', nombre: 'Calle de Abajo',            group: 'celeste', price: 100, house: 50,  desc: 'Las primeras casas del pueblo, donde casi todos los vecinos tienen su banco.' },
  { pos: 7,  type: 'suerte',   nombre: 'Suerte',                     desc: 'Pide un consejo a la suerte del campo.' },
  { pos: 8,  type: 'propiedad', nombre: 'Calle de Arriba',           group: 'celeste', price: 100, house: 50,  desc: 'Desde aquí se ven las pajas del camposanto y medio Moncayo.' },
  { pos: 9,  type: 'propiedad', nombre: 'Calle Nueva',               group: 'celeste', price: 120, house: 50,  desc: 'La calle que creció cuando el pueblo dejó de caber en sí mismo.' },
  { pos: 10, type: 'carcel',   nombre: 'Cárcel — Solo visita',       desc: 'De visita en el rincón de pensar del Bar. Tomás, el policía del pueblo, te vigila para que nadie te eche una caña desde aquí… todavía.' },
  { pos: 11, type: 'propiedad', nombre: 'Calle Real',                group: 'rosa',   price: 140, house: 100, desc: 'La calle de las casas señoras, con escudo de piedra en la fachada.' },
  { pos: 12, type: 'servicio', nombre: 'El Bar del Pueblo',          group: 'servicio', price: 150, desc: 'El bar de Ángel: caña, refresco y tertulia infinita. El rentista vive de lo que se gasta en la barra.' },
  { pos: 13, type: 'propiedad', nombre: 'Calleja de San Blas',       group: 'rosa',   price: 140, house: 100, desc: 'El 3 de febrero, hoguera en la plaza mayor y gira ritual alrededor del fuego con aceite bendecido.' },
  { pos: 14, type: 'propiedad', nombre: 'Calle de la Fuente',        group: 'rosa',   price: 160, house: 100, desc: 'Junto a la fuente beben los ganados al amanecer. Las piedras aún llevan la huella de las manos.' },
  { pos: 15, type: 'pena',     nombre: 'Peña El puto cerrojo',       group: 'pena', price: 200, desc: 'Su nombre lo dice todo: cuando cierran el cerrojo, la fiesta no tiene hora de fin.' },
  { pos: 16, type: 'propiedad', nombre: 'Calle Mayor',               group: 'naranja', price: 180, house: 100, desc: 'El corazón del pueblo: por aquí pasan todas las fiestas y todas las procesiones.' },
  { pos: 17, type: 'caja',     nombre: 'Caja de la Comunidad',       desc: 'Toma una carta de la Caja de la Comunidad.' },
  { pos: 18, type: 'propiedad', nombre: 'Calle de San Pascual',      group: 'naranja', price: 180, house: 100, desc: 'El santo del pueblo fue pastor aquí: el 17 de mayo, procesión y beso a su reliquia.' },
  { pos: 19, type: 'propiedad', nombre: 'Plaza Mayor',               group: 'naranja', price: 200, house: 100, desc: 'Aquí se monta la carpa de la feria, se baila y se sirve el vino de la tierra.' },
  { pos: 20, type: 'visita',   nombre: 'Descanso en la Era',         desc: 'Estacionamiento gratis: date un respiro en la era, contemplas el cielo y no pagas nada.' },
  { pos: 21, type: 'propiedad', nombre: 'Calle de Poniente',         group: 'rojo',   price: 220, house: 150, desc: 'Al atardecer, el sol se pone de cara y toda la calle huele a ceniza de leña.' },
  { pos: 22, type: 'suerte',   nombre: 'Suerte',                     desc: 'Pide un consejo a la suerte del campo.' },
  { pos: 23, type: 'propiedad', nombre: 'Camino de la Ermita',       group: 'rojo',   price: 220, house: 150, desc: 'Sube a la ermita del pueblo. En romería, las campanas repican solas.' },
  { pos: 24, type: 'propiedad', nombre: 'Camino de Tarazona',        group: 'rojo',   price: 240, house: 150, desc: 'El camino real hacia la ciudad: por aquí se fue la gente joven y por aquí volvió.' },
  { pos: 25, type: 'pena',     nombre: 'Peña El Navajuelo',          group: 'pena', price: 200, desc: 'Se reúne a comer y reír los domingos. Su plato fuerte: la olla aragonesa con su nombre.' },
  { pos: 26, type: 'propiedad', nombre: 'Calle de Levante',          group: 'amarillo', price: 260, house: 150, desc: 'Cuando sopera el levante, hasta los tráilers se vuelcan. Pero aquí se résiste.' },
  { pos: 27, type: 'propiedad', nombre: 'Camino del Molino',         group: 'amarillo', price: 260, house: 150, desc: 'Junto al viejo molino del arroyo, donde la piedra aún recuerda el grano.' },
  { pos: 28, type: 'servicio', nombre: 'La Tienda de Ana y Luis Miguel', group: 'servicio', price: 150, desc: 'La tienda del pueblo: de la llave del gas al pan de cada día. Ana y Luis Miguel lo saben todo de todos.' },
  { pos: 29, type: 'propiedad', nombre: 'Calle de los Tilos',        group: 'amarillo', price: 280, house: 150, desc: 'Bajo los tilos se sientan los mayores a contar chistes que ya conoces.' },
  { pos: 30, type: 'ir_a_carcel', nombre: 'Ir a la Cárcel',          desc: '¡Tomás, el policía del pueblo, te ha pillado! Directo a la Cárcel… o al rincón de pensar del Bar.' },
  { pos: 31, type: 'propiedad', nombre: 'Calle de Mediodía',         group: 'verde',  price: 300, house: 200, desc: 'Siempre da el sol. En verano, las persianas cerradas y la siesta infinita.' },
  { pos: 32, type: 'propiedad', nombre: 'Calle de la Iglesia',       group: 'verde',  price: 300, house: 200, desc: 'Frente a la iglesia del pueblo, el reloj marca la hora de misa y de zafada.' },
  { pos: 33, type: 'caja',     nombre: 'Caja de la Comunidad',       desc: 'Toma una carta de la Caja de la Comunidad.' },
  { pos: 34, type: 'propiedad', nombre: 'Camino de los Huertos',     group: 'verde',  price: 320, house: 200, desc: 'Pera, nogal y parra: cada huerto es un pedazo de paraíso familiar.' },
  { pos: 35, type: 'pena',     nombre: 'Peña La Casica',             group: 'pena', price: 200, desc: 'La peña de la casica: la casa de la peña, con su chimenea y su jamón colgado.' },
  { pos: 36, type: 'suerte',   nombre: 'Suerte',                     desc: 'Pide un consejo a la suerte del campo.' },
  { pos: 37, type: 'propiedad', nombre: 'Era de Arriba',             group: 'azul',   price: 350, house: 200, desc: 'La era de arriba, la del trillo y las gavillas. La zona más cara del pueblo.' },
  { pos: 38, type: 'impuesto', nombre: 'Tasa de la Feria',           amount: 100, desc: 'Paga 100€ por la organización de la feria: casetas, música y cachopos.' },
  { pos: 39, type: 'propiedad', nombre: 'Era de los Saez',           group: 'azul',   price: 400, house: 200, desc: 'LA era de los Saez: la más cotizada del pueblo. Aquí se trilla, se baila y se acaba el dinero.' },
];

/* ---------------------------------------------------------------------
   CARTAS — Suerte y Caja de la Comunidad (guiños al mundo rural)
   type: 'cobro' (cobra X) | 'pago' (paga X) | 'ir_carcel' | 'sal_carcel'
        | 'avanzar_a' (pos) | 'recorrer' (cobro por jugador)
   ------------------------------------------------------------------- */
const CARTAS_SUERTE = [
  { type: 'cobro',      amount: 150, texto: '¡Cosecha récord! Has vendido la espiga al exterior. Cobra 150€.' },
  { type: 'avanzar_a',  pos: 0,  texto: 'Corre la voz por el pueblo: ve a la Salida (La Plaza del Pueblo) y cobra 200€.' },
  { type: 'avanzar_a',  pos: 12, texto: 'Te invitan a las migas en la Peña Los Buitres. Ve al Bar del Pueblo.' },
  { type: 'avanzar_a',  pos: 28, texto: 'Ana y Luis Miguel te esperan con la cuenta pendiente. Ve a su Tienda.' },
  { type: 'cobro',      amount: 100, texto: 'Has ganado el campeonato de cartas de la Peña El Navajuelo. Cobra 100€.' },
  { type: 'pago',       amount: 50,  texto: 'Tomás te ha puesto una multa por dejar los coches en la era durante la trilla. Paga 50€.' },
  { type: 'ir_carcel',  texto: '¡Tomás te pilló jugando a las cartas en el Bar de Ángel! Ve a la Cárcel. No pasa nada, es solo el rincón de pensar.' },
  { type: 'sal_carcel', texto: 'Sale de la cárcel gratis: la peña ha hablado por ti. Consérvala hasta que la necesites.' },
  { type: 'reparacion', texto: 'Reparación de la ermita tras la romería: paga 25€ por cada casa y 100€ por cada hotel.' },
  { type: 'pago',       amount: 15,  texto: 'Propina al camarero del Bar por la tertulia infinita. Paga 15€.' },
  { type: 'cobro',      amount: 25,  texto: 'El abuelo te dejó un esquinillo de sus tiempos. Cobra 25€.' },
  { type: 'reparacion', pCasa: 40, pHotel: 115, texto: 'El levante ha volado las tejas del cortijo. Paga 40€ por cada casa y 115€ por cada hotel.' },
  { type: 'cobro',      amount: 100, texto: 'Has vendido la miel de los tilos al mercado de Tarazona. Cobra 100€.' },
  { type: 'pago',       amount: 100, texto: 'Cuota atrasada de la peña: El puto cerrojo no perdona. Paga 100€.' },
];

const CARTAS_CAJA = [
  { type: 'cobro',      amount: 100, texto: 'El ayuntamiento te premia por cuidar el campo. Cobra 100€.' },
  { type: 'avanzar_a',  pos: 0,  texto: 'Boda en el pueblo: vas a la fiesta de todas. Ve a la Salida y cobra 200€.' },
  { type: 'recorrer',   amount: 10, texto: 'Cada vecino te paga 10€ para la comida de la peña. Cobra 10€ por cada jugador.' },
  { type: 'cobro',      amount: 50,  texto: 'Has vendido el cordero de la matanza. Cobra 50€.' },
  { type: 'ir_carcel',  texto: 'Te saltaste el turno de la romería. ¡Tomás, el policía, te ha pillado! Ve a la Cárcel.' },
  { type: 'sal_carcel', texto: 'Sale de la cárcel gratis: la peña ha puesto buena palabra. Consérvala.' },
  { type: 'pago',       amount: 50,  texto: 'Multa del ayuntamiento de Juancar por dejar la era sucia después de la trilla. Paga 50€.' },
  { type: 'pago',       amount: 50,  texto: 'El doctor ha venido a casa por las migas indigestas. Paga 50€.' },
  { type: 'cobro',      amount: 25,  texto: 'Tu vaca se perdió… y resultó que estaba en la casa de la peña. Cobra 25€.' },
  { type: 'pago',       amount: 10,  texto: 'Devuelves el libro de la Peña La Casica con retraso. Paga 10€.' },
  { type: 'cobro',      amount: 20,  texto: 'Fiesta de la matanza: todos ayudan y tú también cobras. Cobra 20€.' },
  { type: 'pago',       amount: 100, texto: 'Gastos de la banda de música en la procesión. Paga 100€.' },
  { type: 'cobro',      amount: 100, texto: 'Ingreso del seguro agrícola tras la pedrizada. Cobra 100€.' },
  { type: 'pago',       amount: 150, texto: 'Has perdido el concurso de la tortilla de hermano. Paga 150€ de vergüenza.' },
];

/* ---------------------------------------------------------------------
   TEXTOS DE AYUDA / HISTORIA DEL PUEBLO (guiños)
   ------------------------------------------------------------------- */
const HISTORIA_PUEBLO = [
  'Alconchel de Ariza es un municipio de la provincia de Zaragoza, en plena tierra de cereal, romero y ganadería, junto a la sierra de Solorio y al arroyo de la Sima.',
  'Su nombre es más viejo que el pueblo: del árabe al-conchel, del latín concilium, reunión o asamblea — el lugar donde los vecinos se juntaban a resolver sus asuntos. De aquel origen musulmán quedan los barrios de la Morería y el Arrabal, de calles estrechas y sinuosas.',
  'Desde el fuero de 1131 de Alfonso el Batallador hasta entrar en el Marquesado de Ariza en 1381, el pueblo ha mirado siempre a Calatayud y al río Jalón. Y en la Guerra de la Independencia, los franceses quemaron la ermita de San Pascual: la imagen se salvó porque los vecinos la llevaron al pueblo.',
  'Dato de orgullo: San Pascual Bailón, el santo del pueblo, fue pastor en Alconchel entre 1546 y 1558 y aquí aprendió a leer y escribir. Su ermita sigue vigilando el camino, a tres kilómetros hacia Cabolafuente.',
  'La matanza del cerdo, las migas, el trillo en la era y las fiestas principales de San Blas y San Pascual marcan el calendario del pueblo: el 3 de febrero, hoguera en la plaza mayor y gira ritual alrededor del fuego; el 17 de mayo, procesión y beso a la reliquia de San Pascual Bailón.',
  'En verano llegan las fiestas de San Roque, del 13 al 16 de agosto: chupinazo, jotas, baile del Farolillo y merienda popular el día grande. Es cuando más gente vuelve al pueblo —los que emigraron a Zaragoza, Madrid o Barcelona— y la población se multiplica hasta las 300-400 personas.',
  'El pueblo también conoce las riadas: la del 23 de agosto de 2003 se llevó la piscina, 400 corderos, 200 ovejas y unas 50 terneras, e inundó las casas. Pero aquí todo se recompone.',
  'Hoy la peña es el corazón social: en Las Buitres, El puto cerrojo, El Navajuelo o La Casica se cocina, se come, se ríe y se cuida el nombre del pueblo; se estrenan en San Roque y cada cuatro años cambia el relevo.',
  'Entre calles, callejas, eras y caminos —y de paso el puente del AVE, el Camino del Cid, la biblioteca y el frontón—, el pueblo sigue siendo ese lugar donde todo el mundo se conoce… y donde el Bar del Pueblo nunca cierra del todo.',
];