// cube.js — Cube chess screen (5×5×5). Rules and computer: cube-engine.js.
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("cube"), ctx = canvas.getContext("2d");
  const COLORS = ["#ff7a70", "#ffb454", "#5ee6a8", "#5cc8ff", "#c58cff"]; // levels A–E
  const NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king", u: "unicorn" };
  const HELP = {
    r: "Rook: straight through the faces of the cubes, including straight up and down.",
    b: "Bishop: diagonally through the edges, on one level or climbing between levels.",
    u: "Unicorn: through the corners, changing file, rank and level all at once.",
    q: "Queen: rook, bishop and unicorn combined.",
    k: "King: one step in any of 26 directions.",
    n: "Knight: two squares one way and one another, in any two of the three dimensions. It jumps.",
    p: "Pawn: one step forward or one level toward the far side. It captures diagonally toward it.",
  };
  const COLOUR = { w: "White", b: "Black" };
  let limit = 0, clocks = { w: 0, b: 0 }, lastTick = 0; // clocks in milliseconds

  const uri = {}, sprites = {};
  const KEYS = ["w", "b"].flatMap((c) => [..."PNBRQKU"].map((t) => c + t));
  for (const key of KEYS) uri[key] = `pieces/${key}.svg`;
  const code = (p) => (p < "a" ? "w" : "b") + p.toUpperCase();

  // Each sprite gets a glow so dark pieces stand out against space.
  for (const key of KEYS) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 160;
      const g = c.getContext("2d");
      g.shadowColor = key[0] === "w" ? "rgba(0,0,0,.8)" : "rgba(215,225,255,.95)";
      g.shadowBlur = 12;
      g.drawImage(img, 14, 14, 132, 132);
      g.drawImage(img, 14, 14, 132, 132);
      sprites[key] = c;
      draw();
    };
    img.src = uri[key];
  }

  let state, history, seen, over, opponent, side, moveList;
  let selected = -1, targets = [], pending = null, thinking = false, timer = 0, hover = -1, anim = null;
  let yaw = -0.55, pitch = 0.36, spread = 1.9, spinning = false;

  // ---------- 3D projection ----------

  let W = 0, H = 0, scale = 1;
  // World position of a cell: files left–right, ranks near–far, levels bottom–top.
  const world = (x, y, z) => [x - 2, (z - 2) * spread, 2 - y];
  function project([x, y, z]) {
    const cx = x * Math.cos(yaw) - z * Math.sin(yaw);
    const cz = x * Math.sin(yaw) + z * Math.cos(yaw);
    const cy = y * Math.cos(pitch) - cz * Math.sin(pitch);
    const depth = y * Math.sin(pitch) + cz * Math.cos(pitch); // bigger = nearer
    const f = 16 / (16 - depth);
    return { x: W / 2 + cx * f * scale, y: H / 2 - cy * f * scale, depth, f };
  }

  function fit() {
    // Choose a zoom that keeps the whole cube inside the canvas at this angle.
    scale = 1;
    let maxX = 0, maxY = 0;
    for (const x of [-2.6, 2.6]) for (const z of [-2.6, 2.6]) for (const y of [-2 * spread, 2 * spread + 0.9]) {
      const p = project([x, y, z]);
      maxX = Math.max(maxX, Math.abs(p.x - W / 2));
      maxY = Math.max(maxY, Math.abs(p.y - H / 2));
    }
    scale = Math.min((W / 2 - 8) / maxX, (H / 2 - 8) / maxY);
  }

  let hits = []; // what was drawn, back to front, for picking

  const tileCorners = (x, y, z) => {
    const [cx, cy, cz] = world(x, y, z);
    return [[-0.47, -0.47], [0.47, -0.47], [0.47, 0.47], [-0.47, 0.47]].map(([a, b]) => project([cx + a, cy, cz + b]));
  };
  const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); };

  function draw() {
    if (!state || !W) return;
    ctx.clearRect(0, 0, W, H);
    hits = [];
    fit();
    const last = history[history.length - 1]?.move;
    const check = Cube.inCheck(state) ? state.board.indexOf(state.turn === "w" ? "K" : "k") : -1;
    const focus = selected >= 0 ? Cube.xyz(selected)[2] : -1;

    // Posts at the corners make the levels read as one cube.
    ctx.strokeStyle = "rgba(190,200,255,.22)";
    ctx.lineWidth = 1;
    for (const x of [-2.5, 2.5]) for (const z of [-2.5, 2.5]) {
      const a = project([x, -2 * spread, z]), b = project([x, 2 * spread, z]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    for (let z = 0; z < 5; z++) {
      const cells = [];
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
        const i = Cube.at(x, y, z);
        cells.push({ i, x, y, p: project(world(x, y, z)) });
      }
      cells.sort((a, b) => a.p.depth - b.p.depth);

      for (const { i, x, y } of cells) {
        const pts = tileCorners(x, y, z);
        const target = targets.find((m) => m.to === i);
        path(pts);
        ctx.fillStyle = COLORS[z];
        ctx.globalAlpha = (x + y + z) % 2 ? 0.08 : 0.2;
        if (z === focus) ctx.globalAlpha += 0.06;
        if (last && (last.from === i || last.to === i)) { ctx.fillStyle = "#ffd166"; ctx.globalAlpha = 0.45; }
        if (target) { ctx.fillStyle = state.board[i] === "." ? "#5ee6a8" : "#ff6b3d"; ctx.globalAlpha = 0.82; }
        if (i === selected) { ctx.fillStyle = "#ffd166"; ctx.globalAlpha = 0.95; }
        if (i === check) { ctx.fillStyle = "#ff3b4e"; ctx.globalAlpha = 0.9; }
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = i === hover ? "#fff" : COLORS[z];
        ctx.lineWidth = i === hover ? 2.5 : 0.8;
        ctx.stroke();
        ctx.globalAlpha = 1;
        hits.push({ i, poly: pts });
      }

      // Level letter beside the near-left edge.
      const tag = project([-3.05, (z - 2) * spread, 2.3]);
      ctx.fillStyle = COLORS[z];
      ctx.font = "700 14px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("ABCDE"[z], tag.x, tag.y + 5);

      for (const { i, p } of cells) {
        const piece = state.board[i];
        if (piece === "." || anim?.to === i) continue;
        drawPiece(piece, p, i);
      }
    }

    // Beams from the selected piece to everywhere it can go.
    if (selected >= 0) {
      const a = project(world(...Cube.xyz(selected)));
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      for (const m of targets) {
        const b = project(world(...Cube.xyz(m.to)));
        ctx.strokeStyle = state.board[m.to] === "." ? "rgba(94,230,168,.75)" : "rgba(255,107,61,.95)";
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, 7); ctx.fill();
      }
      ctx.setLineDash([]);
    }

    if (anim) {
      const t = Math.min(1, (performance.now() - anim.start) / 450);
      const e = t * t * (3 - 2 * t);
      const a = world(...Cube.xyz(anim.from)), b = world(...Cube.xyz(anim.to));
      drawPiece(state.board[anim.to], project(a.map((v, k) => v + (b[k] - v) * e)));
      if (t === 1) anim = null;
    }
  }

  function drawPiece(piece, p, i) {
    const sprite = sprites[code(piece)];
    if (!sprite) return;
    const size = scale * p.f * 1.0;
    ctx.drawImage(sprite, p.x - size / 2, p.y - size * 0.78, size, size);
    if (i !== undefined) hits.push({ i, circle: { x: p.x, y: p.y - size * 0.3, r: size * 0.32 } });
  }

  const inside = (pt, poly) => poly.reduce((hit, a, k) => {
    const b = poly[(k + poly.length - 1) % poly.length];
    return (a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x ? !hit : hit;
  }, false);

  // The cell under the pointer. Legal moves and your own pieces win over empty tiles in front.
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    const pt = { x: e.clientX - r.left, y: e.clientY - r.top };
    const under = hits.filter((h) => (h.circle ? Math.hypot(pt.x - h.circle.x, pt.y - h.circle.y) <= h.circle.r : inside(pt, h.poly))).reverse();
    const best = under.find((h) => targets.some((m) => m.to === h.i))
      ?? under.find((h) => h.circle && Cube.colorOf(state.board[h.i]) === state.turn)
      ?? under[0];
    return best ? best.i : -1;
  }

  // ---------- Flat level boards ----------

  const cells = [];
  for (let z = 4; z >= 0; z--) {
    const box = document.createElement("section");
    box.className = "level";
    box.style.setProperty("--c", COLORS[z]);
    box.innerHTML = `<h2>Level ${"ABCDE"[z]}${z === 4 ? " (top)" : z === 0 ? " (bottom)" : ""}</h2><div class="grid"></div>`;
    for (let y = 4; y >= 0; y--) for (let x = 0; x < 5; x++) {
      const i = Cube.at(x, y, z);
      const b = document.createElement("button");
      b.type = "button";
      b.addEventListener("click", () => choose(i));
      cells[i] = b;
      box.lastChild.appendChild(b);
    }
    $("levels").appendChild(box);
  }

  function drawBoards() {
    const last = history[history.length - 1]?.move;
    const check = Cube.inCheck(state) ? state.board.indexOf(state.turn === "w" ? "K" : "k") : -1;
    cells.forEach((el, i) => {
      const [x, y, z] = Cube.xyz(i);
      const p = state.board[i];
      let cls = "cell" + ((x + y + z) % 2 ? "" : " dark");
      if (last && (last.from === i || last.to === i)) cls += " last";
      if (i === selected) cls += " selected";
      if (i === check) cls += " check";
      if (targets.some((m) => m.to === i)) cls += p === "." ? " target" : " target capture";
      el.className = cls;
      el.innerHTML = p === "." ? "" : `<img src="${uri[code(p)]}" alt="">`;
      el.title = Cube.name(i);
      el.setAttribute("aria-label", Cube.name(i) + (p === "." ? "" : ` ${COLOUR[Cube.colorOf(p)]} ${NAMES[p.toLowerCase()]}`));
    });
  }

  // ---------- Game ----------

  const computerToMove = () => !over && opponent !== "human" && state.turn !== side;
  const key = () => state.board.join("") + state.turn;

  function refresh() {
    let text = opponent === "human" ? `${COLOUR[state.turn]} to move` : "Your move";
    if (Cube.inCheck(state)) text = `Check! ${text}`;
    if (thinking) text = "Computer is thinking…";
    if (over) text = `${over.winner ? `${COLOUR[over.winner]} wins` : "Draw"} by ${over.reason}`;
    $("status").textContent = text;
    $("result-text").textContent = text;
    $("result").hidden = !over;
    $("side-field").hidden = $("opponent").value === "human";
    $("undo").disabled = !history.length || (opponent !== "human" && side === "b" && history.length < 2);
    const p = selected >= 0 ? state.board[selected] : null;
    const last = history[history.length - 1];
    $("hint").textContent = p
      ? `${HELP[p.toLowerCase()]} ${targets.length ? `${targets.length} moves.` : "It can't move right now."}`
      : `${last ? `Last move: ${last.text}. ` : ""}Click a piece, then a glowing square, in the cube or on the level boards. Drag the cube to turn it.`;
    drawBoards();
    drawClocks();
    draw();
  }

  function tick() {
    if (!limit || !lastTick || over) return;
    const now = performance.now();
    clocks[state.turn] = Math.max(0, clocks[state.turn] - (now - lastTick));
    lastTick = now;
    if (!clocks[state.turn]) {
      over = { winner: state.turn === "w" ? "b" : "w", reason: "timeout" };
      clearTimeout(timer);
      thinking = false;
      clearSelection();
      refresh();
    }
  }

  function drawClocks() {
    for (const c of ["w", "b"]) {
      const el = $(`clock-${c}`);
      const total = Math.ceil(clocks[c] / 1000);
      el.querySelector("b").textContent = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
      el.classList.toggle("active", !over && state.turn === c);
      el.hidden = !limit;
    }
  }

  function clearSelection() {
    selected = -1; targets = []; pending = null;
    $("promotion").hidden = true;
  }

  function commit(move) {
    const before = { board: state.board.slice(), turn: state.turn, quiet: state.quiet };
    const piece = state.board[move.from];
    const takes = state.board[move.to] !== ".";
    Cube.make(state, move);
    seen.push(key());
    over = Cube.result(state, seen);
    history.push({ move, before, text: `${NAMES[piece.toLowerCase()]} ${Cube.name(move.from)} ${takes ? "takes" : "to"} ${Cube.name(move.to)}` });
  }

  function play(move) {
    tick();
    if (over) return;
    const clocksBefore = { ...clocks };
    commit(move);
    history[history.length - 1].clocks = clocksBefore;
    lastTick = performance.now(); // clocks start with the first move
    clearSelection();
    anim = { from: move.from, to: move.to, start: performance.now() };
    refresh();
    animate();
    if (computerToMove()) askComputer();
  }

  function askComputer() {
    thinking = true;
    refresh();
    timer = setTimeout(() => {
      thinking = false;
      const move = Cube.best(state, opponent);
      if (move) play(move);
    }, 550);
  }

  function choose(i) {
    if (i < 0 || over || thinking || computerToMove() || pending) return;
    const moves = targets.filter((m) => m.to === i);
    if (moves.length) {
      if (moves[0].promo) { pending = moves; $("promotion").hidden = false; }
      else play(moves[0]);
      return;
    }
    if (i !== selected && Cube.colorOf(state.board[i]) === state.turn) {
      selected = i;
      targets = Cube.legal(state).filter((m) => m.from === i);
    } else clearSelection();
    refresh();
  }

  function reset() {
    clearTimeout(timer);
    thinking = false; anim = null; over = null;
    state = Cube.start();
    history = [];
    seen = [key()];
    clocks = { w: limit, b: limit };
    lastTick = 0;
    clearSelection();
  }

  function newGame() {
    opponent = $("opponent").value;
    side = $("side").value;
    limit = +$("time").value * 1000;
    reset();
    resetView();
    if (computerToMove()) askComputer(); else refresh();
  }

  function undo() {
    if (!history.length) return;
    clearTimeout(timer);
    thinking = false; anim = null; over = null;
    let entry = history.pop();
    seen.pop();
    if (opponent !== "human" && entry.before.turn !== side && history.length) { entry = history.pop(); seen.pop(); }
    state = { ...entry.before, board: entry.before.board.slice() };
    clearSelection();
    clocks = { ...(entry.clocks ?? clocks) };
    lastTick = history.length ? performance.now() : 0;
    if (computerToMove()) askComputer(); else refresh();
  }

  // ---------- Camera and pointer ----------

  let looping = false;
  function animate() {
    if (looping) return;
    looping = true;
    const frame = () => {
      if (spinning) yaw += 0.004;
      draw();
      if (anim || spinning) requestAnimationFrame(frame);
      else { looping = false; draw(); }
    };
    requestAnimationFrame(frame);
  }

  function resetView() {
    yaw = opponent !== "human" && side === "b" ? Math.PI - 0.55 : -0.55;
    pitch = 0.36;
    draw();
  }

  let press = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    press = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, turned: false };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not supported */ }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!press) {
      const i = pick(e);
      if (i !== hover) { hover = i; canvas.style.cursor = i >= 0 ? "pointer" : "grab"; draw(); }
      return;
    }
    // A small wobble still counts as a click; a real drag turns the cube.
    if (!press.turned && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 12) return;
    press.turned = true;
    yaw -= (e.clientX - press.lx) * 0.008;
    pitch = Math.max(0.12, Math.min(1.25, pitch + (e.clientY - press.ly) * 0.006));
    press.lx = e.clientX; press.ly = e.clientY;
    draw();
  });
  canvas.addEventListener("pointerup", (e) => {
    const tap = press && !press.turned;
    press = null;
    if (tap) choose(pick(e));
  });
  canvas.addEventListener("pointercancel", () => (press = null));

  new ResizeObserver(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }).observe(canvas);

  $("spread").addEventListener("input", (e) => { spread = +e.target.value; draw(); });
  $("spin").addEventListener("click", () => { spinning = !spinning; $("spin").textContent = spinning ? "Stop" : "Spin"; animate(); });
  $("reset-view").addEventListener("click", resetView);
  $("new").addEventListener("click", () => {
    if (history.length && !over && !confirm("Start a new game? This one will be lost.")) return;
    newGame();
  });
  $("rematch").addEventListener("click", newGame);
  $("view-board").addEventListener("click", () => ($("result").hidden = true));
  $("undo").addEventListener("click", undo);
  $("opponent").addEventListener("change", () => ($("side-field").hidden = $("opponent").value === "human"));
  for (const b of document.querySelectorAll("[data-promo]")) {
    b.addEventListener("click", () => {
      const move = pending?.find((m) => m.promo === b.dataset.promo);
      if (move) play(move);
    });
  }

  setInterval(() => { tick(); if (!over) drawClocks(); }, 200);
  newGame();
})();
