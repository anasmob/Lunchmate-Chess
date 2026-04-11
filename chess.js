// chess.js — LunchMate Chess (rules, UI, timers, AI)
const board = document.getElementById("chessboard");

const initialPosition = [
  ["br", "bknight", "bb", "bq", "bking", "bb", "bknight", "br"],
  ["bp", "bp", "bp", "bp", "bp", "bp", "bp", "bp"],
  [" ", " ", " ", " ", " ", " ", " ", " "],
  [" ", " ", " ", " ", " ", " ", " ", " "],
  [" ", " ", " ", " ", " ", " ", " ", " "],
  [" ", " ", " ", " ", " ", " ", " ", " "],
  ["wp", "wp", "wp", "wp", "wp", "wp", "wp", "wp"],
  ["wr", "wknight", "wb", "wq", "wking", "wb", "wknight", "wr"],
];

let boardState = [];
let currentPlayer = "white";
let selectedPiece = null;
let selectedSquare = null;

let castlingRights = { w: { K: true, Q: true }, b: { K: true, Q: true } };
let enPassantSquare = null;
let gameOver = false;
let gameMode = "hotseat";

let whiteTime = 600;
let blackTime = 600;
let gameTimer = null;

function cloneBoard(state) {
  return state.map((r) => r.slice());
}

function pieceColorFromCode(code) {
  if (code === " ") return null;
  return code[0] === "w" ? "white" : "black";
}

function pieceTypeFromCode(code) {
  if (code === " ") return null;
  return code.slice(1);
}

function isInBounds(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

function findKingPosition(color, state) {
  const kingCode = color[0] + "king";
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if (state[row][col] === kingCode) return { row, col };
    }
  }
  return null;
}

function findValidMovesForPiece(row, col, state) {
  const pieceCode = state[row][col];
  if (pieceCode === " ") return [];
  const pieceType = pieceTypeFromCode(pieceCode);
  const pColor = pieceColorFromCode(pieceCode);
  switch (pieceType) {
    case "p":
      return calculatePawnMoves(row, col, pColor, state);
    case "knight":
      return calculateKnightMoves(row, col, pColor, state);
    case "king":
      return calculateKingMoves(row, col, pColor, state, true);
    case "r":
      return calculateRookMoves(row, col, pColor, state);
    case "b":
      return calculateBishopMoves(row, col, pColor, state);
    case "q":
      return calculateQueenMoves(row, col, pColor, state);
    default:
      return [];
  }
}

function isSquareAttacked(row, col, byColor, state) {
  const prefix = byColor === "white" ? "w" : "b";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const pc = state[r][c];
      if (pc === " " || pc[0] !== prefix) continue;
      const moves = getPseudoMovesForAttack(r, c, state);
      for (const m of moves) {
        if (m.row === row && m.col === col) return true;
      }
    }
  }
  return false;
}

function getPseudoMovesForAttack(row, col, state) {
  const pieceCode = state[row][col];
  if (pieceCode === " ") return [];
  const pieceType = pieceTypeFromCode(pieceCode);
  const pColor = pieceColorFromCode(pieceCode);
  switch (pieceType) {
    case "p":
      return calculatePawnAttacks(row, col, pColor, state);
    case "knight":
      return calculateKnightMoves(row, col, pColor, state);
    case "king":
      return calculateKingMoves(row, col, pColor, state, false);
    case "r":
      return calculateRookMoves(row, col, pColor, state);
    case "b":
      return calculateBishopMoves(row, col, pColor, state);
    case "q":
      return calculateQueenMoves(row, col, pColor, state);
    default:
      return [];
  }
}

function calculatePawnAttacks(row, col, pieceColor, state) {
  const moves = [];
  const dir = pieceColor === "white" ? -1 : 1;
  for (const dc of [-1, 1]) {
    const nr = row + dir;
    const nc = col + dc;
    if (!isInBounds(nr, nc)) continue;
    const t = state[nr][nc];
    if (t !== " " && t[0] !== pieceColor[0]) moves.push({ row: nr, col: nc });
  }
  return moves;
}

function calculatePawnMoves(row, col, pieceColor, state) {
  const moves = [];
  const dir = pieceColor === "white" ? -1 : 1;
  const startRow = pieceColor === "white" ? 6 : 1;

  if (isInBounds(row + dir, col) && state[row + dir][col] === " ") {
    moves.push({ row: row + dir, col });
    if (row === startRow && state[row + 2 * dir][col] === " ") {
      moves.push({ row: row + 2 * dir, col });
    }
  }

  for (const dc of [-1, 1]) {
    const nr = row + dir;
    const nc = col + dc;
    if (!isInBounds(nr, nc)) continue;
    const t = state[nr][nc];
    if (t !== " " && t[0] !== pieceColor[0]) moves.push({ row: nr, col: nc });
  }

  if (enPassantSquare) {
    const ep = enPassantSquare;
    if (
      state[ep.row][ep.col] === " " &&
      ep.row === row + dir &&
      Math.abs(ep.col - col) === 1
    ) {
      const victim = state[row][ep.col];
      if (
        victim !== " " &&
        victim[0] !== pieceColor[0] &&
        pieceTypeFromCode(victim) === "p"
      ) {
        moves.push({ row: ep.row, col: ep.col, enPassant: true });
      }
    }
  }

  return moves;
}

function calculateKnightMoves(row, col, pieceColor, state) {
  const offsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  return movesFromOffsets(row, col, pieceColor, offsets, state);
}

function calculateKingMoves(row, col, pieceColor, state, includeCastling) {
  const offsets = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1],
  ];
  let moves = movesFromOffsets(row, col, pieceColor, offsets, state);

  if (!includeCastling) return moves;

  const prefix = pieceColor === "white" ? "w" : "b";
  const homeRow = pieceColor === "white" ? 7 : 0;
  if (row !== homeRow || col !== 4) return moves;
  if (isKingInCheck(pieceColor, state)) return moves;

  const rights = castlingRights[prefix === "w" ? "w" : "b"];
  if (rights.K) {
    if (
      state[homeRow][5] === " " &&
      state[homeRow][6] === " " &&
      state[homeRow][7] === prefix + "r" &&
      !isSquareAttacked(homeRow, 5, pieceColor === "white" ? "black" : "white", state) &&
      !isSquareAttacked(homeRow, 6, pieceColor === "white" ? "black" : "white", state)
    ) {
      moves.push({ row: homeRow, col: 6, castle: "K" });
    }
  }
  if (rights.Q) {
    if (
      state[homeRow][3] === " " &&
      state[homeRow][2] === " " &&
      state[homeRow][1] === " " &&
      state[homeRow][0] === prefix + "r" &&
      !isSquareAttacked(homeRow, 3, pieceColor === "white" ? "black" : "white", state) &&
      !isSquareAttacked(homeRow, 2, pieceColor === "white" ? "black" : "white", state)
    ) {
      moves.push({ row: homeRow, col: 2, castle: "Q" });
    }
  }

  return moves;
}

function calculateRookMoves(row, col, pieceColor, state) {
  return calculateSliderMoves(row, col, pieceColor, [
    [-1, 0], [1, 0], [0, -1], [0, 1],
  ], state);
}

function calculateBishopMoves(row, col, pieceColor, state) {
  return calculateSliderMoves(row, col, pieceColor, [
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ], state);
}

function calculateQueenMoves(row, col, pieceColor, state) {
  return calculateSliderMoves(row, col, pieceColor, [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ], state);
}

function movesFromOffsets(row, col, pieceColor, offsets, state) {
  const moves = [];
  const my = pieceColor[0];
  for (const [dr, dc] of offsets) {
    const nr = row + dr;
    const nc = col + dc;
    if (!isInBounds(nr, nc)) continue;
    const t = state[nr][nc];
    if (t === " ") moves.push({ row: nr, col: nc });
    else if (t[0] !== my) moves.push({ row: nr, col: nc });
  }
  return moves;
}

function calculateSliderMoves(row, col, pieceColor, directions, state) {
  const moves = [];
  const my = pieceColor[0];
  for (const [dr, dc] of directions) {
    let cr = row + dr;
    let cc = col + dc;
    while (isInBounds(cr, cc)) {
      const t = state[cr][cc];
      if (t === " ") {
        moves.push({ row: cr, col: cc });
      } else {
        if (t[0] !== my) moves.push({ row: cr, col: cc });
        break;
      }
      cr += dr;
      cc += dc;
    }
  }
  return moves;
}

function isKingInCheck(kingColor, state) {
  const kingPos = findKingPosition(kingColor, state);
  if (!kingPos) return false;
  const opp = kingColor === "white" ? "black" : "white";
  return isSquareAttacked(kingPos.row, kingPos.col, opp, state);
}

function filterLegalMoves(row, col, state) {
  const pieceCode = state[row][col];
  if (pieceCode === " ") return [];
  const color = pieceColorFromCode(pieceCode);
  const raw = findValidMovesForPiece(row, col, state);
  const legal = [];
  for (const m of raw) {
    const next = applyMoveToBoard(state, row, col, m.row, m.col, m);
    if (!isKingInCheck(color, next)) legal.push(m);
  }
  return legal;
}

function getAllLegalMoves(color, state) {
  const prefix = color === "white" ? "w" : "b";
  const out = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const pc = state[r][c];
      if (pc === " " || pc[0] !== prefix) continue;
      const moves = filterLegalMoves(r, c, state);
      for (const m of moves) {
        out.push({ fromRow: r, fromCol: c, toRow: m.row, toCol: m.col, meta: m });
      }
    }
  }
  return out;
}

function applyMoveToBoard(state, fromRow, fromCol, toRow, toCol, meta) {
  const next = cloneBoard(state);
  const piece = next[fromRow][fromCol];
  const prefix = piece[0];
  const type = pieceTypeFromCode(piece);

  if (meta && meta.enPassant) {
    next[toRow][toCol] = piece;
    next[fromRow][fromCol] = " ";
    next[fromRow][toCol] = " ";
    return next;
  }

  if (meta && meta.castle === "K") {
    const hr = fromRow;
    next[hr][6] = prefix + "king";
    next[hr][5] = prefix + "r";
    next[hr][4] = " ";
    next[hr][7] = " ";
    return next;
  }

  if (meta && meta.castle === "Q") {
    const hr = fromRow;
    next[hr][2] = prefix + "king";
    next[hr][3] = prefix + "r";
    next[hr][4] = " ";
    next[hr][0] = " ";
    return next;
  }

  next[toRow][toCol] = piece;
  next[fromRow][fromCol] = " ";

  if (type === "p") {
    const promoRank = prefix === "w" ? 0 : 7;
    if (toRow === promoRank) {
      next[toRow][toCol] = prefix + "q";
    }
  }

  return next;
}

function isCheckmate(kingColor, state) {
  if (!isKingInCheck(kingColor, state)) return false;
  return getAllLegalMoves(kingColor, state).length === 0;
}

function isStalemate(kingColor, state) {
  if (isKingInCheck(kingColor, state)) return false;
  return getAllLegalMoves(kingColor, state).length === 0;
}

function isInsufficientMaterial(state) {
  const pieces = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state[r][c];
      if (p !== " ") pieces.push(p);
    }
  }
  if (pieces.length <= 2) return true;
  const nonKings = pieces.filter((p) => !p.endsWith("king"));
  if (nonKings.length === 0) return true;
  if (nonKings.length === 1) {
    const t = pieceTypeFromCode(nonKings[0]);
    if (t === "b" || t === "knight") return true;
  }
  if (nonKings.length === 2) {
    const wB = nonKings.filter((p) => p[0] === "w");
    const bB = nonKings.filter((p) => p[0] === "b");
    if (wB.length === 1 && bB.length === 1) {
      const t1 = pieceTypeFromCode(wB[0]);
      const t2 = pieceTypeFromCode(bB[0]);
      if ((t1 === "b" || t1 === "knight") && (t2 === "b" || t2 === "knight")) return true;
    }
  }
  return false;
}

function updateCastlingRights(fromRow, fromCol, toRow, toCol, piece, captured, stateBefore) {
  const pr = piece[0];
  if (piece.endsWith("king")) {
    castlingRights[pr].K = false;
    castlingRights[pr].Q = false;
  }
  if (piece.endsWith("r")) {
    const hr = pr === "w" ? 7 : 0;
    if (fromRow === hr && fromCol === 0) castlingRights[pr].Q = false;
    if (fromRow === hr && fromCol === 7) castlingRights[pr].K = false;
  }
  if (captured && captured.endsWith("r")) {
    const hr = captured[0] === "w" ? 7 : 0;
    if (toRow === hr && toCol === 0) castlingRights[captured[0]].Q = false;
    if (toRow === hr && toCol === 7) castlingRights[captured[0]].K = false;
  }
}

function playSound(kind) {
  const id = kind === "capture" ? "captureSound" : "moveSound";
  const el = document.getElementById(id) || document.getElementById("moveSound");
  if (el) {
    el.currentTime = 0;
    el.play().catch(() => {});
  }
}

function appendMoveLog(line) {
  const log = document.getElementById("move-log");
  if (!log) return;
  const p = document.createElement("div");
  p.className = "move-log-line";
  p.textContent = line;
  log.appendChild(p);
  log.scrollTop = log.scrollHeight;
}

function clearMoveLog() {
  const log = document.getElementById("move-log");
  if (log) log.innerHTML = "";
}

let moveCounter = 1;

function formatMoveNotation(fromRow, fromCol, toRow, toCol, piece, captured) {
  const files = "abcdefgh";
  const fr = 8 - fromRow;
  const tr = 8 - toRow;
  const ptype = pieceTypeFromCode(piece);
  let sym = "";
  if (ptype === "p") {
    sym = captured ? files[fromCol] + "x" : "";
    return sym + files[toCol] + tr;
  }
  const map = { knight: "N", bishop: "B", rook: "R", queen: "Q", king: "K" };
  sym = map[ptype] || "";
  const cap = captured ? "x" : "";
  return sym + cap + files[toCol] + tr;
}

function syncDomFromState() {
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = document.querySelector(
        `.square[data-row="${row}"][data-col="${col}"]`
      );
      if (!sq) continue;
      sq.innerHTML = "";
      const code = boardState[row][col];
      if (code !== " ") placePiece(code, sq);
    }
  }
}

function placePiece(pieceCode, square) {
  const img = document.createElement("img");
  img.src = `pieces/${pieceCode}.png`;
  img.alt = pieceCode;
  img.classList.add("piece");
  square.appendChild(img);
}

function clearHighlights() {
  document.querySelectorAll(".square").forEach((sq) => {
    sq.classList.remove("selected", "highlight");
  });
  selectedPiece = null;
  selectedSquare = null;
}

function highlightSquares(moves) {
  moves.forEach((move) => {
    const square = document.querySelector(
      `.square[data-row="${move.row}"][data-col="${move.col}"]`
    );
    if (square) square.classList.add("highlight");
  });
}

function updateStatus(message) {
  const el = document.getElementById("game-status");
  if (el) el.textContent = message;
}

function updateTimerDisplay() {
  const wEl = document.getElementById("white-time");
  const bEl = document.getElementById("black-time");
  const fmt = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };
  if (wEl) wEl.textContent = fmt(whiteTime);
  if (bEl) bEl.textContent = fmt(blackTime);
  const wt = document.querySelector(".white-timer");
  const bt = document.querySelector(".black-timer");
  if (wt) wt.classList.toggle("active", currentPlayer === "white");
  if (bt) bt.classList.toggle("active", currentPlayer === "black");
}

function startTimer() {
  clearInterval(gameTimer);
  updateTimerDisplay();
  gameTimer = setInterval(() => {
    if (gameOver) return;
    if (currentPlayer === "white") whiteTime--;
    else blackTime--;
    updateTimerDisplay();
    if (whiteTime <= 0) {
      gameOver = true;
      clearInterval(gameTimer);
      showVictoryPopup("Time's up! Black wins on time.", "black");
    } else if (blackTime <= 0) {
      gameOver = true;
      clearInterval(gameTimer);
      showVictoryPopup("Time's up! White wins on time.", "white");
    }
  }, 1000);
}

function resetTimers() {
  clearInterval(gameTimer);
  gameTimer = null;
  whiteTime = 600;
  blackTime = 600;
  updateTimerDisplay();
}

function showVictoryPopup(message, winner) {
  const popup = document.getElementById("victory-popup");
  const title = document.getElementById("popup-title");
  const msg = document.getElementById("popup-message");
  if (!popup) return;
  if (winner === "draw") {
    title.textContent = "Draw";
  } else {
    title.textContent = winner === "white" ? "White wins!" : "Black wins!";
  }
  msg.textContent = message;
  popup.style.display = "flex";
  document.querySelector("header")?.classList.add("celebrating");
  createConfetti();
}

function hideVictoryPopup() {
  const popup = document.getElementById("victory-popup");
  if (popup) popup.style.display = "none";
  document.querySelector("header")?.classList.remove("celebrating");
}

function createConfetti() {
  const emojis = ["🎉", "🎊", "🥳", "🏆", "✨", "⭐", "🎯", "👑"];
  for (let i = 0; i < 30; i++) {
    const emoji = document.createElement("div");
    emoji.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    emoji.style.cssText =
      "position:fixed;font-size:2rem;left:" +
      Math.random() * 100 +
      "vw;top:-50px;z-index:9999;pointer-events:none;";
    document.body.appendChild(emoji);
    const duration = 2 + Math.random() * 2;
    emoji.animate(
      [
        { transform: "translateY(0) rotate(0deg)", opacity: 1 },
        { transform: "translateY(100vh) rotate(360deg)", opacity: 0 },
      ],
      { duration: duration * 1000, easing: "cubic-bezier(0.1, 0.8, 0.1, 1)" }
    );
    setTimeout(() => emoji.remove(), duration * 1000);
  }
}

function initializeGame() {
  gameOver = false;
  boardState = cloneBoard(initialPosition);
  currentPlayer = "white";
  castlingRights = { w: { K: true, Q: true }, b: { K: true, Q: true } };
  enPassantSquare = null;
  selectedPiece = null;
  selectedSquare = null;
  moveCounter = 1;
  clearMoveLog();
  clearHighlights();

  board.innerHTML = "";
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      createSquare(row, col);
    }
  }

  updateStatus("White's turn");
  resetTimers();
  startTimer();
  syncGameModeUI();
}

function createSquare(row, col) {
  const square = document.createElement("div");
  square.classList.add("square");
  square.classList.add((row + col) % 2 === 0 ? "white" : "black");
  square.dataset.row = row;
  square.dataset.col = col;
  const code = boardState[row][col];
  if (code !== " ") placePiece(code, square);
  square.addEventListener("click", () => handleSquareClick(square, row, col));
  board.appendChild(square);
}

function isPieceCurrentPlayer(pieceCode) {
  return pieceCode[0] === currentPlayer[0];
}

function handleSquareClick(square, row, col) {
  if (gameOver) return;
  if (gameMode === "ai" && currentPlayer === "black") return;

  const clicked = boardState[row][col];
  if (clicked !== " " && isPieceCurrentPlayer(clicked)) {
    clearHighlights();
    selectedPiece = square.querySelector("img");
    selectedSquare = square;
    square.classList.add("selected");
    highlightSquares(filterLegalMoves(row, col, boardState));
    return;
  }

  if (selectedSquare) attemptMove(square, row, col);
}

function attemptMove(targetSquare, targetRow, targetCol) {
  if (!selectedSquare || !targetSquare.classList.contains("highlight")) {
    clearHighlights();
    return;
  }

  const sourceRow = parseInt(selectedSquare.dataset.row, 10);
  const sourceCol = parseInt(selectedSquare.dataset.col, 10);
  const legal = filterLegalMoves(sourceRow, sourceCol, boardState);
  const meta = legal.find(
    (m) => m.row === targetRow && m.col === targetCol
  );
  if (!meta) {
    clearHighlights();
    return;
  }

  executeMove(sourceRow, sourceCol, targetRow, targetCol, meta, false);
}

function promptPromotion(prefix) {
  const choice = prompt(
    "Promote pawn to: (Q)ueen, (R)ook, (B)ishop, (K)night?",
    "Q"
  );
  const c = (choice || "Q").toUpperCase();
  if (c === "R") return prefix + "r";
  if (c === "B") return prefix + "b";
  if (c === "K") return prefix + "knight";
  return prefix + "q";
}

function executeMove(fromRow, fromCol, toRow, toCol, meta, fromAI) {
  const moving = boardState[fromRow][fromCol];
  const captured = boardState[toRow][toCol];
  const color = pieceColorFromCode(moving);
  const prefix = moving[0];

  let notationExtra = null;

  enPassantSquare = null;

  if (meta.enPassant) {
    boardState[toRow][toCol] = moving;
    boardState[fromRow][fromCol] = " ";
    boardState[fromRow][toCol] = " ";
  } else if (meta.castle === "K") {
    const hr = fromRow;
    boardState[hr][6] = prefix + "king";
    boardState[hr][5] = prefix + "r";
    boardState[hr][4] = " ";
    boardState[hr][7] = " ";
  } else if (meta.castle === "Q") {
    const hr = fromRow;
    boardState[hr][2] = prefix + "king";
    boardState[hr][3] = prefix + "r";
    boardState[hr][4] = " ";
    boardState[hr][0] = " ";
  } else {
    boardState[toRow][toCol] = moving;
    boardState[fromRow][fromCol] = " ";
    if (moving.endsWith("p")) {
      const promo = prefix === "w" ? 0 : 7;
      if (toRow === promo) {
        const newCode = fromAI ? prefix + "q" : promptPromotion(prefix);
        boardState[toRow][toCol] = newCode;
        notationExtra = "=" + newCode.slice(1).toUpperCase();
      }
    }
  }

  const doublePush =
    moving.endsWith("p") && Math.abs(toRow - fromRow) === 2;
  if (doublePush) {
    enPassantSquare = { row: (fromRow + toRow) >> 1, col: fromCol };
  }

  updateCastlingRights(fromRow, fromCol, toRow, toCol, moving, captured, boardState);

  const cap = meta.enPassant || (captured && captured !== " ");
  playSound(cap ? "capture" : "move");

  syncDomFromState();
  clearHighlights();

  const opp = color === "white" ? "black" : "white";
  const pieceForNotation = moving;

  if (color === "black") {
    const note = formatMoveNotation(
      fromRow,
      fromCol,
      toRow,
      toCol,
      pieceForNotation,
      cap
    );
    appendMoveLog(`${moveCounter}. ... ${note}${notationExtra ? notationExtra : ""}`);
    moveCounter++;
  } else {
    const note = formatMoveNotation(
      fromRow,
      fromCol,
      toRow,
      toCol,
      pieceForNotation,
      cap
    );
    appendMoveLog(`${moveCounter}. ${note}${notationExtra ? notationExtra : ""}`);
  }

  if (isKingInCheck(opp, boardState)) playSound("move");

  if (isCheckmate(opp, boardState)) {
    gameOver = true;
    clearInterval(gameTimer);
    showVictoryPopup(`Checkmate! ${color} wins.`, color[0] === "w" ? "white" : "black");
    return;
  }

  if (isStalemate(opp, boardState)) {
    gameOver = true;
    clearInterval(gameTimer);
    showVictoryPopup("Stalemate — draw.", "draw");
    return;
  }

  if (isInsufficientMaterial(boardState)) {
    gameOver = true;
    clearInterval(gameTimer);
    showVictoryPopup("Draw — insufficient material.", "draw");
    return;
  }

  if (isKingInCheck(opp, boardState)) {
    updateStatus(`Check! ${opp.charAt(0).toUpperCase() + opp.slice(1)} to move.`);
  } else {
    updateStatus(`${opp.charAt(0).toUpperCase() + opp.slice(1)}'s turn`);
  }

  currentPlayer = opp;
  updateTimerDisplay();

  if (gameMode === "ai" && currentPlayer === "black" && !gameOver) {
    setTimeout(() => runAIMove(), 400);
  }
}

function runAIMove() {
  if (gameOver || gameMode !== "ai" || currentPlayer !== "black") return;

  const moves = getAllLegalMoves("black", boardState);
  if (moves.length === 0) return;

  const captureMoves = moves.filter(
    (m) => boardState[m.toRow][m.toCol] !== " " || m.meta.enPassant
  );
  const checkMoves = moves.filter((m) => {
    const next = applyMoveToBoard(
      boardState,
      m.fromRow,
      m.fromCol,
      m.toRow,
      m.toCol,
      m.meta
    );
    return isKingInCheck("white", next);
  });

  let pick;
  if (checkMoves.length) pick = checkMoves[Math.floor(Math.random() * checkMoves.length)];
  else if (captureMoves.length)
    pick = captureMoves[Math.floor(Math.random() * captureMoves.length)];
  else pick = moves[Math.floor(Math.random() * moves.length)];

  executeMove(pick.fromRow, pick.fromCol, pick.toRow, pick.toCol, pick.meta, true);
}

function syncGameModeUI() {
  const hot = document.getElementById("mode-hotseat");
  const ai = document.getElementById("mode-ai");
  if (!hot || !ai) return;
  const isHot = gameMode === "hotseat";
  hot.classList.toggle("is-active", isHot);
  ai.classList.toggle("is-active", !isHot);
  hot.setAttribute("aria-pressed", isHot ? "true" : "false");
  ai.setAttribute("aria-pressed", isHot ? "false" : "true");
}

function setGameMode(mode) {
  if (mode === gameMode) {
    syncGameModeUI();
    return;
  }
  gameMode = mode;
  initializeGame();
}

document.getElementById("popup-new-game")?.addEventListener("click", () => {
  hideVictoryPopup();
  initializeGame();
});

document.getElementById("popup-close")?.addEventListener("click", hideVictoryPopup);

document.getElementById("new-game-btn")?.addEventListener("click", initializeGame);

document.getElementById("mode-hotseat")?.addEventListener("click", () => setGameMode("hotseat"));
document.getElementById("mode-ai")?.addEventListener("click", () => setGameMode("ai"));

initializeGame();
