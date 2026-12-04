<div align="center">

<img src="assets/menu-banner.jpg" alt="ZYKRON BOT" width="640">

# 👑 ZYKRON BOT

**Bot de WhatsApp multifunción con 249 comandos funcionales**
Creado por **Chikitin** · Corre en **Termux (Android)** y en **PC (Windows / Linux / macOS)**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-3c873a?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![Baileys](https://img.shields.io/badge/Baileys-6.7-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://github.com/WhiskeySockets/Baileys)
[![Termux](https://img.shields.io/badge/Termux-Android-000000?style=for-the-badge&logo=android&logoColor=white)](https://termux.dev)
[![Licencia](https://img.shields.io/badge/Licencia-MIT-7b2ff7?style=for-the-badge)](LICENSE)

</div>

---

## ⚡ Instalación en 2 pasos

### 📱 Termux (Android)

```bash
pkg update -y && pkg install -y git nodejs-lts ffmpeg
git clone https://github.com/karmaoriginal/ZYKRON
cd ZYKRON
bash install.sh
npm start
```

> `ffmpeg` es opcional, pero activa los stickers animados, la conversión a MP3/MP4 y los GIF.
> Si no tienes ffmpeg, todo lo demás sigue funcionando.

> 🧩 **npm 12+ y el error `EALLOWGIT`**: las versiones nuevas de npm bloquean las
> dependencias que vienen de git (Baileys usa `libsignal` desde git). El proyecto
> ya trae un `.npmrc` con `allow-git=all`, así que `bash install.sh` funciona solo.
> Si instalas a mano, usa **`npm install --allow-git=all`**.

### 💻 PC (Windows / Linux / macOS)

```bash
# 1) Instala Node.js 18+ desde https://nodejs.org
# 2) Descarga o clona el proyecto y entra a la carpeta
npm install --allow-git=all
npm start
```

En **Windows** también puedes dar doble clic a `install.bat`.

### 🔑 Vincular tu WhatsApp (código de 8 dígitos, sin QR)

Al ejecutar `npm start`, si todavía no hay sesión el bot **te pide tu número** y
te muestra un **código de 8 dígitos**:

```bash
npm start
# 📱 Número: 5216671234567      ← código de país + número, sin + ni espacios
#
#      🔑  CÓDIGO DE VINCULACIÓN
#            ABCD-1234
```

1. Abre WhatsApp en tu teléfono
2. **Ajustes → Dispositivos vinculados**
3. **Vincular un dispositivo → Vincular con número de teléfono**
4. Escribe el código (sin guiones)

> El número se guarda, así que **solo lo pregunta una vez**. También puedes
> pasarlo directamente:
> ```bash
> npm start -- --phone 5216671234567
> ```
>
> El código caduca en ~60 s: si no lo usas, el bot genera otro automáticamente.
> Si ya tienes el bot corriendo y necesitas vincular de nuevo: `npm run reset`
> (ver [Resetear la sesión](#-resetear-la-sesión-cuándo-y-cómo)).

---

## 🎨 El menú

El menú **siempre** incluye el logo del bot (`assets/zykron.png`), el **nombre del bot** y el **nombre del creador (Chikitin)**.

- `npm run menu` → vista previa del menú en la terminal
- `node scripts/make-banner.js` → regenera la portada `assets/menu-banner.jpg`

Escribe `.menu` en WhatsApp para recibirlo:

```
╭──────────────────────────────╮
│   👑 *ZYKRON* · Bot de WhatsApp
│   👑 Creador: *Chikitin*
╰──────────────────────────────╯

Buenos días, *Chikitin* 👋
📅 Lunes, 30 de noviembre de 2026 · 🕐 09:40

│ 🧩 Comandos: *249*
│ 🔣 Prefijo: *.* ( + / # ! )
│ ⏱️ Activo: *3h 12m*
│ 🌐 Modo: 🌐 Público
...
```

La imagen va con un resumen y, para que **no se corte nada**, el listado completo llega en el mensaje siguiente.

---

## 🧩 Comandos (249 en total · 223 visibles)

| Categoría | Comandos |
|---|---|
| 🏠 **General** (15) | `soporte` `afk` `save` `get` `delnote` `menu` `categorias` `help` `ping` `uptime` `estado` `donar` `creador` `reporte` `reglas` |
| 📊 **Información** (8) | `wiki` `google` `diccionario` `receta` `github` `fecha` `quiensoy` `id` |
| 🎮 **Diversión** (23) | `chiste` `piropo` `reto` `verdad` `consejo` `reflexion` `sabias` `frasesuerte` `trabalenguas` `8ball` `dado` `volado` `ppt` `trivia` `slots` `ruleta` `ship` `iq` `gay` `porcentaje` `bromear` `top5` `adivinanza` |
| 💰 **Economía** (17) | `perfilmoney` `daily` `work` `balance` `depositar` `retirar` `pagar` `robar` `apostar` `ranking` `premio` `premium` `marry` `divorce` `casamiento` `minar` `pescar` |
| 🎨 **Stickers** (9) | `sticker` `take` `toimg` `attp` `stickerlogo` `qc` `brat` `setpack` `emojimix` |
| 🖼️ **Imagen** (18) | `perfil` `rank` `logo` `foto` `gimg` `blur` `espejo` `brillo` `tovideo` `audio` `attp2` `iapfp` `setpp` `setstatus` `setnombre` `sepiagris` `invertir` `meme` |
| 📥 **Descargas** (9) | `play` `ytmp4` `tiktok` `instagram` `facebook` `twitter` `spotify` `imgbb` `resize` |
| 🤖 **Inteligencia artificial** (14) | `ai` `reset` `img` `img2` `resumir` `traducir` `poema` `historia` `codigo` `explicar` `nombrar` `ocr` `describir` `setapi` |
| 🛠️ **Herramientas** (22) | `vcard` `ubicacion` `reaccionar` `recordatorios` `calc` `clima` `horoscopo` `codigoqr` `barcode` `peso` `moneda` `crypto` `contraseña` `uuid` `base64` `ip` `pais` `acortar` `recordatorio` `edad` `sorteo` `texto` |
| ✍️ **Texto** (19) | `reverse` `mayus` `minus` `titulo` `emojis` `contar` `fancy` `hash` `random` `mezclar` `ordenar` `lorem` `slug` `ascii` `morse` `binario` `vocales` `leet` `repetir` |
| 🔒 **Seguridad** (12) | `apodo` `delapodo` `ban` `unban` `addfiltro` `delfiltro` `filtros` `autoresponder` `delautoresponder` `antidelete` `autosticker` `modo` |
| 🛡️ **Admin / grupo** (35) | `kick` `add` `promote` `demote` `kickall` `grupo` `link` `revoke` `setname` `setdesc` `setrules` `mute` `unmute` `lock` `unlock` `tagall` `hidetag` `poll` `warn` `unwarn` `warns` `welcome` `goodbye` `antilink` `antispam` `advertir` `top` `grupos` `creategroup` `leave` `setppgroup` `apodos` `notas` `pin` `unpin` |
| 👑 **Owner** (28) | `postestado` `autoreact` `avisos` `reload` `plugins` `disable` `enable` `addowner` `delowner` `owners` `setprefix` `setcooldown` `backup` `resetdb` `setbio` `join` `broadcast` `logs` `stats` `clean` `restart` `reconectar` `sesion` `seguridad` `listagrupos` `dinero` `eval` `shell` |

> Además hay 26 comandos "ocultos" (aliases cortos y variantes) que no aparecen en el menú pero funcionan igual.

**Prefijos aceptados:** `.` `/` `#` `!` — y algunas palabras sin prefijo (`menu`, `hola`, `ping`, `help`…).

> 💡 `npm run menu` o `.menu <categoría>` para verlo todo, `.help <comando>` para el detalle de cualquiera.

---

## 🎯 Ejemplos rápidos

```
.sticker            → responde a una foto o video
.take Mi Pack | Yo → renombra el pack de un sticker
.toimg              → sticker a imagen
.qc                 → sticker de cita
.brat hola mundo    → sticker estilo brat
.attp ZYKRON        → sticker de texto neón
.play Bad Bunny     → audio de YouTube
.tiktok <link>      → video sin marca de agua
.ai ¿qué es un agujero negro?
.img gato astronauta cyberpunk
.trivia             → gana 25 monedas
.slots 50           → tragamonedas
.ship @Juan @Ana    → compatibilidad
.rank               → tarjeta gráfica de tu nivel
.perfil             → tu tarjeta con foto y monedas
.clima Monterrey
.qr https://wa.me
.calc (15+5)*3
.meme cuando | terminas todo
.welcome ¡Hola {user}! Bienvenido a {group}
.tagall Reunión a las 8
.antilink on
.recordatorio 10 min Tomar agua
.afk Estudiando
```

---

## ⚙️ Configuración

Todo se ajusta en **`config.js`** (sin tocar comandos):

```js
export const bot = {
  name: 'ZYKRON',
  creator: 'Chikitin',
  version: '1.0.0'
};

export const prefixes = ['.', '/', '#', '!'];

export const owners = ['5216671234567'];   // números con permisos totales
```

También puedes configurar desde WhatsApp (siendo owner):

| Comando | Para qué |
|---|---|
| `.setprefix !` | cambia el prefijo |
| `.modo publico` / `.modo privado` | quién puede usar el bot |
| `.setnombre NuevoNombre` | cambia el nombre visible del bot |
| `.addowner @usuario` | da permisos de dueño |
| `.setapi groq gsk_xxx` | conecta una IA (Groq, Google, OpenRouter, Ollama…) |
| `.setcooldown 3` | segundos entre comandos |
| `.autosticker on` | convierte fotos en stickers automáticamente |
| `.antidelete on` | recupera mensajes borrados en grupos |

Asistente interactivo: `npm run setup`

---

## 👥 El bot es para un GRUPO (la forma más segura de usarlo)

Un bot en un grupo **casi no tiene riesgo**: solo habla donde lo invitaron y la
gente puede verlo funcionar antes de usarlo. Los privados de desconocidos y las
difusiones son lo que hace que WhatsApp restrinja cuentas, y eso aquí no ocurre.

### 1. Vincula y activa el modo grupo

```bash
npm start          # vinculación con código de 8 dígitos
```

Ya dentro del grupo (o por privado con el bot):

```
.modo privado          # solo dueño y admins del grupo pueden usar comandos
.seguridad grupo on    # 🎯 el escudo completo para uso en grupo
```

`solo` con estar en el grupo el bot ya está protegido; el modo grupo añade:

| Ajuste | Qué hace |
|---|---|
| 👥 **Ignora privados de desconocidos** | quien no le haya escrito antes por privado no recibe nada |
| 🙊 **No habla primero en grupos nuevos** | durante los 2 primeros días solo responde |
| 🔒 **Nivel estricto** | 20 mensajes/minuto, 15 chats/hora |
| 🚫 **Difusiones, estados, crear grupos, invitaciones** | bloqueados |
| 📣 **Máx 50 menciones** | `tagall`/`hidetag` no pueden mencionar a 500 personas |
| 👋 **Máx 8 bienvenidas/hora** | si añaden 40 miembros de golpe, el bot no manda 40 mensajes |
| 😴 **Silencio solo en privados** | en el grupo sí responde de madrugada (ahí no parece un bot insistiendo) |
| 🔍 **Nunca escribe a números sin WhatsApp** | antes de dar la bienvenida comprueba que existan |

### 2. Lo primero que debes hacer en el grupo

```
.miid              # te da el ID del grupo y el enlace de invitación
```

Copia ese enlace y guárdalo: es tu grupo «oficial». Si algún día te restringen
el número, el bot puede volver al mismo grupo sin que nadie tenga que invitarlo
otra vez.

### 3. Recomendado para grupos grandes

```
.antilink on          # borra enlaces de desconocidos (evita spam y reportes)
.antispam on          # ya viene activo
.welcome on           # bienvenidas con tarjeta (limitadas a 8/hora)
.warnmax 3            # 3 advertencias y expulsa
.setcooldown 3        # 3 s entre comandos por usuario
```

### 4. Cosas que NO debes hacer en un grupo

| ❌ No hagas | Por qué |
|---|---|
| `broadcast` a varios grupos | es exactamente «mensajería masiva» (viene bloqueado) |
| `tagall` cada rato | mencionar a 200 personas repite el patrón de spam (tope: 50) |
| `kickall` | expulsar en masa genera reportes (tope: 10 por comando) |
| Poner el bot en 20 grupos el primer día | el tope es **10 chats nuevos/día** y grupos nuevos incluidos |
| Dejar abierto el privado (`modo publico`) | el bot contestaría a desconocidos |

### 5. Ver que todo está bien

```bash
npm run estado     # número, sesión, modo escudo, silencio
```

y en el grupo:

```
.seguridad         # el escudo completo, con lo que se ha bloqueado y por qué
```

### Variables de entorno (opcional)

```bash
ZYKRON_METHOD=code          # qr | code
ZYKRON_PHONE=5216671234567  # para el código de 8 dígitos
ZYKRON_OWNERS=5216671234567,5216670000000
ZYKRON_AI_KEY=...           # clave de IA
ZYKRON_AI_URL=https://api.groq.com/openai/v1/chat/completions
ZYKRON_AI_MODEL=llama-3.1-8b-instant
ZYKRON_DEBUG=1              # logs detallados
```

### IA sin claves

El bot funciona **sin configurar nada**: usa un motor gratuito (Pollinations).
Si quieres respuestas más rápidas y con memoria, conecta una clave gratuita:

1. Crea una clave en [Groq](https://console.groq.com) (gratis)
2. En WhatsApp: `.setapi groq gsk_tu_clave`
3. Prueba con `.ai hola`

---

## 🆕 Funciones nuevas incluidas

| Función | Dónde |
|---|---|
| 🎴 **Tarjetas gráficas generadas en el propio bot** (bienvenida, perfil, rank, memes, logos) — sin ImageMagick ni librerías nativas | `lib/canvas.js` + WebAssembly |
| 🧠 **IA con memoria por chat** | `.ai`, `.reset` |
| 🎨 **Stickers con metadatos de pack** personalizables | `.sticker`, `.take`, `.setpack` |
| 🏓 **Edición de mensajes** para "cargando…" → resultado | `lib/messages.js` |
| 🔔 **Sistema de listeners**: filtros, autorespuestas, antiflood, auto-reacción | `plugins/listeners.js` |
| 🕵️ **Anti-borrado** y **anti-enlace** por grupo | `database` + `lib/client.js` |
| 🎯 **Sugerencia de comandos** (distancia de Levenshtein) | `lib/client.js` |
| 🧩 **Carga automática de plugins** + recarga en caliente | `lib/plugins.js`, `.reload` |
| 🛡️ **Escudo anti-restricción en 16 capas** (límites, silencio nocturno, difusiones bloqueadas, números inexistentes, confianza del dueño) | `lib/shield.js`, `.seguridad` |
| 🩺 **Diagnóstico automático** | `npm run doctor` |
| 🧪 **Suite de pruebas completa** (224 comandos + 31 de red + 30 unitarias) con WhatsApp simulado, sin teléfono | `npm test` |
| 💾 **Base de datos JSON con respaldo automático** y copias | `lib/database.js`, `.backup` |

---

## 🏷️ «Tu nombre de empresa no cumple nuestras normas» (WhatsApp Business)

Si al crear el **perfil de WhatsApp Business** te sale ese aviso, no es un error
tuyo ni un paso que falte: WhatsApp **revisa el nombre** con reglas estrictas.
Suele aparecer justo después de una restricción, porque la cuenta queda en
revisión.

**No hace falta que crees un perfil de empresa para usar el bot**: un dispositivo
vinculado funciona igual con una cuenta normal.

### Por qué lo rechaza

| Regla de WhatsApp | Ejemplo que falla |
|---|---|
| No puede ser **solo una marca registrada ajena**, un nombre genérico ni una sigla sin significado | `ZYKRON` (sigla inventada, sin relación con un negocio verificable) |
| Debe corresponder a un **negocio real y verificable** | no hay empresa, web ni redes con ese nombre |
| No puede incluir **«bot», «oficial», «soporte», «WhatsApp», «API», «test»** | `ZYKRON Bot`, `ZYKRON Oficial` |
| No puede ser **solo el nombre de WhatsApp** o imitarlo | `WhatsApp ZYKRON`, `ZYKRON WA` |
| No puede describir el **producto o el servicio** en vez del negocio | `Ventas de stickers` |
| Debe ser el nombre **con el que tus clientes te conocen** | ningún cliente conoce «ZYKRON» |
| Letras repetidas raras, todo mayúsculas o caracteres especiales | `ZYKRON!!!!`, `ZY-KRON`, `ZYKR0N` |

### Qué escribir (ejemplos que sí pasan)

Usa un nombre **de negocio real**, aunque sea pequeño y casero:

```
Stickers Chikitin          ✅  nombre propio + actividad
Servicio Técnico Obregón   ✅  negocio local identificable
Papelería El Zorro         ✅  nombre comercial concreto
```

Evita: `ZYKRON`, `ZYKRON Bot`, `ZYKRON Oficial`, `Bot de Stickers`, `Mi Bot`.

> 💡 Si no tienes un negocio que registrar, **no crees el perfil Business**.
> El bot no lo necesita, y una cuenta personal con el dispositivo vinculado es
> menos sospechosa para WhatsApp que un perfil de empresa a medio configurar.

### Qué NO hacer mientras la cuenta esté restringida

- No intentes crear el perfil varios días seguidos ni pruebes diez nombres: cada
  intento cuenta y puede alargar la restricción.
- No cambies el número ni crees otra cuenta para «probar».
- Primero espera a que desaparezca el aviso de restricción (sección siguiente) y,
  si de verdad necesitas el perfil Business, regístralo **después** con un nombre
  de negocio real.

---

## 🚫 «Tu cuenta está restringida» — cómo recuperarla y no repetirlo

Ese aviso de WhatsApp (*«Es posible que la actividad reciente de tu cuenta sea un
indicio de spam, mensajes automáticos o mensajería masiva»*) **no es un baneo**:
es una restricción temporal (suele ir de horas a un par de días). Puedes seguir
respondiendo en chats y grupos existentes, pero no iniciar chats nuevos.

### Qué hacer ahora

> **Si la app te muestra la cuenta con un contador** («Tu cuenta está restringida
> en este momento… 5:59:15»), el bot lo detecta solo: deja de reintentar la
> conexión, espera 15 min (y luego 30, 45… hasta 1 h) y **conserva tu sesión**.
> Comprueba el tiempo restante con:
> ```bash
> npm run estado
> ```
> Cuando WhatsApp quite el aviso, no hace falta hacer nada: el bot se conecta
> solo. Si ya te lo quitaron y no quieres esperar al temporizador:
> `ZYKRON_FORCE=1 npm start`.
>
> ⚠ **No uses `npm run reset` mientras dure el aviso.** Borrar y volver a
> vincular gasta un cupo de dispositivos vinculados (WhatsApp permite hasta 4) y
> no adelanta nada, porque el bloqueo es de la *cuenta*, no de la sesión.

1. **Deja el bot en pausa de envíos** (ya se activa solo si WhatsApp responde
   `403`). Mientras dure:
   ```bash
   npm start          # o .seguridad auto off  dentro de WhatsApp
   ```
2. **Cierra el bot** si no lo necesitas mientras dura la restricción: cada
   intento de enviar a un chat nuevo alarga el castigo.
3. **No crees cuentas nuevas** para «probar»: eso lo empeora y puede ser baneo
   permanente del número.
4. Revisa en el teléfono: **WhatsApp → Ajustes → Cuenta → Centro de cuentas**
   (ahí aparece el estado y a veces un botón de apelación).
5. Cuando el aviso desaparezca, arranca en **modo privado** (viene así por
   defecto) y ve abriendo poco a poco.

### Por qué pasó (y qué cambió en el bot)

El escudo (**`lib/shield.js`**) bloquea por su cuenta cada una de las señales que
WhatsApp usa para detectar «spam / mensajería masiva»:

| Causa típica | Protección (activa de fábrica) |
|---|---|
| Responder a **desconocidos** (modo público desde el minuto 1) | 🔒 **Modo privado por defecto** + escudo *solo conocidos* |
| Muchos mensajes por minuto | 🛡️ **20/min** (5 al vincular, 12 en las primeras 48 h) |
| Envíos instantáneos en ráfaga | Pausa de **1,2 s** + variación aleatoria de hasta 0,4 s (4 s al vincular) |
| Escribir a **números que no existen** | 🔍 Se comprueba `onWhatsApp()` antes del primer mensaje: nunca escribe a un número inventado |
| Contactar a demasiados **números nuevos** | Máx **10 números nuevos/día** (los que ya te escribieron no cuentan) |
| Mismo mensaje repetido (spam detectable) | Máx **5 veces/hora** el mismo texto |
| **Difundir** (`broadcast`) a muchos chats | 🚫 **Bloqueado** hasta que escribas `.seguridad difusion on` |
| Publicar **estados/historias** automáticos | 🚫 **Bloqueado** (`.seguridad estados on`) |
| **Crear grupos** y añadir gente | 🚫 **Bloqueado** (`.seguridad grupos on`) |
| Aceptar **invitaciones** a grupos de desconocidos | 🚫 **Bloqueado** (`.seguridad invitaciones on`) |
| Mencionar a medio grupo (`tagall`/`hidetag`) | Máx **50 menciones** por mensaje |
| `kickall` expulsando a medio grupo | Máx **10** por comando, tandas de 3 con 2,5 s |
| Escribir **de madrugada** (2-6 AM) | 😴 **Horario de silencio 1:00–7:00** (hora de México) |
| Contestar llamadas con mensaje automático | 🚫 Desactivado: solo a chats que ya te escribieron |
| Mandar siempre al **segundo exacto** | Variación aleatoria en cada pausa |
| Insistir tras un aviso de WhatsApp | ⏸️ Espera larga 15→60 min y **conserva la sesión** |
| Mensajes al propio bot / auto-respuestas | Nunca responde a sus propios mensajes |

### Todo es ajustable: `.seguridad`

```
.seguridad                      ver el escudo completo (nivel, límites y acciones)
.seguridad estricto             nivel recomendado (20/min, 15 chats/h, 5 repetidos)
.seguridad normal               cuenta ya estable (40/min)
.seguridad relajado             cuenta con meses de uso (80/min)
.seguridad difusion on|off      permitir difusiones
.seguridad estados on|off       permitir estados/historias
.seguridad grupos on|off        permitir crear grupos
.seguridad invitaciones on|off  permitir aceptar invitaciones
.seguridad silencio 23 8        horario de silencio (o  silencio off)
.seguridad silencio off         desactivar el silencio nocturno
.seguridad max 30               límite de mensajes por minuto
.seguridad pausa 1500           milisegundos entre mensajes
.seguridad conocidos on|off     solo responder a quien ya te escribió
.seguridad nuevos 5             máximo de números nuevos por día (0 = sin tope)
.seguridad verificar on|off     comprobar que el número existe antes de escribir
.seguridad menciones 50         máximo de personas mencionadas de golpe
.seguridad kick 5               máximo de expulsiones por comando
.seguridad llamadas on|off      responder a las llamadas con un mensaje
.seguridad bloquear 521667…     ese número NUNCA recibirá mensajes
.seguridad confianza 521667…    ese número se salta límites y silencio
.seguridad auto off             pausar todos los envíos (tras un aviso de WhatsApp)
.seguridad auto on              reanudarlos
```

El **dueño del bot** (tu número) y los números de **confianza** nunca se quedan
sin respuesta: los límites existen para no molestar a WhatsApp, no para dejarte
incomunicado.

### Los 3 mandamientos para no volver a caer

1. **Empieza privado** (`.modo privado`, ya es el default) y ábrete solo cuando
   la cuenta lleve días estable.
2. **Que te escriban primero.** El escudo *solo conocidos* (`.seguridad
   conocidos on`) hace que el bot ignore a quien nunca le habló.
3. **Nada de masivos.** Difusiones y estados vienen **bloqueados**; si algún día
   los necesitas, actívalos, lánzalos de día y con pocos chats.

### Qué pasa cuando el escudo bloquea algo

No se pierde silencio: el bot lo dice en el chat (una vez, sin repetir):

```
🛡️ Envío bloqueado por seguridad
Límite de 20 mensajes/minuto alcanzado (protección anti-spam).
> Esto evita que WhatsApp restrinja la cuenta. Ajusta los límites con .seguridad
```

Y en consola solo aparece con `--debug` (antes llenaba la pantalla). Los envíos
**del dueño** y de los números de **confianza** nunca se bloquean.

### Si aun así te llega un aviso de WhatsApp

1. `.seguridad auto off` → el bot deja de enviar por completo.
2. Espera el contador de la app (ver la sección anterior). **No borres la sesión.**
3. Cuando se levante: `.seguridad estricto`, `.modo privado`, y `.seguridad auto on`
   cuando ya puedas escribir desde el teléfono con normalidad.

---

## 🔐 Conexión: los errores típicos de WhatsApp

### `Bad MAC` / «Failed to decrypt message with any known session»

Baileys intenta descifrar un mensaje, la clave de esa sesión no coincide y **ese
mensaje no se puede leer**. WhatsApp se da cuenta y lo reenvía, así que el bot
sigue funcionando. Es **normal** en un bot (mensajes de grupos, historial, cambios
de red o de dispositivo).

Desde esta versión esas trazas **casi no aparecen**:

- Se muestran **una sola vez** al terminar de sincronizar el historial, con un
  mensaje tranquilo (*«No es un problema: WhatsApp los reenvía solo»*).
- Luego, como mucho **cada 30 minutos** y solo si vuelve a ocurrir.
- Los totales siempre están en `.sesion`.
- Para no verlos nunca:

```bash
ZYKRON_QUIET=1 npm start          # Termux / Linux / macOS
set ZYKRON_QUIET=1 && npm start   # Windows (CMD)
```

Con `npm start -- --debug` sí se muestra el detalle crudo (para diagnosticar).

### `401 Stream Errored (conflict)`

«Conflicto» = **el mismo número conectado en dos lados**: el bot abierto dos
veces (Termux y la PC a la vez, o dos terminales) o el teléfono cerró la sesión
en *Dispositivos vinculados*.

- **Dos instancias:** cierra una. Solo puede haber un proceso por número.
- **Una sola instancia:** el bot **ya no borra tu sesión** por un 401 pasajero.
  Reintenta con espera creciente (5 s → 10 s → 15 s…) y solo pide un código nuevo si
  el 401 se repite 3 veces sin conectarse nunca.
- Estado en cualquier momento: `.sesion` · reintentar sin salir de Termux: `.reconectar`
- Si de verdad cerraste la sesión desde el teléfono:

```bash
npm run reset     # borra SOLO database/session (usuarios y monedas se conservan)
npm start         # pide un código nuevo
```

### `515` al vincular

Normal: WhatsApp pide reconectar justo después de vincular. El bot lo hace solo
en menos de un segundo.

---

## 🗑️ Resetear la sesión: cuándo y cómo

**El comando es `npm run reset`** (se ejecuta en la terminal de Termux, con el
bot **apagado**):

```bash
cd ~/ZYKRON
npm run reset            # pide confirmación: escribe s y Enter
npm start                # pide tu número y da un código nuevo de 8 dígitos
```

Sin preguntas (para scripts):

```bash
npm run reset -- --yes
```

| | |
|---|---|
| ✅ **Sí borra** | `database/session/` (la vinculación con WhatsApp) |
| ❌ **No borra** | usuarios, monedas, niveles, grupos, notas, configuración, `.seguridad` |
| ⏱️ Duración | segundos |

> ⚠️ **No confundas:** el comando de WhatsApp `.reset` es *otra cosa* — borra la
> memoria de la IA en ese chat. El de la sesión es siempre `npm run reset`, desde
> la terminal.

### Cuándo usarlo

- Cerraste la sesión desde el teléfono (**Dispositivos vinculados → Cerrar**).
- El bot sigue en `401` después de varias horas, con la cuenta **no** restringida.
- Cambiaste de número o de teléfono.
- Quieres empezar de cero y no te importa volver a escanear el código.

### Cuándo NO usarlo

| Situación | Por qué no |
|---|---|
| **Cuenta restringida** (aviso con contador en la app) | no levanta el bloqueo (es de la cuenta, no del archivo) y **gasta un cupo** de dispositivos; el propio `npm run reset` te avisa y se detiene |
| Error `401` con la sesión recién creada | es el patrón de restricción: el bot ya espera solo |
| Simplemente no responde | revisa antes `npm run estado`, `.sesion` o `npm run doctor` |
| Ya tienes 4 dispositivos vinculados | WhatsApp no deja vincular otro hasta que cierres uno |

Si estás en el caso de la restricción y aun así quieres forzarlo, el script
obedece: `npm run reset -- --yes`.

---

## 🔄 Actualizar el bot (Termux y PC)

Cuando hay una versión nueva, **no borres nada**: hay un comando que se encarga.

```bash
cd ~/ZYKRON          # entra a la carpeta del bot
npm run update       # actualiza (te pide confirmación si tienes cambios)
npm start            # vuelve a arrancar
```

`npm run update` hace todo esto:

| Paso | Qué hace |
|---|---|
| 1 | Busca novedades en GitHub y te dice **cuántos commits** hay |
| 2 | Guarda una copia de `database/db.json` y de `database/session` en `database/backups/update-FECHA` |
| 3 | Descarga los cambios (si tenías archivos editados, los guarda en `git stash`) |
| 4 | Instala dependencias nuevas con `--allow-git=all` |
| 5 | Verifica que todos los comandos carguen |

**Nunca borra** tus usuarios, monedas, grupos, notas ni la sesión de WhatsApp.

### Opciones

```bash
npm run update -- --check   # solo mirar si hay novedades, sin cambiar nada
npm run update -- --yes     # sin preguntar
bash update.sh              # alternativa de emergencia (sin node)
bash update.sh --force      # descarta cambios locales (conserva database/)
```

### Si `git pull` falla con «Your local changes… would be overwritten»

Pasa casi siempre por **`package-lock.json`**: npm lo reescribe al instalar y
luego git se niega a actualizar. **No necesitas guardar ese archivo** (se
regenera solo). El actualizador ya lo resuelve por ti:

```bash
bash update.sh          # funciona aunque npm run update aún no exista
```

Y si quieres hacerlo a mano:

```bash
git checkout -- package-lock.json   # descarta el lock modificado
git pull
npm install --allow-git=all
```

### Si algo sale mal

```bash
git stash list          # ver tus cambios guardados por la actualización
bash update.sh --force  # deja el código como en GitHub (conserva database/)
npm run doctor          # saber qué falta
```

> ⚠️ **No uses `git pull` con el bot corriendo**: primero `Ctrl+C`, luego
> actualizas y vuelves a arrancar. Si el bot se está reiniciando mientras cambian
> los archivos, un plugin puede quedar a medias.

### ¿Descargaste el ZIP en vez de clonar?

Sin la carpeta `.git` no se puede actualizar con un comando. Lo más limpio:

```bash
cd ~
git clone https://github.com/karmaoriginal/ZYKRON ZYKRON-nuevo
cp -r ZYKRON/database ZYKRON-nuevo/       # conserva tus datos y la sesión
rm -rf ZYKRON && mv ZYKRON-nuevo ZYKRON
cd ZYKRON && npm install --allow-git=all && npm start
```

---

## 🩺 Solución de problemas

| Problema | Solución |
|---|---|
| **No aparece el código** | Arranca con `npm start -- --phone TU_NUMERO` (código de país, sin `+`) |
| **Se desconecta solo** | Termux: `termux-wake-lock` y desactiva la optimización de batería para Termux |
| **`npm error code EALLOWGIT`** | npm 12+ bloquea las dependencias git. Usa `npm install --allow-git=all` (el `.npmrc` del proyecto ya lo activa) |
| **`npm install` falla por SSL** | `npm install --allow-git=all --strict-ssl=false` |
| **«Tu cuenta está restringida»** | Restricción temporal: pausa el bot, no insistas, y vuelve en modo privado (ver arriba) |
| **«Tu nombre de empresa no cumple nuestras normas»** | Perfil Business con un nombre no verificable (`ZYKRON`): usa un negocio real o no crees el perfil, el bot no lo necesita |
| **Sale `Bad MAC` / «mensajes sin descifrar»** | Normal, no rompe nada (ver arriba) · silenciarlo: `ZYKRON_QUIET=1 npm start` |
| **El bot no responde a desconocidos** | Es el escudo *solo conocidos*, a propósito: evita restricciones |
| **`401 … (conflict)`** | Otra instancia con el mismo número, o sesión cerrada desde el teléfono |
| **"Sesión cerrada"** | `npm run reset` (no borra usuarios ni monedas) y vuelve a iniciar |
| **Un comando falla** | Ejecuta `npm run doctor` y revisa los ✖ |
| **¿Cómo actualizo?** | `npm run update` (ver arriba) — conserva tus datos |
| **No salen stickers animados** | Instala ffmpeg: `pkg install ffmpeg` |
| **Las descargas de redes no funcionan** | Cambian seguido; prueba otro enlace o actualiza el bot |
| **Ya no responde a comandos de grupo** | Necesito ser **admin** del grupo (`.promote @bot`) |
| **Menú enorme** | Usa `.menu <categoría>` para ver solo una sección |

Logs en vivo: `npm start -- --debug` · Últimos eventos: `.logs` (owner)

---

## 🗂️ Estructura del proyecto

```
ZYKRON/
├── index.js              # arranque y reconexión
├── config.js             # ⚙️ nombre, creador, prefijos, owners
├── lib/
│   ├── client.js         # conexión, eventos y ejecución de comandos
│   ├── plugins.js        # carga automática de /plugins
│   ├── messages.js       # envío, botones, encuestas, ediciones
│   ├── menu.js           # menú, ayuda e imagen del menú
│   ├── media.js          # stickers WebP, descargas, ffmpeg
│   ├── canvas.js         # dibujo de tarjetas, fuentes, degradados
│   ├── database.js       # base de datos JSON con respaldo
│   ├── ai.js             # IA (OpenAI-compatible + gratis)
│   ├── search.js         # Wikipedia, clima, cripto, QR, GitHub…
│   ├── ytdl.js           # YouTube sin API keys
│   ├── content.js        # chistes, trivia, retos, horóscopo…
│   ├── target.js         # menciones / citas / números
│   ├── logger.js         # logs con color
│   └── utils.js          # fechas, texto, HTTP, JIDs
├── plugins/              # ✨ tus comandos (un archivo = una categoría)
│   ├── general.js  admin.js   stickers.js  image.js
│   ├── descargas.js ia.js     tools.js     fun.js
│   ├── economy.js  security.js text.js     owner.js
│   ├── info.js     extra.js    listeners.js
├── assets/
│   ├── zykron.png        # logo oficial (menú)
│   └── menu-banner.jpg   # portada generada
├── scripts/              # instalar, doctor, setup, banner, reset
├── test/                 # pruebas automáticas (WhatsApp simulado, sin teléfono)
└── database/             # sesión + datos (no se sube a git)
```

---

## 🧑‍💻 Crear tu propio comando

Crea `plugins/miscomandos.js`:

```js
export default [
  {
    name: 'saludo',
    alias: ['hi', 'hola'],
    category: 'general',
    description: 'Saluda con el nombre del usuario',
    usage: 'saludo [nombre]',
    examples: ['saludo Chikitin'],
    cooldown: 3,
    execute: async (ctx) => {
      const nombre = ctx.text || ctx.pushName || 'amigo';
      await ctx.reply(`👋 ¡Hola *${nombre}*!\n> ${ctx.bot.emoji} ${ctx.bot.name}`);
      await ctx.react('👑');
    }
  },
  {
    name: 'soloowner',
    owner: true,          // solo dueños
    category: 'owner',
    description: 'Comando exclusivo del dueño',
    execute: async (ctx) => ctx.reply('👑 Hola jefe.')
  }
];
```

Guarda y escribe `.reload` en WhatsApp. **No hay que reiniciar.**

### El objeto `ctx` (lo que recibes)

| Campo | Descripción |
|---|---|
| `ctx.chat` / `ctx.sender` | JID del chat y del autor |
| `ctx.text` | texto después del comando |
| `ctx.args` | array de argumentos |
| `ctx.isGroup` `ctx.isOwner` `ctx.isAdmin` `ctx.isBotAdmin` | permisos |
| `ctx.quoted` / `ctx.quotedText` | mensaje citado |
| `ctx.mentions` | usuarios mencionados |
| `ctx.reply(texto)` | responde citando |
| `ctx.send(contenido)` | envía cualquier cosa |
| `ctx.download()` | descarga el medio del mensaje |
| `ctx.react('🔥')` / `ctx.edit(key, txt)` | reacciona / edita |
| `ctx.db` | base de datos (`db.user(jid)`, `db.group(jid)`, `db.get('x.y')`) |

En `/lib/messages.js` tienes `sendImage`, `sendSticker`, `sendPoll`, `sendButtons`, `sendCard`, `sendList`…

---

## 🧪 Pruebas

```bash
npm test          # ejecuta todos los comandos en un WhatsApp simulado
npm run doctor    # diagnóstico completo del entorno
npm run menu      # vista previa del menú
npm run reset     # borra la sesión y pide un código nuevo
npm run update    # trae la última versión de GitHub conservando tus datos
```

Resultado esperado:

```
✅ OK (266)   🌐 REQUIEREN RED (31)   ⏭️ OMITIDOS (4)
🎉 TODAS LAS PRUEBAS PASARON
```

Incluye pruebas de conexión simuladas (401 conflicto, 440 otra instancia,
515 restart, espera por restricción) que comprueban que el bot no borra tu sesión
por un error pasajero, pruebas del escudo anti-restricción (niveles, límites,
texto repetido, silencio nocturno, números nuevos por día, listas de bloqueo y
confianza, difusiones bloqueadas) y del flujo de vinculación por código (que
nunca se imprima un QR).

🩺 `.sesion` (owner) muestra la sesión y los mensajes perdidos: eso es lo que
significan los `Bad MAC` del log.

Los comandos que dependen de internet se marcan aparte porque en el entorno de prueba no hay red; en tu teléfono o PC funcionan.

---

## 📌 Notas importantes

- **Usa una cuenta secundaria**, no tu número personal principal.
- WhatsApp puede limitar cuentas con mucho envío automatizado: el escudo
  (`.seguridad`) ya bloquea difusiones, estados, números inexistentes y envíos de
  madrugada; **no lo desactives** si la cuenta es nueva.
- El bot **no lee chats ajenos**: solo responde a lo que el dueño puede ver con ese dispositivo vinculado.
- Las APIs de descargas (TikTok, Instagram…) cambian con frecuencia. Si una falla, prueba otro enlace.
- `database/` contiene tu sesión: **nunca la compartas ni la subas a un repo público**.

---

<div align="center">

### 👑 ZYKRON · creado por Chikitin

*Hecho con Node.js + Baileys · MIT License*

⭐ Si te sirve, dale estrella al repo

</div>
