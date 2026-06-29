# Trabajo 8: Web Sockets - Grupo 10
Integrantes: Gustavo Gonzalez, Nicolás Añazco y Sofía Briseño

# 🎨 Draw Battle (con pack chileno 🇨🇱)

Juego web colaborativo en tiempo real, estilo [drawbattle.io](https://drawbattle.io):
**dos equipos compiten** por dibujar y adivinar la misma lista de palabras antes
que el rival y luego repiten esas mismas palabras en una **ronda final
frenética**. Todo el dibujo, las adivinanzas, los turnos y el marcador viajan en
vivo por **WebSockets** (Socket.IO).

> **Nota sobre la documentación:** el código fuente no lleva comentarios a
> propósito; toda la explicación de *cómo funciona* está en este README (secciones
> [Arquitectura](#arquitectura), [Cómo funciona el servidor](#cómo-funciona-el-servidor),
> [Cómo funciona el cliente](#cómo-funciona-el-cliente) y
> [Protocolo de eventos](#protocolo-de-eventos-socketio)).

---

## Índice

1. [Por qué WebSockets](#por-qué-websockets)
2. [Cómo jugar](#cómo-jugar)
3. [Cómo ejecutar](#cómo-ejecutar)
4. [Arquitectura](#arquitectura)
5. [Cómo funciona el servidor](#cómo-funciona-el-servidor)
6. [Cómo funciona el cliente](#cómo-funciona-el-cliente)
7. [Diagrama de flujo](#diagrama-de-flujo)
8. [Protocolo de eventos Socket.IO](#protocolo-de-eventos-socketio)
9. [Packs de palabras por país](#packs-de-palabras-por-país)
10. [Funcionalidades](#funcionalidades)

---

## Por qué WebSockets

Una aplicación en tiempo real necesita que el servidor pueda **empujar** datos al
cliente apenas ocurren, sin esperar a que el cliente pregunte. Con HTTP clásico la
única forma es *polling* (preguntar cada cierto tiempo), que genera mucha latencia
y sobrecarga de requests.

**WebSocket** resuelve esto: el cliente inicia un *handshake* HTTP con un header
`Upgrade`, el servidor responde `101 Switching Protocols`, y a partir de ahí queda
abierto un único canal **full-duplex** y persistente sobre TCP. Ambos lados pueden
enviar mensajes en cualquier momento hasta que alguien cierra la conexión. Es ideal
para un juego de dibujo donde cada trazo debe verse al instante en las otras
pantallas.

Usamos **Socket.IO**, una librería sobre WebSocket que agrega reconexión
automática, *acknowledgements* (callbacks de respuesta) y un modelo de eventos con
nombre (`socket.emit("evento", datos)` / `socket.on("evento", ...)`) que hace el
código más claro.

---

## Cómo jugar

1. Divídanse en **dos equipos** de 2 o más jugadores.
2. En cada equipo, un jugador **dibuja** la palabra y el resto **adivina**
   escribiendo en el chat. Apenas alguien acierta, el equipo avanza a la siguiente
   palabra y le toca dibujar a otro integrante.
3. **Gana la ronda** el primer equipo que completa toda la lista de palabras.
4. **Ronda final:** se repiten las mismas palabras, con menos tiempo y doble
   puntaje. Gana quien tenga más puntos al final.

---

## Cómo ejecutar

```bash
npm install
npm start
```

Abre **http://localhost:3000**, crea una sala, comparte el **código de 4 letras** y
que los demás se unan desde otras pestañas o dispositivos.

> Para probar la mecánica de equipos por tu cuenta, abre **4 pestañas** (2 por
> equipo): así una persona dibuja y otra adivina en cada equipo. Desde otro
> dispositivo en la misma red, usa la IP local (`http://192.168.1.X:3000`).

---

## Arquitectura

```
server.js                Punto de entrada: Express sirve /public y monta Socket.IO

game/                    Lógica del servidor (sin estado en disco, todo en memoria)
  config.js              Constantes de juego (tiempos, puntajes, bonus)
  words.js               Packs de palabras por país + selección aleatoria
  matching.js            Normaliza y compara adivinanzas (acentos y typos)
  store.js               Registro de salas y modelo de datos (sala, equipo, jugador)
  engine.js              Motor del juego: turnos, rondas, marcador, temporizadores
  handlers.js            Conecta cada evento de Socket.IO con el motor y el store

public/                  Frontend
  index.html             Las 4 pantallas: inicio, lobby, juego, resultado
  style.css              Estilos
  js/
    state.js             Estado compartido del cliente + instancia del socket
    ui.js                Helpers de DOM: pantallas, chat, temporizador, overlay
    canvas.js            Dibujo en el <canvas> y barra de herramientas
    lobby.js             Pantallas de inicio y lobby (crear/unir sala, equipos)
    game.js              Manejo de la partida en curso (eventos del servidor)
    main.js              Importa los módulos del cliente para activarlos
```

La regla de separación es: **`store.js` son datos puros**, **`engine.js` es la
lógica que emite eventos**, y **`handlers.js` solo traduce eventos de socket a
llamadas al motor**. En el cliente, cada módulo tiene una responsabilidad única y
comparten estado mínimo a través de `state.js`.

---

## Cómo funciona el servidor

### Modelo de datos (`store.js`)

Todo vive en memoria, en un `Map` de salas indexado por su código. Cada **sala**
tiene esta forma:

```
room = {
  code,            // código de 4 caracteres para invitar
  hostId,          // socket.id del anfitrión
  pack,            // "chile" | "espanol" | "mix"
  wordsPerRound,   // cuántas palabras por ronda (3..10)
  state,           // "lobby" | "playing" | "break" | "final" | "ended"
  round,           // 1 (normal) o 2 (final)
  words,           // lista de palabras elegidas para la partida
  players,         // Map socket.id -> { id, name, team: "A" | "B" }
  teams: { A: team, B: team }
}

team = {
  progress,        // índice de la palabra actual dentro de words
  drawerIndex,     // contador que rota quién dibuja
  score,           // puntaje del equipo
  currentWord,     // palabra que se está dibujando ahora
  solved,          // bandera para no resolver dos veces la misma palabra
  timer, nextTimer // temporizadores (palabra actual / pausa entre palabras)
}
```

`store.js` también expone helpers puros: `createRoom`, `getRoom`, `deleteRoom`,
`teamMembers(room, team)`, `currentDrawer(room, team)` (calcula el dibujante como
`members[drawerIndex % members.length]`, así rotamos sin que se rompa si alguien se
desconecta) y `lobbySnapshot(room)` (la foto del lobby que se envía al cliente).

### El motor (`engine.js`)

`createEngine(io)` devuelve las funciones que mueven el juego. Las claves:

- **`startTurn(room, team)`** — elige la palabra y el dibujante del turno. Le envía
  la **palabra real solo al dibujante** (`youDraw`) y al resto del equipo una
  **máscara** de guiones (`turn` con `mask`). Limpia el lienzo del equipo y arranca
  el temporizador de la palabra.
- **`advance(room, team)`** — suma `progress` y rota `drawerIndex`. Si el equipo
  llegó al final de la lista, llama a `endRound`; si no, agenda el siguiente turno.
- **`onTimeout(room, team)`** — si se acaba el tiempo, revela la palabra y avanza.
- **`endRound(room, winner)`** — el **primer** equipo en completar la lista cierra
  la ronda. Para que sea una verdadera carrera, lo primero que hace es cambiar
  `room.state` (a `"break"` o `"ended"`): así el otro equipo queda **congelado**
  (sus turnos y adivinanzas se ignoran). Suma el bonus de finalización. Si era la
  ronda 1, tras una pausa reinicia el progreso y lanza la **ronda final** con las
  mismas palabras; si era la final, calcula el ganador por puntaje total y emite
  `gameEnd`.

El **aislamiento por equipo** es clave: los trazos y las adivinanzas se mandan solo
a los compañeros de equipo (`emitToTeam`), nunca al rival. Cada equipo ve únicamente
su propio lienzo; del rival solo conoce su barra de avance (vía `scores`, que sí va
a toda la sala con `emitToRoom`).

### Estados de la sala
![Flujo juego](./diagrama_2.png)

- **lobby**: jugadores entran, eligen equipo y el anfitrión configura pack y nº de
  palabras.
- **playing**: ronda 1 en curso.
- **break**: pausa de 5 s entre la ronda 1 y la final (sirve además para frenar al
  equipo perdedor).
- **final**: ronda 2, mismas palabras, menos tiempo, doble puntaje.
- **ended**: fin del juego; el anfitrión puede reiniciar a *lobby* con `playAgain`.

### Adivinanzas (`matching.js`)

`isCorrect(guess, word)` normaliza ambos textos (minúsculas, sin tildes, sin signos)
y los compara. Tolera **1 error de tipeo** (distancia de Levenshtein 1) en palabras
de 5+ letras para que el juego no sea frustrante. `isClose` marca cuando una
adivinanza está "cerca" (para resaltarla en amarillo) y `mask(word)` genera los
guiones bajos que ven quienes adivinan.

### Conexiones y desconexiones (`handlers.js`)

`handlers.js` registra un listener por cada evento (ver la tabla más abajo) y
delega en el motor. Maneja casos de borde para no caerse:

- Si el **anfitrión** se va, se reasigna a otro jugador.
- Si el **dibujante** actual se desconecta a mitad de turno, se reinicia el turno de
  su equipo con la misma palabra y un nuevo dibujante.
- Si la sala queda vacía, se elimina y se limpian sus temporizadores.

---

## Cómo funciona el cliente

El cliente usa **módulos ES nativos** (`<script type="module">`), sin bundler.
`index.html` carga primero la librería de Socket.IO (que define el global `io`) y
luego `js/main.js`, que importa el resto.

- **`state.js`** — crea el `socket` y guarda el estado compartido (`youId`,
  `isHost`, `amDrawer`, `myTeam`). Los demás módulos lo importan.
- **`ui.js`** — utilidades de presentación: `$` (atajo de `getElementById`),
  `showScreen` (alterna entre las 4 pantallas), el chat lateral (`feedMsg`),
  el temporizador y el overlay de resultados.
- **`canvas.js`** — todo el dibujo. Captura mouse y *touch*, y **solo deja dibujar
  si `state.amDrawer` es verdadero**. Un detalle importante: las coordenadas se
  envían **normalizadas** (de 0 a 1 respecto al tamaño del lienzo), así un trazo se
  ve igual aunque el dibujante y quien mira tengan pantallas de distinto tamaño.
  También maneja la barra de herramientas (color, grosor, borrador, limpiar,
  saltar).
- **`lobby.js`** — pantallas de inicio y lobby: crear/unir sala, elegir equipo,
  configurar pack y nº de palabras, e iniciar.
- **`game.js`** — escucha los eventos de la partida (`turn`, `youDraw`, `draw`,
  `correct`, `reveal`, `scores`, `roundEnd`, `finalStart`, `gameEnd`) y actualiza la
  interfaz (banner de palabra, barras de avance, marcador, chat, overlay).
- **`main.js`** — solo importa `lobby.js`, `canvas.js` y `game.js` para que se
  registren sus listeners.

Las cuatro pantallas (`#screen-home`, `#screen-lobby`, `#screen-game` y el
`#overlay`) coexisten en el HTML y se muestran/ocultan con la clase `.active`.

---

## Diagrama de flujo

El siguiente diagrama muestra cómo viajan los datos por el WebSocket durante un
turno: primero el *handshake* que abre el canal (una sola vez), y luego el flujo
full-duplex de un trazo y de una adivinanza dentro de un mismo equipo. Fíjate que
los trazos solo llegan a los compañeros de equipo, mientras que el marcador
(`scores`) se transmite a toda la sala.

![Diagrama de flujo](./diagrama_1.png)

---

## Protocolo de eventos Socket.IO

Este es el "contrato" en tiempo real entre cliente y servidor.

### Cliente → Servidor

| Evento | Datos | Qué hace |
|--------|-------|----------|
| `createRoom` | `{ name }` | Crea una sala y deja al jugador como anfitrión. |
| `joinRoom` | `{ code, name }` | Une al jugador a una sala existente. |
| `setTeam` | `{ team }` | Cambia de equipo (A/B) en el lobby. |
| `setPack` | `{ pack }` | (host) Elige el pack de palabras. |
| `setWords` | `{ count }` | (host) Define palabras por ronda (3–10). |
| `startGame` | — | (host) Inicia la batalla. |
| `draw` | `{ x0, y0, x1, y1, color, size, erase }` | Envía un trazo (coords normalizadas). |
| `clearCanvas` | — | (dibujante) Limpia su lienzo. |
| `skipWord` | — | (dibujante) Salta la palabra actual. |
| `guess` | `{ text }` | Envía una adivinanza. |
| `playAgain` | — | (host) Vuelve al lobby para otra partida. |

### Servidor → Cliente

| Evento | Datos | Qué provoca |
|--------|-------|-------------|
| `joined` | snapshot + `youId` | Confirma el ingreso y muestra el lobby. |
| `roomUpdate` | snapshot del lobby | Refresca jugadores, equipos y config. |
| `gameStarted` | `{ round, total }` | Cambia a la pantalla de juego. |
| `turn` | `{ drawerId, drawerName, index, total, round, mask, timeMs }` | Inicia un turno; el resto ve la máscara. |
| `youDraw` | `{ word }` | Solo al dibujante: le revela la palabra. |
| `draw` | segmento | Pinta el trazo de un compañero. |
| `clear` | — | Limpia el lienzo del equipo. |
| `chat` | `{ name, text, close }` | Muestra una adivinanza fallida. |
| `correct` | `{ by, word }` | Alguien acertó; revela la palabra. |
| `reveal` | `{ word, reason }` | Se reveló por tiempo o por saltar. |
| `scores` | `{ total, A:{score,progress}, B:{...} }` | Actualiza barras y marcador (toda la sala). |
| `roundEnd` | `{ round, winner, scores }` | Fin de la ronda 1. |
| `finalStart` | `{ round, total }` | Comienza la ronda final. |
| `gameEnd` | `{ winner, scores }` | Fin del juego; muestra el ganador. |

**Flujo de un trazo** (el mínimo del enunciado): el dibujante captura el mouse/touch
→ `socket.emit("draw", segmento)` → el servidor lo retransmite **solo a sus
compañeros de equipo** → ellos lo dibujan con `socket.on("draw", ...)`.

---

## Packs de palabras por país

No existe una API pública confiable de "palabras dibujables por país", así que los
packs son **listas curadas propias** (igual que drawbattle.io / skribbl.io), en
[game/words.js](game/words.js):

- 🇨🇱 **Chile** — cosas y modismos chilenos dibujables (empanada, completo, micro,
  copihue, cueca, terremoto, sopaipilla, La Moneda, anticucho, etc.).
- 🌎 **Español genérico** — palabras neutras (animales, comida, objetos, lugares).
- 🎲 **Mix (Chile + genérico)** — combina ambos packs; como `pickWords` baraja todo
  el pool y toma N, cada ronda sale una mezcla aleatoria distinta.

Agregar otro país es solo añadir una entrada a `PACKS`; el selector del lobby se
llena automáticamente desde `packList()`.

---

## Funcionalidades

- Dibujo colaborativo en tiempo real vía WebSockets (mínimo del enunciado).
- **Batalla por equipos** con carrera en paralelo y marcador en vivo.
- **Ronda final** repitiendo las palabras, contrarreloj y con doble puntaje.
- **Salas con código** para invitar a más jugadores.
- **Packs de palabras por país** (Chile, genérico y mix aleatorio).
- Selección de color, grosor de pincel y borrador.
- **Saltar palabra**, **temporizador** por palabra, aciertos con tolerancia
  a tildes y errores de tipeo.
- Soporte para **pantallas táctiles** (touch).
- Manejo de desconexiones (reasigna anfitrión y dibujante sobre la marcha).
