import { pickWords } from "./words.js";
import { isCorrect, isClose } from "./matching.js";
import { POINTS_BY_ROUND } from "./config.js";
import {
  createRoom,
  getRoom,
  deleteRoom,
  teamMembers,
  currentDrawer,
  lobbySnapshot,
  newTeam,
} from "./store.js";
import { createEngine } from "./engine.js";

export function registerHandlers(io) {
  const engine = createEngine(io);

  io.on("connection", (socket) => {
    const currentRoom = () => getRoom(socket.data.roomCode);

    function joinRoom(room, name) {
      socket.data.roomCode = room.code;
      const team = teamMembers(room, "A").length <= teamMembers(room, "B").length ? "A" : "B";
      room.players.set(socket.id, { id: socket.id, name: (name || "Jugador").slice(0, 20), team });
      socket.emit("joined", { ...lobbySnapshot(room), youId: socket.id });
      engine.broadcastLobby(room);
    }

    socket.on("createRoom", ({ name }, ack) => {
      const room = createRoom(socket.id);
      joinRoom(room, name);
      ack?.({ ok: true, code: room.code });
    });

    socket.on("joinRoom", ({ code, name }, ack) => {
      const room = getRoom(code);
      if (!room) return ack?.({ ok: false, error: "La sala no existe." });
      if (room.state !== "lobby") return ack?.({ ok: false, error: "La partida ya comenzó." });
      joinRoom(room, name);
      ack?.({ ok: true, code: room.code });
    });

    socket.on("setTeam", ({ team }) => {
      const room = currentRoom();
      if (!room || room.state !== "lobby") return;
      const player = room.players.get(socket.id);
      if (player && (team === "A" || team === "B")) {
        player.team = team;
        engine.broadcastLobby(room);
      }
    });

    socket.on("setPack", ({ pack }) => {
      const room = currentRoom();
      if (!room || socket.id !== room.hostId || room.state !== "lobby") return;
      room.pack = pack;
      engine.broadcastLobby(room);
    });

    socket.on("setWords", ({ count }) => {
      const room = currentRoom();
      if (!room || socket.id !== room.hostId || room.state !== "lobby") return;
      room.wordsPerRound = Math.max(3, Math.min(10, Number(count) || 6));
      engine.broadcastLobby(room);
    });

    socket.on("startGame", (_data, ack) => {
      const room = currentRoom();
      if (!room || socket.id !== room.hostId || room.state !== "lobby") return;
      if (teamMembers(room, "A").length < 1 || teamMembers(room, "B").length < 1) {
        return ack?.({ ok: false, error: "Cada equipo necesita al menos un jugador." });
      }
      room.words = pickWords(room.pack, room.wordsPerRound);
      room.round = 1;
      room.state = "playing";
      for (const key of ["A", "B"]) {
        Object.assign(room.teams[key], { progress: 0, drawerIndex: 0, score: 0, currentWord: null, solved: false });
      }
      engine.emitToRoom(room, "gameStarted", { round: 1, total: room.words.length });
      engine.broadcastScores(room);
      engine.startTurn(room, "A");
      engine.startTurn(room, "B");
      ack?.({ ok: true });
    });

    socket.on("draw", (segment) => {
      const room = currentRoom();
      if (!room) return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const drawer = currentDrawer(room, player.team);
      if (!drawer || drawer.id !== socket.id) return;
      for (const p of teamMembers(room, player.team)) {
        if (p.id !== socket.id) io.to(p.id).emit("draw", segment);
      }
    });

    socket.on("clearCanvas", () => {
      const room = currentRoom();
      if (!room) return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const drawer = currentDrawer(room, player.team);
      if (drawer && drawer.id === socket.id) engine.emitToTeam(room, player.team, "clear");
    });

    socket.on("guess", ({ text }) => {
      const room = currentRoom();
      if (!room || (room.state !== "playing" && room.state !== "final")) return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const teamKey = player.team;
      const team = room.teams[teamKey];
      const drawer = currentDrawer(room, teamKey);
      if (drawer && drawer.id === socket.id) return;
      if (team.solved || !team.currentWord) return;

      if (isCorrect(text, team.currentWord)) {
        team.solved = true;
        if (team.timer) clearTimeout(team.timer);
        team.score += POINTS_BY_ROUND[room.round];
        engine.emitToTeam(room, teamKey, "correct", { by: player.name, word: team.currentWord });
        engine.advance(room, teamKey);
      } else {
        engine.emitToTeam(room, teamKey, "chat", {
          name: player.name,
          text: String(text).slice(0, 60),
          close: isClose(text, team.currentWord),
        });
      }
    });

    socket.on("skipWord", () => {
      const room = currentRoom();
      if (!room || (room.state !== "playing" && room.state !== "final")) return;
      const player = room.players.get(socket.id);
      if (!player) return;
      const teamKey = player.team;
      const team = room.teams[teamKey];
      const drawer = currentDrawer(room, teamKey);
      if (!drawer || drawer.id !== socket.id || team.solved) return;
      team.solved = true;
      if (team.timer) clearTimeout(team.timer);
      engine.emitToTeam(room, teamKey, "reveal", { word: team.currentWord, reason: "skip" });
      engine.advance(room, teamKey);
    });

    socket.on("playAgain", () => {
      const room = currentRoom();
      if (!room || socket.id !== room.hostId) return;
      engine.clearTimers(room);
      room.state = "lobby";
      room.round = 1;
      room.words = [];
      room.teams = { A: newTeam(), B: newTeam() };
      engine.broadcastLobby(room);
    });

    socket.on("disconnect", () => {
      const room = currentRoom();
      if (!room) return;
      const player = room.players.get(socket.id);
      room.players.delete(socket.id);

      if (room.players.size === 0) {
        engine.clearTimers(room);
        deleteRoom(room.code);
        return;
      }

      if (room.hostId === socket.id) {
        room.hostId = room.players.keys().next().value;
      }

      if ((room.state === "playing" || room.state === "final") && player) {
        const team = room.teams[player.team];
        if (!team.solved && team.currentWord) {
          if (team.timer) clearTimeout(team.timer);
          engine.startTurn(room, player.team);
        }
      }

      engine.broadcastLobby(room);
      if (room.state !== "lobby") engine.broadcastScores(room);
    });
  });
}
