/**
 * Bancos de contenido del bot: juegos, frases, curiosidades y retos.
 * Todo en español para que los comandos funcionen sin internet.
 */

import { pick } from './utils.js';

/* ─────────────────── Frases y humor ─────────────────── */

export const chistes = [
  '¿Qué le dice un jardín a otro? — Nos falta un brote de confianza. 🌱',
  '—Doctor, me duele aquí. — Pues no se toque ahí. 🩺',
  '¿Qué hace una abeja en el gimnasio? ¡Zum-ba! 🐝',
  'Mi computadora dijo que tenía un virus… y yo le dije: "tranquila, yo también a veces". 💻',
  'Un wifi y un router se enamoraron: la conexión fue instantánea. 📶',
  '¿Por qué el libro de matemáticas estaba triste? Porque tenía muchos problemas. 📕',
  'Mi perro se comió el router. Ahora tenemos un "perro de red". 🐕',
  '¿Cómo se despiden los programadores? — Hasta la próxima compilación. 👨‍💻',
  'Un pescado le dice a otro: ¿qué? y el otro: nada, nada. 🐟',
  'Mi abuela me dijo que el dinero no da la felicidad… pero mejor llora en un yate. 🛥️',
  '¿Qué le dijo el 0 al 8? — Bonito cinturón. 😂',
  'El profesor: "No dejen para mañana lo que puedan hacer hoy". El alumno: "Entonces respondo mañana". 📝',
  'Tengo memoria fotográfica… pero se me acabó el rollo. 📸',
  '¿Por qué los esqueletos no pelean? Porque no tienen agallas. 💀',
  'La marihuana no es mala… lo que pasa es que la gente fuma. 🚬',
  '¿Cuál es el colmo de un electricista? Llevar una manga de un solo cable. ⚡',
  'Mi celular me pidió un descanso. Ahora estamos descansando juntos. 🔋',
  'No soy vago, estoy en modo ahorro de energía. 🔌'
];

export const piropos = [
  '¿Crees en el amor a primera vista o vuelvo a pasar? 👀',
  'Si la belleza fuera delito, te tocaría cadena perpetua. 🚔',
  'Eres como el wifi: indispensable y siempre en mi mente. 📶',
  '¿Tienes un mapa? Porque me perdí en tus ojos. 🗺️',
  'Tú no eres mi tipo… eres mi prototipo. 💻',
  '¿De qué signo eres? Porque conmigo combinas perfecto. ♈',
  'Robaste mi corazón, ¿qué necesitas para devolverlo? 💔',
  'Si fueras una canción, serías mi favorita en repeat. 🎧',
  'Eres la prueba de que Dios tiene buen gusto. ✨',
  '¿Cuánto pesa un oso polar? Lo suficiente para romper el hielo. 🐻‍❄️',
  'Contigo hasta el arroz se me quema. 🍚',
  '¿Tu nombre es Google? Porque tienes todo lo que busco. 🔍'
];

export const retos = [
  'Manda un audio cantando el coro de tu canción favorita. 🎤',
  'Escribe con los codos el nombre de la persona que te gusta. 💻',
  'Cambia tu foto de perfil por la de un memazo durante 1 hora. 🖼️',
  'Haz una imitación de un famoso y manda el audio. 🎭',
  'Di 5 palabras que empiecen con "ZY" sin pensar. 🗣️',
  'Manda el último sticker que guardaste. 🎨',
  'Cuenta un secreto poco secreto que nadie del grupo sepa. 🤫',
  'Escribe un poema de 4 líneas dedicado al último que te escribió. ✍️',
  'Pon un mensaje de estado que diga: "Estoy poseído por ZYKRON". 👑',
  'Habla como robot durante los próximos 10 mensajes. 🤖',
  'Etiqueta a alguien y dile algo bonito sin que se note que es un reto. 😏',
  'Manda una selfie con la cara más rara que puedas. 🤪'
];

export const verdades = [
  '¿Cuál fue tu mentira más grande a tus papás? 🤥',
  '¿A quién de este grupo le contarías tus secretos? 🔐',
  '¿Cuál ha sido tu momento más vergonzoso? 😳',
  '¿Has stalkeado a alguien del grupo? 🔎',
  '¿Qué es lo más ilegal que has hecho? 🚨 (sin detalles peligrosos)',
  '¿Cuál es el mensaje que más te arrepientes de enviar? 📩',
  '¿Si pudieras borrar a alguien del grupo, a quién sería? 👀',
  '¿Cuántas horas al día pasas en WhatsApp? ⏰',
  '¿Alguna vez fingiste estar ocupado para no salir? 🚪',
  '¿Cuál es tu mayor miedo? 🕷️',
  '¿A quién del grupo le pedirías un préstamo? 💸',
  '¿Qué harías si te encontraras un maletín con 100 mil? 💼'
];

export const consejos = [
  'Nunca prestes dinero que no estés dispuesto a no recuperar. 💸',
  'Bebe agua antes de pensar que tienes hambre. 💧',
  'Duerme bien: tu cerebro se limpia mientras duermes. 🧠',
  'Antes de enviar ese mensaje enojado, espera 10 minutos. ⏳',
  'Ordenar tu espacio ordena tu mente. 🧹',
  'Copia de seguridad de tus fotos: algún día lo agradecerás. ☁️',
  'Aprende a decir "no" sin culpa. 🙅',
  'Camina 10 minutos después de comer. 🚶',
  'Si algo no te suma, no insistas: suelta. 🍃',
  'Los contactos de confianza valen más que los vacíos. 🤝'
];

export const reflexiones = [
  'La disciplina es el puente entre tus metas y tus logros. 🌉',
  'No tienes que ser mejor que nadie, solo mejor que ayer. 🥇',
  'El que no arriesga no gana… pero el que arriesga todo puede perderlo todo. ⚖️',
  'El éxito es la suma de pequeños esfuerzos repetidos. 🔁',
  'A veces el silencio es la respuesta más honesta. 🤫',
  'Tu curiosidad es tu superpoder. ✨',
  'Si no te gusta el camino, cambia la ruta. 🗺️',
  'La calma también se entrena. 🧘'
];

export const verdadesCuriosas = [
  'El pulpo tiene tres corazones y sangre azul. 🐙',
  'Un día en Venus dura más que un año en Venus. 🪐',
  'Los plátanos son bayas, pero las fresas no. 🍌',
  'Los caracoles pueden tener miles de dientes minúsculos. 🐌',
  'El nombre "ZYKRON" no tiene letras repetidas. 🔠',
  'Los delfines duermen con un ojo abierto. 🐬',
  'La miel nunca se echa a perder: se encontró miel comestible de hace 3000 años. 🍯',
  'El corazón late unas 100 mil veces al día. ❤️',
  'El Everest tarda 4 minutos en hacerse invierno, porque es muy alto. 🏔️',
  'Las huellas dactilares son únicas, incluso en gemelos. 🖐️',
  'El sonido del estómago se llama borborygmus. 🫄',
  'WhatsApp se creó en 2009 y su nombre juega con "What\'s up". 💬',
  'Un rayo puede ser 5 veces más caliente que la superficie del sol. ⚡',
  'El metal más común en los coches es el acero, pero el más caro es la risa. 🚗'
];

/* ─────────────────── Trivia ─────────────────── */

export const trivia = [
  { q: '¿Cuál es el río más largo del mundo?', a: 'amazonas', alias: ['el amazonas', 'rio amazonas'], hint: 'Está en Sudamérica' },
  { q: '¿Cuántos continentes hay?', a: '7', alias: ['siete'], hint: 'En 2026 seguimos contando igual' },
  { q: '¿Cuál es el planeta más grande del sistema solar?', a: 'jupiter', hint: 'Tiene una gran mancha roja' },
  { q: '¿Qué gas respiramos las personas?', a: 'oxigeno', alias: ['o2'], hint: 'Su símbolo es O' },
  { q: '¿Quién escribió "Cien años de soledad"?', a: 'gabriel garcia marquez', alias: ['garcia marquez', 'gabriel garcia'], hint: 'Colombiano, premio Nobel' },
  { q: '¿Cuál es el elemento químico con símbolo Au?', a: 'oro', hint: 'Brilla mucho' },
  { q: '¿En qué país se originó el sushi?', a: 'japon', hint: 'Asia oriental' },
  { q: '¿Cuál es el océano más grande?', a: 'pacifico', alias: ['el pacifico'], hint: 'Frente a México' },
  { q: '¿Cuántos lados tiene un hexágono?', a: '6', alias: ['seis'], hint: 'Panales de abeja' },
  { q: '¿Cuántos colores tiene el arcoíris tradicionalmente?', a: '7', alias: ['siete'], hint: 'ROYGBIV' },
  { q: '¿Cuál es el metal precioso más caro del mundo (común)?', a: 'rodio', hint: 'Se usa en catalizadores' },
  { q: '¿Quién pintó la Mona Lisa?', a: 'leonardo da vinci', alias: ['da vinci', 'leonardo'], hint: 'También dibujó al hombre de Vitruvio' },
  { q: '¿Cuál es la capital de Japón?', a: 'tokio', hint: 'La ciudad más poblada del mundo' },
  { q: '¿Qué animal es el mamífero más grande?', a: 'ballena azul', alias: ['la ballena azul'], hint: 'Vive en el mar' },
  { q: '¿Cuánto es 12 x 12?', a: '144', alias: ['ciento cuarenta y cuatro'], hint: 'Una docena al cuadrado' },
  { q: '¿Cómo se llama el proceso en el que las plantas producen oxígeno?', a: 'fotosintesis', hint: 'Usa la luz del sol' },
  { q: '¿Cuál es el país más grande del mundo?', a: 'rusia', hint: 'Tiene 11 zonas horarias' },
  { q: '¿Qué instrumento tiene 88 teclas?', a: 'piano', alias: ['el piano'], hint: 'Blancas y negras' },
  { q: '¿Cuántos huesos tiene el cuerpo humano adulto?', a: '206', hint: 'Doscientos algo' },
  { q: '¿Cuál es el idioma más hablado del mundo (nativo)?', a: 'mandarin', alias: ['chino mandarin', 'chino'], hint: 'Se habla en China' },
  { q: '¿Qué vitamina produce la piel con el sol?', a: 'd', alias: ['vitamina d'], hint: 'Una sola letra' },
  { q: '¿Cuál es la montaña más alta del mundo?', a: 'everest', alias: ['el everest', 'monte everest'], hint: 'En el Himalaya' },
  { q: '¿Cuántas patas tiene una araña?', a: '8', alias: ['ocho'], hint: 'Dos más que un insecto' },
  { q: '¿Cuál es el metal que se encuentra en la hemoglobina?', a: 'hierro', hint: 'Su símbolo es Fe' },
  { q: '¿Qué país tiene forma de bota?', a: 'italia', hint: 'Está en Europa' },
  { q: '¿Cuál es el animal terrestre más rápido?', a: 'guepardo', alias: ['chita', 'cheetah'], hint: 'Felino manchado' },
  { q: '¿Cuál es el componente principal del sol?', a: 'hidrogeno', hint: 'El elemento más ligero' },
  { q: '¿Cuántos segundos tiene una hora?', a: '3600', alias: ['3,600'], hint: '60 x 60' },
  { q: '¿Qué significa "ZYKRON"?', a: 'nada', alias: ['no significa nada', 'nada'], hint: 'Es el nombre del bot 😎' },
  { q: '¿Quién creó ZYKRON?', a: 'chikitin', hint: 'El dueño del bot' }
];

/* ─────────────────── Horóscopo ─────────────────── */

export const signos = {
  aries: { emoji: '♈', rango: '21 mar - 19 abr' },
  tauro: { emoji: '♉', rango: '20 abr - 20 may' },
  geminis: { emoji: '♊', rango: '21 may - 20 jun' },
  cancer: { emoji: '♋', rango: '21 jun - 22 jul' },
  leo: { emoji: '♌', rango: '23 jul - 22 ago' },
  virgo: { emoji: '♍', rango: '23 ago - 22 sep' },
  libra: { emoji: '♎', rango: '23 sep - 22 oct' },
  escorpio: { emoji: '♏', rango: '23 oct - 21 nov' },
  sagitario: { emoji: '♐', rango: '22 nov - 21 dic' },
  capricornio: { emoji: '♑', rango: '22 dic - 19 ene' },
  acuario: { emoji: '♒', rango: '20 ene - 18 feb' },
  piscis: { emoji: '♓', rango: '19 feb - 20 mar' }
};

export const predicciones = [
  'Tu día brillará con energía positiva. ☀️',
  'Cuidado con las decisiones impulsivas hoy. 🎯',
  'Una persona inesperada te sorprenderá gratamente. 🎁',
  'Es un buen día para escribirle a esa persona. 💌',
  'Tu paciencia será puesta a prueba. 🧘',
  'El esfuerzo de esta semana traerá frutos pronto. 🌱',
  'Algo que perdiste podría regresar de otra forma. 🔄',
  'Buena suerte en el dinero… pero no lo apuestes todo. 💰',
  'Tu creatividad está en su punto más alto. 🎨',
  'Deja de dudar: confía más en ti. 💪',
  'Una conversación pendiente se resolverá. 💬',
  'Hoy es un gran día para empezar algo nuevo. 🚀'
];

export const numerosSuerte = () => Array.from({ length: 6 }, () => Math.floor(Math.random() * 45) + 1);

/* ─────────────────── Juegos ─────────────────── */

export const respuestas8ball = [
  '🎱 Sí, sin duda.',
  '🎱 Definitivamente sí.',
  '🎱 Las señales dicen que sí.',
  '🎱 Muy probablemente.',
  '🎱 No cuentes con eso.',
  '🎱 Mi respuesta es no.',
  '🎱 Pregúntame más tarde.',
  '🎱 Concentración y vuelve a preguntar.',
  '🎱 No puedo predecirlo ahora.',
  '🎱 El futuro es incierto… pero huele bien.',
  '🎱 No tengo idea, pero suena divertido.',
  '🎱 Sí, pero con precaución.',
  '🎱 Mejor no lo hagas.',
  '🎱 Ese plan es una mala idea… pero hazlo igual. 😏'
];

export const tragamonedas = ['🍒', '🍋', '🍇', '⭐', '🔔', '💎', '👑', '🍀'];

export const palosPpt = { piedra: '🪨', papel: '📄', tijera: '✂️', tijeras: '✂️' };

export function resultadoPpt(jugador, bot) {
  const norm = s => s === 'tijeras' ? 'tijera' : s;
  const j = norm(jugador), b = norm(bot);
  if (j === b) return 'empate';
  if ((j === 'piedra' && b === 'tijera') || (j === 'papel' && b === 'piedra') || (j === 'tijera' && b === 'papel')) return 'ganaste';
  return 'perdiste';
}

/* ─────────────────── Palabras ─────────────────── */

export const palabrasOrdenar = [
  'zykron', 'whatsapp', 'telefono', 'elefante', 'montaña', 'estrella',
  'computadora', 'chocolate', 'mariposa', 'galaxia', 'universo', 'cangrejo',
  'biblioteca', 'dinosaurio', 'paraguas', 'sandia', 'murcielago', 'zancudo'
];

export const trabalenguas = [
  'Tres tristes tigres tragaban trigo en un trigal.',
  'Pablito clavó un clavito, ¿qué clavito clavó Pablito?',
  'El perro de San Roque no tiene rabo porque Ramón Ramírez se lo ha cortado.',
  'Como poco coco como, poco coco compro.',
  'Erre con erre, guitarra; erre con erre, barril.',
  'El cielo está enladrillado, ¿quién lo desenladrillará?'
];

/* ─────────────────── Trabalenguas / trabalenguas fin ─────────────────── */

export const nombresBot = ['ZYKRON', 'ZYKRON', 'ZYKRON'];
export const frasesSuerte = [
  'La suerte te está buscando… y no se esconde bien. 🍀',
  'Hoy es un día de suerte para ti. 🌟',
  'La suerte llega a quienes la buscan. 🔍',
  'No necesitas suerte: tienes talento. 💪',
  'Algo bueno pasará en las próximas 24 horas. ⏳'
];

/* ─────────────────── Utilidades ─────────────────── */

export const getChiste = () => pick(chistes);
export const getReto = () => pick(retos);
export const getVerdad = () => pick(verdades);
export const getPirobo = () => pick(piropos);
export const getConsejo = () => pick(consejos);
export const getReflexion = () => pick(reflexiones);
export const getCuriosidad = () => pick(verdadesCuriosas);
export const getPrediccion = () => pick(predicciones);
export const getFraseSuerte = () => pick(frasesSuerte);
export const getTrivia = () => pick(trivia);

/** Pregunta de trivia aleatoria sin exponer la respuesta. */
export function triviaQuestion() {
  const t = pick(trivia);
  return { ...t, id: Math.random().toString(36).slice(2) };
}

/** Normaliza respuestas para comparar (minúsculas, sin acentos). */
export function normalizeAnswer(s) {
  return String(s || '')
    .toLowerCase().trim()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^(el|la|los|las)\s+/, '')
    .replace(/[¿?¡!.,]/g, '')
    .replace(/\s+/g, ' ');
}

export function checkTrivia(t, answer) {
  const a = normalizeAnswer(answer);
  const correct = normalizeAnswer(t.a);
  if (a === correct) return true;
  return (t.alias || []).some(x => normalizeAnswer(x) === a);
}

/* ─────────────────── Frases de porcentaje (juegos) ─────────────────── */

export const frasesPct = {
  amor: ['💘 Ese amor es puro fuego.', '💔 Mejor como amigos… o no.', '💖 Hay química de verdad.', '❤️‍🔥 ¡Boda ya!', '🫶 El cariño está creciendo.'],
  iq: ['🧠 Nivel genio.', '🧠 Promedio con gracia.', '🧠 Ese cerebro anda en modo ahorro.', '🤓 Se nota el esfuerzo.', '🚀 Cerebro de cohete.'],
  gay: ['🌈 Un poquito, nada más.', '🌈 Algo se nota.', '🌈 Bastante, la verdad.', '🌈 100% orgulloso.', '🌈 Ni se nota.'],
  suerte: ['🍀 Hoy no es tu día.', '🍀 Algo de suerte hay.', '🍀 Estás bendecido.', '🍀 Compra un billete de lotería.']
};
