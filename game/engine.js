import { mask } from "./matching.js";
import { teamMembers, currentDrawer, lobbySnapshot } from "./store.js";
import {
  WORD_TIME_MS,
  FINAL_WORD_TIME_MS,
  NEXT_TURN_DELAY_MS,
  ROUND_BREAK_MS,
  FINISH_BONUS,
} from "./config.js";

export function createEngine(io) {
  function emitToTeam(room, teamKey, event, payload) {
    for (const p of teamMembers(room, teamKey)) io.to(p.id).emit(event, payload);
  }

  function emitToRoom(room, event, payload) {
    for (const id of room.players.keys()) io.to(id).emit(event, payload);
  }

  function broadcastLobby(room) {
    emitToRoom(room, "roomUpdate", lobbySnapshot(room));
  }

  function broadcastScores(room) {
    emitToRoom(room, "scores", {
      total: room.words.length,
      A: { score: room.teams.A.score, progress: room.teams.A.progress },
      B: { score: room.teams.B.score, progress: room.teams.B.progress },
    });
  }

  function clearTimers(room) {
    for (const key of ["A", "B"]) {
      const team = room.teams[key];
      if (team.timer) { clearTimeout(team.timer); team.timer = null; }
      if (team.nextTimer) { clearTimeout(team.nextTimer); team.nextTimer = null; }
    }
  }

  const timePerWord = (room) => (room.round === 2 ? FINAL_WORD_TIME_MS : WORD_TIME_MS);

  function startTurn(room, teamKey) {
    const team = room.teams[teamKey];
    if (room.state !== "playing" && room.state !== "final") return;
    if (team.progress >= room.words.length) return;

    const drawer = currentDrawer(room, teamKey);
    if (!drawer) return;

    const word = room.words[team.progress];
    team.currentWord = word;
    team.solved = false;

    emitToTeam(room, teamKey, "turn", {
      team: teamKey,
      drawerId: drawer.id,
      drawerName: drawer.name,
      index: team.progress,
      total: room.words.length,
      round: room.round,
      mask: mask(word),
      timeMs: timePerWord(room),
    });
    io.to(drawer.id).emit("youDraw", { word });
    emitToTeam(room, teamKey, "clear");

    if (team.timer) clearTimeout(team.timer);
    team.timer = setTimeout(() => onTimeout(room, teamKey), timePerWord(room));
  }

  function advance(room, teamKey) {
    const team = room.teams[teamKey];
    team.progress += 1;
    team.drawerIndex += 1;
    broadcastScores(room);

    if (team.progress >= room.words.length) {
      endRound(room, teamKey);
    } else {
      team.nextTimer = setTimeout(() => startTurn(room, teamKey), NEXT_TURN_DELAY_MS);
    }
  }

  function onTimeout(room, teamKey) {
    const team = room.teams[teamKey];
    if (team.solved) return;
    team.solved = true;
    emitToTeam(room, teamKey, "reveal", { word: team.currentWord, reason: "timeout" });
    advance(room, teamKey);
  }

  function endRound(room, winnerKey) {
    if (room.state !== "playing" && room.state !== "final") return;
    room.state = room.round === 1 ? "break" : "ended";
    clearTimers(room);
    room.teams[winnerKey].score += FINISH_BONUS;
    broadcastScores(room);

    const scores = { A: room.teams.A.score, B: room.teams.B.score };

    if (room.round === 1) {
      emitToRoom(room, "roundEnd", { round: 1, winner: winnerKey, scores });
      setTimeout(() => {
        room.round = 2;
        room.state = "final";
        for (const key of ["A", "B"]) {
          Object.assign(room.teams[key], { progress: 0, drawerIndex: 0, currentWord: null, solved: false });
        }
        broadcastScores(room);
        emitToRoom(room, "finalStart", { round: 2, total: room.words.length });
        startTurn(room, "A");
        startTurn(room, "B");
      }, ROUND_BREAK_MS);
    } else {
      let overall = "draw";
      if (scores.A > scores.B) overall = "A";
      else if (scores.B > scores.A) overall = "B";
      emitToRoom(room, "gameEnd", { winner: overall, scores });
    }
  }

  return {
    emitToTeam,
    emitToRoom,
    broadcastLobby,
    broadcastScores,
    clearTimers,
    startTurn,
    advance,
    endRound,
  };
}
