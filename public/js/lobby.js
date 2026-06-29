import { socket, state } from "./state.js";
import { $, showScreen } from "./ui.js";

function showHomeError(msg) {
  $("home-error").textContent = msg;
}

$("create-btn").addEventListener("click", () => {
  const name = $("name-input").value.trim();
  if (!name) return showHomeError("Escribe tu nombre.");
  socket.emit("createRoom", { name }, (res) => {
    if (!res?.ok) showHomeError(res?.error || "No se pudo crear la sala.");
  });
});

$("join-btn").addEventListener("click", joinRoom);
$("code-input").addEventListener("keydown", (e) => { if (e.key === "Enter") joinRoom(); });

function joinRoom() {
  const name = $("name-input").value.trim();
  const code = $("code-input").value.trim().toUpperCase();
  if (!name) return showHomeError("Escribe tu nombre.");
  if (code.length !== 4) return showHomeError("El código tiene 4 caracteres.");
  socket.emit("joinRoom", { code, name }, (res) => {
    if (!res?.ok) showHomeError(res?.error || "No se pudo unir.");
  });
}

socket.on("joined", (snap) => {
  state.youId = snap.youId;
  renderLobby(snap);
  showScreen("screen-lobby");
});

socket.on("roomUpdate", (snap) => {
  renderLobby(snap);
  if (snap.state === "lobby") {
    $("overlay").classList.add("hidden");
    showScreen("screen-lobby");
  }
});

function renderLobby(snap) {
  state.isHost = snap.hostId === state.youId;
  $("room-code").textContent = snap.code;

  const me = snap.players.find((p) => p.id === state.youId);
  state.myTeam = me?.team ?? null;

  for (const team of ["A", "B"]) {
    const ul = $(`team-${team.toLowerCase()}-list`);
    ul.innerHTML = "";
    snap.players.filter((p) => p.team === team).forEach((p) => {
      const li = document.createElement("li");
      li.textContent = p.name;
      if (p.id === state.youId) li.classList.add("you");
      if (p.id === snap.hostId) li.insertAdjacentHTML("beforeend", '<span class="host-tag">★ host</span>');
      ul.appendChild(li);
    });
  }

  $("host-controls").classList.toggle("hidden", !state.isHost);
  $("waiting-host").classList.toggle("hidden", state.isHost);

  if (state.isHost) {
    const sel = $("pack-select");
    sel.innerHTML = "";
    snap.packs.forEach((pk) => {
      const opt = document.createElement("option");
      opt.value = pk.id;
      opt.textContent = `${pk.flag} ${pk.name} (${pk.count})`;
      sel.appendChild(opt);
    });
    sel.value = snap.pack;
    $("words-input").value = snap.wordsPerRound;
  }
}

document.querySelectorAll(".join-team").forEach((btn) => {
  btn.addEventListener("click", () => socket.emit("setTeam", { team: btn.dataset.team }));
});

$("pack-select").addEventListener("change", (e) => socket.emit("setPack", { pack: e.target.value }));
$("words-input").addEventListener("change", (e) => socket.emit("setWords", { count: e.target.value }));

$("start-btn").addEventListener("click", () => {
  socket.emit("startGame", {}, (res) => {
    if (!res?.ok) $("lobby-error").textContent = res?.error || "No se pudo iniciar.";
  });
});
