import { state } from "./state.js";

export const $ = (id) => document.getElementById(id);

export function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}

export function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function feedMsg(html, cls = "") {
  const feed = $("guess-feed");
  const div = document.createElement("div");
  div.className = "msg " + cls;
  div.innerHTML = html;
  feed.appendChild(div);
  feed.scrollTop = feed.scrollHeight;
}

export function feedSystem(text) {
  feedMsg(escapeHtml(text), "system");
}

let timerInt = null;

export function startTimer(ms) {
  clearInterval(timerInt);
  const end = Date.now() + ms;
  const el = $("timer");
  const tick = () => {
    const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    el.textContent = s + "s";
    el.classList.toggle("urgent", s <= 10);
    if (s <= 0) clearInterval(timerInt);
  };
  tick();
  timerInt = setInterval(tick, 250);
}

export function stopTimer() {
  clearInterval(timerInt);
  $("timer").textContent = "";
  $("timer").classList.remove("urgent");
}

export function showOverlay(title, detail, scores, allowAgain, winner) {
  $("overlay-title").textContent = title;
  $("overlay-detail").textContent = detail;

  const box = $("overlay-scores");
  box.innerHTML = "";
  if (scores) {
    box.innerHTML = `
      <div class="fs a ${winner === "A" ? "win" : ""}">🔴 A<span>${scores.A}</span></div>
      <div class="fs b ${winner === "B" ? "win" : ""}">🔵 B<span>${scores.B}</span></div>`;
  }

  $("again-btn").classList.toggle("hidden", !(allowAgain && state.isHost));
  $("overlay-wait").classList.toggle("hidden", !(allowAgain && !state.isHost));
  $("overlay-wait").textContent = "Esperando al anfitrión para jugar de nuevo…";
  $("overlay").classList.remove("hidden");
}
