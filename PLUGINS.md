# 🧩 Guía para crear comandos en ZYKRON

Cada archivo dentro de `plugins/` exporta **uno o varios comandos**. Se cargan
solos al iniciar y puedes recargarlos en caliente con `.reload` sin reiniciar.

---

## 1. Comando mínimo

Crea `plugins/miscomandos.js`:

```js
export default {
  name: 'hola',                       // lo que se escribe: .hola
  category: 'general',                // categoría del menú
  description: 'Saluda al usuario',
  execute: async (ctx) => {
    await ctx.reply(`👋 ¡Hola *${ctx.pushName || 'amigo'}*!`);
  }
};
```

Guarda y escribe `.reload` en WhatsApp. Listo ✅

---

## 2. Todas las propiedades

| Propiedad | Tipo | Descripción |
|---|---|---|
| `name` | string | **Obligatorio.** Nombre del comando |
| `execute` | async function | **Obligatorio.** Recibe `ctx` |
| `alias` | string[] | Otros nombres |
| `category` | string | `general`, `admin`, `diversión`, `economia`, `stickers`, `imagen`, `descargas`, `ia`, `herramientas`, `texto`, `seguridad`, `info`, `owner` |
| `description` | string | Aparece en el menú y en `.help` |
| `usage` | string | Ejemplo de uso mostrado en `.help` |
| `examples` | string[] | Ejemplos concretos |
| `emoji` | string | Icono para el comando |
| `owner` | bool | Solo dueños del bot |
| `creator` | bool | Solo el creador (Chikitin) |
| `admin` | bool | Solo administradores del grupo |
| `group` | bool | Solo en grupos |
| `private` | bool | Solo en privado |
| `premium` | bool | Solo usuarios premium |
| `cooldown` | number | Segundos entre usos por usuario |
| `hidden` | bool | No aparece en el menú |
| `typing` | bool | `false` para no mostrar "escribiendo…" |

---

## 3. El objeto `ctx`

### Identidad y permisos
| Campo | Descripción |
|---|---|
| `ctx.chat` | JID del chat (`...@g.us` o `...@s.whatsapp.net`) |
| `ctx.sender` | JID de quien escribe |
| `ctx.pushName` | Nombre de WhatsApp |
| `ctx.isGroup` / `ctx.isPrivate` | Tipo de chat |
| `ctx.isOwner` | Es dueño del bot |
| `ctx.isAdmin` / `ctx.isBotAdmin` | Admin del grupo / el bot es admin |
| `ctx.isPremium` | Usuario premium |
| `ctx.group` / `ctx.user` | Registros de la base de datos |

### Texto y mensajes
| Campo | Descripción |
|---|---|
| `ctx.text` | Todo lo que va después del comando |
| `ctx.args` | Array de palabras |
| `ctx.type` | `imageMessage`, `videoMessage`, `audioMessage`, `conversation`… |
| `ctx.quoted` / `ctx.quotedText` / `ctx.quotedJid` | Mensaje citado |
| `ctx.mentions` | JIDs mencionados |
| `ctx.waMessage` | Mensaje original completo (Baileys) |

### Acciones
| Método | Qué hace |
|---|---|
| `ctx.reply(texto, { mentions })` | Responde citando |
| `ctx.send(contenido)` | Envía cualquier contenido |
| `ctx.react('🔥')` | Reacciona con emoji |
| `ctx.presence('composing')` | Muestra "escribiendo…" |
| `ctx.download()` | Descarga la imagen/audio del mensaje → `Buffer` |
| `ctx.edit(key, texto)` | Edita un mensaje enviado |
| `ctx.delete()` | Borra el mensaje |

### Base de datos
```js
ctx.db.user(ctx.sender).coins += 100;   // usuario
ctx.db.group(ctx.chat).rules = 'texto'; // grupo
ctx.db.get('bot.prefix', '.');          // lectura con puntos
ctx.db.set('bot.public', false);        // escritura con puntos
```

---

## 4. Enviar todo tipo de contenido

```js
import * as M from '../lib/messages.js';
```

```js
await M.sendImage(ctx.sock, ctx.chat, buffer, 'texto', { quoted: ctx.waMessage });
await M.sendSticker(ctx.sock, ctx.chat, webpBuffer);
await M.sendVideo(ctx.sock, ctx.chat, buffer, 'texto', { gifPlayback: true });
await M.sendAudio(ctx.sock, ctx.chat, buffer, { ptt: true });
await M.sendDocument(ctx.sock, ctx.chat, buffer, 'application/pdf', 'archivo.pdf');
await M.sendPoll(ctx.sock, ctx.chat, '¿Pizza?', ['Sí', 'No']);
await M.sendContact(ctx.sock, ctx.chat, [{ displayName: 'Juan', vcard }]);
await M.sendLocation(ctx.sock, ctx.chat, 19.43, -99.13, 'CDMX', 'México');
await M.sendButtons(ctx.sock, ctx.chat, {
  title: 'ZYKRON', text: 'Elige una opción', footer: 'by Chikitin',
  list: [{ text: 'Menú', id: '.menu' }, { text: 'Ping', id: '.ping' }]
});
```

---

## 5. Generar imágenes (sin dependencias nativas)

```js
import { Canvas, card, rankCard, drawText, hexToRgb } from '../lib/canvas.js';
import { encodeImage } from '../lib/media.js';

// Tarjeta lista con degradado neón
const c = card({
  title: 'MI TARJETA',
  subtitle: 'subtítulo',
  lines: ['línea 1', 'línea 2'],
  badge: 'NUEVO',
  accent: '#a855f7'
});
const jpg = await encodeImage(c.toImageData(), 'jpeg', { quality: 88 });
await M.sendImage(ctx.sock, ctx.chat, jpg, '¡Aquí está!');
```

Dibujo manual:

```js
const c = new Canvas(600, 300, [10, 6, 20, 255]);
c.gradient(0, 0, 600, 300, '#1b0738', '#04020a');
c.fillRoundRect(20, 20, 200, 80, 16, [...hexToRgb('#7b2ff7'), 255]);
drawText(c, 'HOLA', 60, 40, { scale: 6, color: [255, 255, 255] });
```

> La fuente del bot es de 5×7 píxeles y soporta `A-Z 0-9 Ñ Á É Í Ó Ú` y símbolos.
> Para texto con emojis usa `drawableText('texto 👑')` para filtrarlos.

---

## 6. Descargar medios y crear stickers

```js
import { toSticker, downloadMedia } from '../lib/media.js';

// Imagen del mensaje o del citado
const buf = ctx.quoted?.message
  ? await downloadMedia(ctx.wa, { key: ctx.quoted.key, message: ctx.quoted.message })
  : await ctx.download();

// Sticker 512×512 con nombre de pack
const webp = await toSticker(buf, { pack: 'Mi Pack', author: 'Yo' });
await M.sendSticker(ctx.sock, ctx.chat, webp, { quoted: ctx.waMessage });
```

---

## 7. Listeners (eventos silenciosos)

Un listener se ejecuta en **cada mensaje**, antes de los comandos:

```js
export default {
  name: 'mi-listener',
  event: 'message',
  run: async (ctx) => {
    if (ctx.text?.toLowerCase() === 'xd') {
      await ctx.reply('¡XD! 😂');
      return true;   // true = detiene el procesamiento del mensaje
    }
    return false;
  }
};
```

Sirven para filtros de palabras, respuestas automáticas, anti-spam, etc.
Ejemplo real: `plugins/listeners.js`.

---

## 8. Varios comandos en un archivo

```js
export default [
  { name: 'uno', category: 'general', description: 'A', execute: async (ctx) => ctx.reply('1') },
  { name: 'dos', category: 'general', description: 'B', execute: async (ctx) => ctx.reply('2') }
];
```

---

## 9. Acceso al cliente completo

`ctx.sock` (o `ctx.wa`) es la conexión de Baileys:

```js
await ctx.wa.groupParticipantsUpdate(ctx.chat, [jid], 'remove');
const meta = await ctx.wa.groupMetadata(ctx.chat);
const code = await ctx.wa.groupInviteCode(ctx.chat);
await ctx.wa.sendPresenceUpdate('recording', ctx.chat);
```

Mira `plugins/admin.js` para ejemplos reales de todos los métodos de grupo.

---

## 10. Buenas prácticas

1. **Siempre valida los argumentos** y responde con el uso correcto.
2. Envuelve lo que dependa de internet en `try/catch` y avisa al usuario.
3. Usa `cooldown` en comandos pesados (descargas, IA, stickers).
4. No uses `process.exit()` salvo en comandos de owner.
5. Prueba con `npm test` antes de subirlo.
6. Documenta con `description`, `usage` y `examples` para que salga en `.help`.

---

<div align="center">

**ZYKRON · by Chikitin** 👑

</div>
