import { packList } from "./words.js";

const rooms = new Map();

export function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  } while (rooms.has(code));
  return code;
}

export function newTeam() {
  return { progress: 0, drawerIndex: 0, score: 0, currentWord: null, solved: false, timer: null, nextTimer: null };
}

export function createRoom(hostId) {
  const room = {
    code: makeCode(),
    hostId,
    pack: "chile",
    wordsPerRound: 6,
    state: "lobby",
    round: 1,
    words: [],
    players: new Map(),
    teams: { A: newTeam(), B: newTeam() },
  };
  rooms.set(room.code, room);
  return room;
}

export function getRoom(code) {
  return rooms.get((code || "").toUpperCase());
}

export function deleteRoom(code) {
  rooms.delete(code);
}

export function teamMembers(room, teamKey) {
  return [...room.players.values()].filter((p) => p.team === teamKey);
}

export function currentDrawer(room, teamKey) {
  const members = teamMembers(room, teamKey);
  if (members.length === 0) return null;
  return members[room.teams[teamKey].drawerIndex % members.length];
}

export function lobbySnapshot(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    pack: room.pack,
    wordsPerRound: room.wordsPerRound,
    state: room.state,
    packs: packList(),
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team })),
  };
}
