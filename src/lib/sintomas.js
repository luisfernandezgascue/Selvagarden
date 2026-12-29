// «¿Qué le pasa?» sin foto y sin IA: dos toques y una respuesta. No gasta nada y funciona aunque las fotos estén paradas.
// `necesita`: lo que ayuda a hacer lo que se aconseja; el producto se elige en remedios.js.
// Regla de la casa: primero luz, agua y limpieza. Nunca se nombra un tratamiento; para eso, el equipo.
const AISLAR = 'Sepárala de las demás plantas.';
export const SINTOMAS = [
  { id: 'amarillas', icono: '🍂', texto: 'Hojas amarillas', pregunta: '¿Cómo está la tierra?', ayuda: 'Mete un dedo hasta la mitad.', opciones: [
    { id: 'humeda', texto: 'Húmeda', causa: 'Seguramente tiene demasiada agua', hacer: ['No la riegues hasta que la tierra esté seca al tocarla.', 'Vacía el plato o el cubremaceta: las raíces no pueden estar en agua.', 'Quita las hojas amarillas del todo.'], necesita: ['drenaje'] },
    { id: 'seca', texto: 'Seca', causa: 'Seguramente tiene sed', hacer: ['Riégala despacio hasta que salga agua por abajo.', 'Espera diez minutos y vacía el plato.', 'Mira la tierra más a menudo estas semanas.'], regada: true, necesita: ['riego'] },
    { id: 'viejas', texto: 'Solo son una o dos, abajo', causa: 'Es normal: son hojas viejas', hacer: ['Córtalas por la base con unas tijeras limpias.', 'Si salen más en unos días, vuelve aquí.'], leve: true, necesita: ['poda'] },
  ] },
  { id: 'puntas', icono: '🌾', texto: 'Puntas secas', pregunta: '¿Dónde está?', opciones: [
    { id: 'radiador', texto: 'Cerca de un radiador o del aire', causa: 'El aire está demasiado seco', hacer: ['Aléjala del radiador o del chorro de aire.', 'Júntala con otras plantas: se dan humedad.', 'Corta solo la punta seca, sin tocar lo verde.'] },
    { id: 'sol', texto: 'Le da el sol de lleno', causa: 'Puede ser una quemadura de sol', hacer: ['Apártala un metro de la ventana o pon una cortina.', 'Las puntas secas no se recuperan, pero las hojas nuevas saldrán bien.'] },
    { id: 'otro', texto: 'Ninguna de las dos', causa: 'Suele ser riego desigual o agua con mucha cal', hacer: ['Riega cuando la tierra esté seca, no antes ni mucho después.', 'Deja reposar el agua del grifo una noche, o usa agua de lluvia.'], necesita: ['riego'] },
  ] },
  { id: 'mustia', icono: '🥀', texto: 'Está mustia o caída', pregunta: '¿Cómo está la tierra?', ayuda: 'Mete un dedo hasta la mitad.', opciones: [
    { id: 'seca', texto: 'Seca', causa: 'Tiene sed', hacer: ['Riégala ahora, despacio, hasta que salga agua por abajo.', 'Ponla hoy a la sombra.', 'Lo normal es que se levante en unas horas.'], regada: true },
    { id: 'humeda', texto: 'Húmeda', causa: 'Las raíces pueden estar ahogadas', hacer: ['No la riegues más por ahora y vacía el plato.', 'Ponla en un sitio con luz y aire.', 'Si el tallo está blando o la tierra huele mal, pregúntanos cuanto antes.'], grave: true, necesita: ['tierra', 'drenaje'] },
    { id: 'nueva', texto: 'La acabo de traer o de mover', causa: 'Se está adaptando', hacer: ['Déjala quieta en su sitio dos semanas.', 'Riega solo si la tierra está seca.', 'Perder alguna hoja al cambiar de casa es normal.'], leve: true },
  ] },
  { id: 'manchas', icono: '🟤', texto: 'Manchas en las hojas', pregunta: '¿Cómo son?', opciones: [
    { id: 'sol', texto: 'Secas, donde le da el sol', causa: 'Parece una quemadura de sol', hacer: ['Apártala del sol directo.', 'Quita las hojas más dañadas; las demás pueden quedarse.'] },
    { id: 'borde', texto: 'Con borde amarillo, y crecen', causa: 'Puede ser un hongo', hacer: [AISLAR, 'Corta las hojas con manchas y tíralas a la basura.', 'Riega la tierra sin mojar las hojas y dale aire.'], grave: true, necesita: ['poda'] },
    { id: 'polvo', texto: 'Polvo blanco', causa: 'Puede ser oídio, un hongo', hacer: [AISLAR, 'Quita las hojas más blancas.', 'Dale más aire y no mojes las hojas.'], grave: true },
  ] },
  { id: 'bichos', icono: '🐛', texto: 'Tiene bichos', pregunta: '¿Qué ves?', opciones: [
    { id: 'pulgon', texto: 'Bichitos verdes o negros en los brotes', causa: 'Parece pulgón', hacer: [AISLAR, 'Quítalos con un chorro de agua o un paño húmedo.', 'Repite cada dos o tres días.'], grave: true },
    { id: 'algodon', texto: 'Bolitas blancas, como algodón', causa: 'Parece cochinilla', hacer: [AISLAR, 'Quítalas una a una con un paño húmedo.', 'Mira también debajo de las hojas y en las uniones.'], grave: true },
    { id: 'telas', texto: 'Telarañas muy finas', causa: 'Puede ser araña roja', hacer: [AISLAR, 'Dúchala con agua templada, sobre todo por debajo de las hojas.', 'Aléjala del calor seco.'], grave: true },
    { id: 'moscas', texto: 'Mosquitas en la tierra', causa: 'Son moscas de la tierra húmeda', hacer: ['Deja secar bien la capa de arriba antes de volver a regar.', 'Vacía siempre el plato.', 'Molestan más de lo que dañan.'] },
  ] },
  { id: 'parada', icono: '🌱', texto: 'No crece o no florece', pregunta: '¿Cuál se parece más?', opciones: [
    { id: 'invierno', texto: 'Es otoño o invierno', causa: 'Está descansando', hacer: ['Es normal: con menos luz, casi todas paran.', 'Riega menos y no la abones hasta marzo.'], leve: true },
    { id: 'luz', texto: 'Le llega poca luz', causa: 'Le falta luz', hacer: ['Acércala a la ventana poco a poco, en una semana.', 'Limpia las hojas con un paño húmedo: así aprovecha más la luz.'] },
    { id: 'maceta', texto: 'Lleva años en la misma maceta', causa: 'Se le ha quedado pequeña la maceta', hacer: ['Mira si salen raíces por debajo.', 'Si salen, en primavera pásala a una maceta un poco más ancha.', 'Pon tierra nueva: ya lleva alimento.'], necesita: ['maceta', 'tierra'] },
  ] },
];

/** «puntas-otro» → qué se veía, por qué es y qué hacer. */
export function problemaDe(id) { const [s, ...o] = (id || '').split('-'); const sintoma = SINTOMAS.find((x) => x.id === s); const op = sintoma?.opciones.find((x) => x.id === o.join('-')); return op ? { ...op, sintoma: sintoma.texto } : null; }
/** El plan de una planta que no está bien, a partir del motivo guardado en su ficha. Null si no hay uno nuestro. */
export function planDe(planta) { if (!planta?.motivo || planta.estado === 'bien') return null; for (const x of SINTOMAS) { const op = x.opciones.find((o) => o.causa === planta.motivo); if (op) return { ...op, sintoma: x.texto }; } return null; }
