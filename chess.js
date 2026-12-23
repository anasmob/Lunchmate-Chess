// chess.js — the game screen. Rules and the computer live in engine.js.
(function () {
  const engine = createChessEngine();
  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const pieceSrc = (p) => `pieces/${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg`;
  const NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const COLOR = { w: "White", b: "Black" };
  const POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let state;        // current position
  let history;      // one entry per move played
  let keys;         // position keys, for threefold repetition
  let options;      // { opponent, side, time }
  let clocks;       // milliseconds left { w, b }
  let lastTick = 0; // when the running clock was last charged
  let result = null;
  let selected = -1;
  let targets = []; // legal moves of the selected piece
  let flipped = false;
  let thinking = false;
  let soundOn = load("lm-sound", true);
  let gameId = 0;   // lets late computer replies be ignored

  // ---------- Saved settings ----------

  function load(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value === null ? fallback : value;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
  }

  // ---------- Computer opponent (runs in a background thread) ----------

  let worker = null;

  function startWorker() {
    try {
      const code = `${createChessEngine.toString()}
        const engine = createChessEngine();
        onmessage = ({ data }) => postMessage({
          id: data.id, move: engine.bestMove(data.state, data.level, data.keys)
        });`;
      worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      worker.onmessage = ({ data }) => computerReply(data.id, data.move);
      worker.onerror = () => { worker = null; if (thinking) askComputer(); };
    } catch {
      worker = null;
    }
  }

  const vsComputer = () => options.opponent !== "human";
  const computerToMove = () => !result && vsComputer() && state.turn !== options.side;

  function askComputer() {
    thinking = true;
    render();
    const request = { id: gameId, state, level: options.opponent, keys: keys.slice() };
    setTimeout(() => {
      if (request.id !== gameId) return;
      if (worker) worker.postMessage(request);
      else computerReply(request.id, engine.bestMove(request.state, request.level, request.keys));
    }, 250);
  }

  function computerReply(id, move) {
    if (id !== gameId || result || !move) return;
    thinking = false;
    play(move);
  }

  // Throws away a search that is no longer wanted.
  function cancelComputer() {
    gameId++;
    if (thinking && worker) { worker.terminate(); startWorker(); }
    thinking = false;
  }

  // ---------- Game flow ----------

  function newGame() {
    cancelComputer();
    options = {
      opponent: $("opt-opponent").value,
      side: $("opt-side").value,
      time: +$("opt-time").value,
    };
    save("lm-options", options);
    state = engine.fromFEN(engine.START);
    history = [];
    keys = [engine.positionKey(state)];
    clocks = { w: options.time * 1000, b: options.time * 1000 };
    lastTick = 0;
    result = null;
    flipped = vsComputer() && options.side === "b";
    deselect();
    $("result").hidden = true;
    $("promotion").hidden = true;
    render();
    if (computerToMove()) askComputer();
  }

  function play(move, animate = true) {
    tick();
    if (result) return;
    const san = engine.toSAN(state, move);
    const before = { ...state, board: state.board.slice() };
    const undo = engine.makeMove(state, move);
    history.push({ move, san, before, captured: undo.captured, clocks: { ...clocks } });
    keys.push(engine.positionKey(state));
    lastTick = performance.now(); // clocks start with the first move
    deselect();
    result = engine.gameResult(state, keys);
    render();
    if (animate) slide(move);
    playSound(undo.captured !== ".");
    if (result) finish();
    else if (computerToMove()) askComputer();
  }

  function undoMove() {
    if (!history.length) return;
    cancelComputer();
    // Against the computer, go back to your own previous turn.
    let entry = history.pop();
    keys.pop();
    if (vsComputer() && entry.before.turn !== options.side && history.length) {
      entry = history.pop();
      keys.pop();
    }
    state = { ...entry.before, board: entry.before.board.slice() };
    clocks = { ...entry.clocks };
    lastTick = history.length ? performance.now() : 0;
    result = null;
    deselect();
    $("result").hidden = true;
    $("promotion").hidden = true;
    render();
    if (computerToMove()) askComputer();
  }

  function finish() {
    thinking = false;
    let title = "Draw";
    if (result.winner) {
      title = vsComputer()
        ? (result.winner === options.side ? "You win" : "You lose")
        : `${COLOR[result.winner]} wins`;
    }
    $("result-title").textContent = title;
    $("result-reason").textContent = `By ${result.reason}.`;
    $("result").hidden = false;
    $("promotion").hidden = true;
    render();
  }

  // ---------- Clocks ----------

  function tick() {
    if (!options.time || !lastTick || result) return;
    const now = performance.now();
    clocks[state.turn] = Math.max(0, clocks[state.turn] - (now - lastTick));
    lastTick = now;
    if (clocks[state.turn] === 0) {
      // Running out of time is only a loss if the other side could still mate.
      const other = state.turn === "w" ? "b" : "w";
      const material = state.board.filter((p) => engine.colorOf(p) === other && p.toLowerCase() !== "k");
      const canMate = material.length > 1 || (material.length === 1 && !"nb".includes(material[0].toLowerCase()));
      result = { winner: canMate ? other : null, reason: canMate ? "timeout" : "timeout with too few pieces to mate" };
      cancelComputer();
      deselect();
      finish();
    }
  }

  function formatTime(ms) {
    if (ms < 20000) return (Math.ceil(ms / 100) / 10).toFixed(1);
    const total = Math.ceil(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }

  function renderClocks() {
    for (const [el, color] of playerRows()) {
      const clock = el.querySelector(".clock");
      clock.textContent = options.time ? formatTime(clocks[color]) : "";
      clock.classList.toggle("low", clocks[color] < 30000);
      el.classList.toggle("active", !result && state.turn === color);
    }
  }

  // ---------- Drawing ----------

  const squares = []; // square elements, indexed like the board (0 = a8)

  function buildBoard() {
    for (let i = 0; i < 64; i++) {
      const el = document.createElement("button");
      el.type = "button";
      el.dataset.index = i;
      el.setAttribute("role", "gridcell");
      squares.push(el);
    }
  }

  function orderBoard() {
    const order = squares.map((_, i) => (flipped ? 63 - i : i));
    const focused = document.activeElement;
    order.forEach((index) => boardEl.appendChild(squares[index]));
    if (squares.includes(focused)) focused.focus();
  }

  const canMove = () => !result && !thinking && !computerToMove() && $("promotion").hidden;

  function renderBoard() {
    const first = flipped ? squares[63] : squares[0];
    if (boardEl.firstChild !== first) orderBoard();

    const last = history.length ? history[history.length - 1].move : null;
    const checkedKing = engine.inCheck(state) ? state.board.indexOf(state.turn === "w" ? "K" : "k") : -1;

    squares.forEach((el, i) => {
      const row = Math.floor(i / 8);
      const col = i % 8;
      const piece = state.board[i];
      const target = targets.find((m) => m.to === i);
      const name = engine.squareName(i);

      let cls = "square";
      if ((row + col) % 2) cls += " dark";
      if (last && (last.from === i || last.to === i)) cls += " last";
      if (i === selected) cls += " selected";
      if (i === checkedKing) cls += " check";
      if (target) cls += piece !== "." || target.flag === "ep" ? " target capture" : " target";
      if (canMove() && engine.colorOf(piece) === state.turn) cls += " movable";
      el.className = cls;
      el.setAttribute("aria-label",
        piece === "." ? name : `${name}, ${COLOR[engine.colorOf(piece)]} ${NAMES[piece.toLowerCase()]}`);

      let html = "";
      if (col === (flipped ? 7 : 0)) html += `<span class="coord rank">${8 - row}</span>`;
      if (row === (flipped ? 0 : 7)) html += `<span class="coord file">${name[0]}</span>`;
      if (piece !== ".") html += `<img class="piece" src="${pieceSrc(piece)}" alt="" draggable="false">`;
      el.innerHTML = html;
    });
  }

  function playerRows() {
    const top = flipped ? "w" : "b";
    return [[$("player-top"), top], [$("player-bottom"), top === "w" ? "b" : "w"]];
  }

  function renderPlayers() {
    const taken = { w: [], b: [] }; // pieces each colour has captured
    let lead = 0; // material balance, positive = white ahead
    for (const h of history) if (h.captured !== ".") taken[h.before.turn].push(h.captured);
    for (const p of state.board) {
      const value = POINTS[p.toLowerCase()];
      if (value) lead += p === p.toUpperCase() ? value : -value;
    }
    for (const [el, color] of playerRows()) {
      let name = COLOR[color];
      if (vsComputer()) name = color === options.side ? "You" : `Computer (${options.opponent})`;
      el.querySelector(".player-name").textContent = name;
      const ahead = color === "w" ? lead : -lead;
      el.querySelector(".captured").innerHTML =
        taken[color]
          .sort((a, b) => POINTS[a.toLowerCase()] - POINTS[b.toLowerCase()])
          .map((p) => `<img src="${pieceSrc(p)}" alt="${NAMES[p.toLowerCase()]}">`)
          .join("") + (ahead > 0 ? `<b>+${ahead}</b>` : "");
    }
  }

  function renderMoves() {
    const list = $("moves");
    let html = "";
    for (let i = 0; i < history.length; i += 2) {
      html += `<li><span>${i / 2 + 1}.</span><span>${history[i].san}</span><span>${history[i + 1]?.san ?? ""}</span></li>`;
    }
    list.innerHTML = html;
    list.scrollTop = list.scrollHeight;
  }

  function statusText() {
    if (result) return result.winner ? `${COLOR[result.winner]} wins` : "Draw";
    if (thinking) return "Computer is thinking…";
    const who = vsComputer() ? "Your move" : `${COLOR[state.turn]} to move`;
    return engine.inCheck(state) ? `Check — ${who.toLowerCase()}` : who;
  }

  function render() {
    renderBoard();
    renderPlayers();
    renderClocks();
    renderMoves();
    $("status").textContent = statusText();
    $("undo").disabled = !history.length || (vsComputer() && options.side === "b" && history.length < 2);
  }

  // Glides the piece from its old square to the new one.
  function slide(move) {
    if (reducedMotion) return;
    const moveOne = (from, to) => {
      const img = squares[to].querySelector(".piece");
      if (!img) return;
      const a = squares[from].getBoundingClientRect();
      const b = squares[to].getBoundingClientRect();
      img.animate(
        [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: "none" }],
        { duration: 180, easing: "ease-out" }
      );
    };
    moveOne(move.from, move.to);
    if (move.flag === "castle") {
      const kingSide = move.to > move.from;
      moveOne(kingSide ? move.from + 3 : move.from - 4, kingSide ? move.from + 1 : move.from - 1);
    }
  }

  function playSound(capture) {
    if (!soundOn) return;
    const audio = $("move-sound");
    audio.currentTime = 0;
    audio.playbackRate = capture ? 0.75 : 1; // captures sound heavier
    audio.preservesPitch = false;
    audio.play().catch(() => {});
  }

  // ---------- Input: click, drag or keyboard ----------

  function select(i) {
    selected = i;
    targets = engine.legalMoves(state).filter((m) => m.from === i);
    renderBoard();
  }

  function deselect() {
    selected = -1;
    targets = [];
  }

  // Tries to move the selected piece to square `to`.
  function moveTo(to, animate) {
    const matches = targets.filter((m) => m.to === to);
    if (!matches.length) return false;
    if (matches[0].promo) askPromotion(matches, animate);
    else play(matches[0], animate);
    return true;
  }

  function askPromotion(moves, animate) {
    const box = $("promotion").querySelector(".promotion-choices");
    box.innerHTML = "";
    for (const move of moves) {
      const button = document.createElement("button");
      button.type = "button";
      const code = state.turn === "w" ? move.promo.toUpperCase() : move.promo;
      button.innerHTML = `<img src="${pieceSrc(code)}" alt="${NAMES[move.promo]}">`;
      button.onclick = () => { $("promotion").hidden = true; play(move, animate); };
      box.appendChild(button);
    }
    $("promotion").hidden = false;
    box.firstChild.focus();
  }

  function activate(i) {
    if (!canMove()) return;
    if (selected >= 0 && moveTo(i, true)) return;
    if (engine.colorOf(state.board[i]) === state.turn && i !== selected) select(i);
    else { deselect(); renderBoard(); }
  }

  let drag = null;
  let ignoreClick = false;

  boardEl.addEventListener("pointerdown", (e) => {
    ignoreClick = false;
    const square = e.target.closest(".square");
    if (!square || e.button !== 0 || !canMove()) return;
    const i = +square.dataset.index;
    if (engine.colorOf(state.board[i]) !== state.turn) return;
    drag = { from: i, x: e.clientX, y: e.clientY, ghost: null, wasSelected: selected === i };
    select(i);
  });

  const squareUnder = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest(".square");

  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      const img = squares[drag.from].querySelector(".piece");
      if (!img) return;
      drag.ghost = img.cloneNode();
      drag.ghost.className = "ghost";
      drag.ghost.style.width = drag.ghost.style.height = `${squares[0].offsetWidth}px`;
      document.body.appendChild(drag.ghost);
      img.classList.add("lifted");
    }
    drag.ghost.style.left = `${e.clientX}px`;
    drag.ghost.style.top = `${e.clientY}px`;
    squares.forEach((sq) => sq.classList.remove("over"));
    const over = squareUnder(e);
    if (over?.classList.contains("target")) over.classList.add("over");
  });

  function endDrag(e, cancelled) {
    if (!drag) return;
    const { ghost, from, wasSelected } = drag;
    drag = null;
    ignoreClick = true;
    ghost?.remove();
    const square = cancelled ? null : squareUnder(e);
    if (ghost) {
      // Dropped after dragging: move if legal, otherwise the piece goes back.
      if (!square || !canMove() || !moveTo(+square.dataset.index, false)) renderBoard();
    } else if (wasSelected) {
      deselect();
      renderBoard();
    } else if (square && +square.dataset.index !== from) {
      renderBoard();
    }
  }

  window.addEventListener("pointerup", (e) => endDrag(e, false));
  window.addEventListener("pointercancel", (e) => endDrag(e, true));

  boardEl.addEventListener("click", (e) => {
    // Pointer presses on your own pieces were already handled above.
    if (ignoreClick && e.detail > 0) { ignoreClick = false; return; }
    const square = e.target.closest(".square");
    if (square) activate(+square.dataset.index);
  });

  // Arrow keys move around the board; Enter or Space picks and places.
  boardEl.addEventListener("keydown", (e) => {
    const step = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") { deselect(); renderBoard(); return; }
    if (!step) return;
    e.preventDefault();
    const i = +document.activeElement.dataset.index;
    const next = i + (flipped ? -step : step);
    const sameRow = Math.abs(step) === 8 || Math.floor(next / 8) === Math.floor(i / 8);
    if (next >= 0 && next < 64 && sameRow) squares[next].focus();
  });

  // ---------- Buttons ----------

  const showSideChoice = () => { $("side-field").hidden = $("opt-opponent").value === "human"; };
  const soundLabel = () => {
    $("sound").textContent = soundOn ? "Sound on" : "Sound off";
    $("sound").setAttribute("aria-pressed", soundOn);
  };

  $("setup").addEventListener("submit", (e) => {
    e.preventDefault();
    if (history.length && !result && !confirm("Start a new game? This one will be lost.")) return;
    newGame();
  });
  $("opt-opponent").addEventListener("change", showSideChoice);
  $("undo").addEventListener("click", undoMove);
  $("flip").addEventListener("click", () => { flipped = !flipped; render(); });
  $("sound").addEventListener("click", () => { soundOn = !soundOn; save("lm-sound", soundOn); soundLabel(); });
  $("rematch").addEventListener("click", newGame);
  $("view-board").addEventListener("click", () => { $("result").hidden = true; });

  const saved = load("lm-options", null);
  if (saved) {
    $("opt-opponent").value = saved.opponent;
    $("opt-side").value = saved.side;
    $("opt-time").value = saved.time;
  }

  buildBoard();
  startWorker();
  showSideChoice();
  soundLabel();
  newGame();
  setInterval(() => { tick(); if (!result) renderClocks(); }, 100);
})();
