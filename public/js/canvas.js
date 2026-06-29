import { socket, state } from "./state.js";
import { $ } from "./ui.js";

const board = $("board");
const ctx = board.getContext("2d");

let drawing = false;
let last = null;
let color = "#222222";
let size = 5;
let erasing = false;

export function fitCanvas() {
  board.width = board.clientWidth;
  board.height = board.clientHeight;
}

export function clearCanvas() {
  ctx.clearRect(0, 0, board.width, board.height);
}

export function drawSegment(seg) {
  const w = board.width;
  const h = board.height;
  ctx.globalCompositeOperation = seg.erase ? "destination-out" : "source-over";
  ctx.strokeStyle = seg.color;
  ctx.lineWidth = seg.size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(seg.x0 * w, seg.y0 * h);
  ctx.lineTo(seg.x1 * w, seg.y1 * h);
  ctx.stroke();
  ctx.globalCompositeOperation = "source-over";
}

export function setEraser(on) {
  erasing = on;
  $("eraser").classList.toggle("active", on);
}

function getPos(e) {
  const rect = board.getBoundingClientRect();
  const src = e.touches ? e.touches[0] : e;
  return { x: (src.clientX - rect.left) / rect.width, y: (src.clientY - rect.top) / rect.height };
}

function startDraw(e) {
  if (!state.amDrawer) return;
  drawing = true;
  last = getPos(e);
}

function moveDraw(e) {
  if (!state.amDrawer || !drawing) return;
  const pos = getPos(e);
  const seg = { x0: last.x, y0: last.y, x1: pos.x, y1: pos.y, color, size, erase: erasing };
  drawSegment(seg);
  socket.emit("draw", seg);
  last = pos;
}

function endDraw() {
  drawing = false;
  last = null;
}

board.addEventListener("mousedown", startDraw);
board.addEventListener("mousemove", moveDraw);
window.addEventListener("mouseup", endDraw);
board.addEventListener("touchstart", (e) => { e.preventDefault(); startDraw(e); }, { passive: false });
board.addEventListener("touchmove", (e) => { e.preventDefault(); moveDraw(e); }, { passive: false });
board.addEventListener("touchend", endDraw);

$("color").addEventListener("input", (e) => { color = e.target.value; setEraser(false); });
$("size").addEventListener("input", (e) => { size = Number(e.target.value); });
$("eraser").addEventListener("click", () => setEraser(!erasing));
$("clear").addEventListener("click", () => { clearCanvas(); socket.emit("clearCanvas"); });
$("skip").addEventListener("click", () => socket.emit("skipWord"));

window.addEventListener("resize", () => {
  if ($("screen-game").classList.contains("active")) fitCanvas();
});
