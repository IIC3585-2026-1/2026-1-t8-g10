import { socket, state } from "./state.js";
import { $, showScreen, escapeHtml, feedMsg, feedSystem, startTimer, stopTimer, showOverlay } from "./ui.js";
import { fitCanvas, clearCanvas, drawSegment, setEraser } from "./canvas.js";

socket.on("gameStarted", ({ round }) => {
  showScreen("screen-game");
  $("overlay").classList.add("hidden");
  fitCanvas();
  clearCanvas();
  $("guess-feed").innerHTML = "";
  $("round-label").textContent = "Ronda " + round;
  feedSystem("¡Comienza la batalla! 🎨");
});

socket.on("turn", (t) => {
  state.amDrawer = t.drawerId === state.youId;
  clearCanvas();
  setEraser(false);

  $("toolbar").classList.toggle("hidden", !state.amDrawer);
  $("guess-form").classList.toggle("disabled", state.amDrawer);

  if (state.amDrawer) {
    $("word-banner").textContent = "Cargando palabra…";
  } else {
    $("word-banner").textContent = t.mask;
    feedSystem(`✏️ Dibuja ${t.drawerName} — palabra ${t.index + 1}/${t.total}`);
  }
  startTimer(t.timeMs);
});

socket.on("youDraw", ({ word }) => {
  $("word-banner").innerHTML = `Dibuja: <span class="reveal">${escapeHtml(word)}</span>`;
});

socket.on("draw", drawSegment);
socket.on("clear", clearCanvas);

socket.on("chat", ({ name, text, close }) => {
  feedMsg(`<b>${escapeHtml(name)}:</b> ${escapeHtml(text)}`, close ? "close" : "");
});

socket.on("correct", ({ by, word }) => {
  stopTimer();
  feedMsg(`✅ <b>${escapeHtml(by)}</b> adivinó: <b>${escapeHtml(word)}</b>`, "correct");
  $("word-banner").innerHTML = `<span class="reveal">${escapeHtml(word)}</span>`;
});

socket.on("reveal", ({ word }) => {
  stopTimer();
  feedSystem(`⏱️ Se acabó el tiempo. Era: ${word}`);
  $("word-banner").innerHTML = `Era: <span class="reveal">${escapeHtml(word)}</span>`;
});

socket.on("scores", (s) => {
  $("score-a").textContent = s.A.score;
  $("score-b").textContent = s.B.score;
  $("bar-a").style.width = (s.total ? (s.A.progress / s.total) * 100 : 0) + "%";
  $("bar-b").style.width = (s.total ? (s.B.progress / s.total) * 100 : 0) + "%";
});

socket.on("roundEnd", ({ winner }) => {
  const label = winner === "A" ? "🔴 Equipo A" : "🔵 Equipo B";
  showOverlay(`${label} ganó la ronda 1`, "Preparando la ronda final…", null, false);
});

socket.on("finalStart", () => {
  $("overlay").classList.add("hidden");
  $("round-label").textContent = "RONDA FINAL ⚡";
  feedSystem("⚡ ¡Ronda final! Mismas palabras, contrarreloj y doble puntaje.");
});

socket.on("gameEnd", ({ winner, scores }) => {
  let title;
  if (winner === "draw") title = "🤝 ¡Empate!";
  else title = (winner === "A" ? "🔴 ¡Gana el Equipo A!" : "🔵 ¡Gana el Equipo B!");
  showOverlay(title, "Fin de la batalla", scores, true, winner);
});

$("guess-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("guess-input");
  const text = input.value.trim();
  if (!text) return;
  socket.emit("guess", { text });
  input.value = "";
});

$("again-btn").addEventListener("click", () => socket.emit("playAgain"));
