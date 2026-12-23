// engine.js — chess rules and the computer opponent. No DOM code in here.
//
// Everything lives inside one function so the same source can also be
// started in a Web Worker (see chess.js), which keeps the page responsive
// while the computer thinks.
//
// Board: 64 characters, index 0 = a8, 63 = h1.
// Uppercase = white, lowercase = black, "." = empty.
function createChessEngine() {
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const FILES = "abcdefgh";

  const squareName = (i) => FILES[i % 8] + (8 - Math.floor(i / 8));
  const colorOf = (p) => (p === "." ? null : p === p.toUpperCase() ? "w" : "b");
  const other = (c) => (c === "w" ? "b" : "w");

  function fromFEN(fen) {
    const [rows, turn, castle, ep, half, full] = fen.split(" ");
    const board = [];
    for (const ch of rows.replace(/\//g, "")) {
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) board.push(".");
      else board.push(ch);
    }
    return {
      board,
      turn,
      castle: castle === "-" ? "" : castle,
      ep: ep === "-" ? -1 : FILES.indexOf(ep[0]) + (8 - +ep[1]) * 8,
      half: +half || 0,
      full: +full || 1,
    };
  }

  // Identifies a position for the threefold repetition rule.
  function positionKey(s) {
    // The en passant square only matters if a pawn can actually use it.
    let ep = -1;
    if (s.ep >= 0) {
      const usable = legalMoves(s).some((m) => m.flag === "ep");
      if (usable) ep = s.ep;
    }
    return s.board.join("") + s.turn + s.castle + ep;
  }

  // ---------- Move generation ----------

  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const STRAIGHT = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const ALL = DIAG.concat(STRAIGHT);

  // Precomputed rays and jumps for every square.
  const rays = (i, dirs, max) =>
    dirs.map(([dr, dc]) => {
      const out = [];
      let r = Math.floor(i / 8) + dr;
      let c = (i % 8) + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8 && out.length < max) {
        out.push(r * 8 + c);
        r += dr;
        c += dc;
      }
      return out;
    }).filter((ray) => ray.length);

  const KNIGHT_AT = [], KING_AT = [], DIAG_AT = [], STRAIGHT_AT = [], ALL_AT = [];
  for (let i = 0; i < 64; i++) {
    KNIGHT_AT.push(rays(i, KNIGHT, 1).map((r) => r[0]));
    KING_AT.push(rays(i, ALL, 1).map((r) => r[0]));
    DIAG_AT.push(rays(i, DIAG, 8));
    STRAIGHT_AT.push(rays(i, STRAIGHT, 8));
    ALL_AT.push(rays(i, ALL, 8));
  }

  // Is square `sq` attacked by side `by`?
  function attacked(board, sq, by) {
    const white = by === "w";
    const P = white ? "P" : "p", N = white ? "N" : "n", K = white ? "K" : "k";
    const B = white ? "B" : "b", R = white ? "R" : "r", Q = white ? "Q" : "q";
    const file = sq % 8;
    const behind = white ? sq + 8 : sq - 8; // rank an attacking pawn stands on
    if (behind >= 0 && behind < 64) {
      if (file > 0 && board[behind - 1] === P) return true;
      if (file < 7 && board[behind + 1] === P) return true;
    }
    for (const t of KNIGHT_AT[sq]) if (board[t] === N) return true;
    for (const t of KING_AT[sq]) if (board[t] === K) return true;
    for (const ray of DIAG_AT[sq]) {
      for (const t of ray) {
        if (board[t] === ".") continue;
        if (board[t] === B || board[t] === Q) return true;
        break;
      }
    }
    for (const ray of STRAIGHT_AT[sq]) {
      for (const t of ray) {
        if (board[t] === ".") continue;
        if (board[t] === R || board[t] === Q) return true;
        break;
      }
    }
    return false;
  }

  const inCheck = (s, color = s.turn) =>
    attacked(s.board, s.board.indexOf(color === "w" ? "K" : "k"), other(color));

  // Moves that follow piece movement but may leave the king in check.
  function pseudoMoves(s, capturesOnly) {
    const { board, turn } = s;
    const out = [];
    const add = (from, to, flag, promo) => out.push({ from, to, flag, promo });

    for (let i = 0; i < 64; i++) {
      const piece = board[i];
      if (colorOf(piece) !== turn) continue;
      const type = piece.toLowerCase();

      if (type === "p") {
        const step = turn === "w" ? -8 : 8;
        const startRow = turn === "w" ? 6 : 1;
        const lastRow = turn === "w" ? 0 : 7;
        const file = i % 8;
        const pawnAdd = (to, flag) => {
          if (Math.floor(to / 8) === lastRow) {
            for (const promo of "qrbn") add(i, to, flag, promo);
          } else add(i, to, flag);
        };
        const one = i + step;
        const promoting = Math.floor(one / 8) === lastRow;
        if (board[one] === "." && (!capturesOnly || promoting)) {
          pawnAdd(one);
          if (Math.floor(i / 8) === startRow && board[one + step] === "." && !capturesOnly) {
            add(i, one + step, "double");
          }
        }
        for (const dc of [-1, 1]) {
          if (file + dc < 0 || file + dc > 7) continue;
          const to = one + dc;
          if (colorOf(board[to]) === other(turn)) pawnAdd(to);
          else if (to === s.ep) add(i, to, "ep");
        }
        continue;
      }

      if (type === "n" || type === "k") {
        for (const to of (type === "n" ? KNIGHT_AT : KING_AT)[i]) {
          const c = colorOf(board[to]);
          if (c !== turn && (!capturesOnly || c)) add(i, to);
        }
      } else {
        const lines = type === "b" ? DIAG_AT : type === "r" ? STRAIGHT_AT : ALL_AT;
        for (const ray of lines[i]) {
          for (const to of ray) {
            const c = colorOf(board[to]);
            if (c === turn) break;
            if (!capturesOnly || c) add(i, to);
            if (c) break;
          }
        }
      }

      // Castling: not out of check, not through an attacked square.
      if (type === "k" && !capturesOnly) {
        const home = turn === "w" ? 60 : 4;
        const rook = turn === "w" ? "R" : "r";
        const foe = other(turn);
        const [kSide, qSide] = turn === "w" ? ["K", "Q"] : ["k", "q"];
        if (i !== home || attacked(board, home, foe)) continue;
        if (
          s.castle.includes(kSide) && board[home + 3] === rook &&
          board[home + 1] === "." && board[home + 2] === "." &&
          !attacked(board, home + 1, foe) && !attacked(board, home + 2, foe)
        ) add(i, home + 2, "castle");
        if (
          s.castle.includes(qSide) && board[home - 4] === rook &&
          board[home - 1] === "." && board[home - 2] === "." && board[home - 3] === "." &&
          !attacked(board, home - 1, foe) && !attacked(board, home - 2, foe)
        ) add(i, home - 2, "castle");
      }
    }
    return out;
  }

  // Castling rights lost when a move touches one of these squares.
  const RIGHTS = { 0: "q", 4: "kq", 7: "k", 56: "Q", 60: "KQ", 63: "K" };

  // Plays a move on the state and returns what is needed to take it back.
  function makeMove(s, m) {
    const { board } = s;
    const piece = board[m.from];
    const undo = { castle: s.castle, ep: s.ep, half: s.half, full: s.full, piece, captured: board[m.to] };

    board[m.to] = piece;
    board[m.from] = ".";
    if (m.flag === "ep") {
      const victim = m.to + (s.turn === "w" ? 8 : -8);
      undo.captured = board[victim];
      board[victim] = ".";
    } else if (m.flag === "castle") {
      const kingSide = m.to > m.from;
      const rookFrom = kingSide ? m.from + 3 : m.from - 4;
      const rookTo = kingSide ? m.from + 1 : m.from - 1;
      board[rookTo] = board[rookFrom];
      board[rookFrom] = ".";
    }
    if (m.promo) board[m.to] = s.turn === "w" ? m.promo.toUpperCase() : m.promo;

    for (const sq of [m.from, m.to]) {
      if (RIGHTS[sq]) for (const r of RIGHTS[sq]) s.castle = s.castle.replace(r, "");
    }
    s.ep = m.flag === "double" ? (m.from + m.to) / 2 : -1;
    s.half = piece.toLowerCase() === "p" || undo.captured !== "." ? 0 : s.half + 1;
    if (s.turn === "b") s.full++;
    s.turn = other(s.turn);
    return undo;
  }

  function unmakeMove(s, m, undo) {
    const { board } = s;
    s.turn = other(s.turn);
    board[m.from] = undo.piece;
    board[m.to] = undo.captured;
    if (m.flag === "ep") {
      board[m.to] = ".";
      board[m.to + (s.turn === "w" ? 8 : -8)] = undo.captured;
    } else if (m.flag === "castle") {
      const kingSide = m.to > m.from;
      const rookFrom = kingSide ? m.from + 3 : m.from - 4;
      const rookTo = kingSide ? m.from + 1 : m.from - 1;
      board[rookFrom] = board[rookTo];
      board[rookTo] = ".";
    }
    s.castle = undo.castle;
    s.ep = undo.ep;
    s.half = undo.half;
    s.full = undo.full;
  }

  function legalMoves(s, capturesOnly) {
    const mover = s.turn;
    return pseudoMoves(s, capturesOnly).filter((m) => {
      const undo = makeMove(s, m);
      const ok = !inCheck(s, mover);
      unmakeMove(s, m, undo);
      return ok;
    });
  }

  // ---------- Game results ----------

  // Neither side can possibly checkmate.
  function insufficientMaterial(board) {
    const others = [];
    board.forEach((p, i) => {
      if (p !== "." && p.toLowerCase() !== "k") {
        others.push({ type: p.toLowerCase(), shade: (Math.floor(i / 8) + i) % 2 });
      }
    });
    if (others.length === 0) return true;
    if (others.length === 1) return "nb".includes(others[0].type);
    return others.every((o) => o.type === "b" && o.shade === others[0].shade);
  }

  // `keys` is the list of position keys so far, including the current one.
  function gameResult(s, keys = []) {
    if (legalMoves(s).length === 0) {
      return inCheck(s)
        ? { winner: other(s.turn), reason: "checkmate" }
        : { winner: null, reason: "stalemate" };
    }
    if (insufficientMaterial(s.board)) return { winner: null, reason: "insufficient material" };
    if (s.half >= 100) return { winner: null, reason: "the fifty-move rule" };
    const last = keys[keys.length - 1];
    if (last && keys.filter((k) => k === last).length >= 3) {
      return { winner: null, reason: "threefold repetition" };
    }
    return null;
  }

  // Standard algebraic notation, e.g. Nbd7, exd5, O-O, e8=Q#.
  function toSAN(s, m) {
    const piece = s.board[m.from].toUpperCase();
    const capture = s.board[m.to] !== "." || m.flag === "ep";
    let san;
    if (m.flag === "castle") {
      san = m.to > m.from ? "O-O" : "O-O-O";
    } else if (piece === "P") {
      san = (capture ? FILES[m.from % 8] + "x" : "") + squareName(m.to);
      if (m.promo) san += "=" + m.promo.toUpperCase();
    } else {
      const rivals = legalMoves(s).filter(
        (o) => o.to === m.to && o.from !== m.from && s.board[o.from] === s.board[m.from]
      );
      let which = "";
      if (rivals.length) {
        const name = squareName(m.from);
        if (rivals.every((o) => o.from % 8 !== m.from % 8)) which = name[0];
        else if (rivals.every((o) => Math.floor(o.from / 8) !== Math.floor(m.from / 8))) which = name[1];
        else which = name;
      }
      san = piece + which + (capture ? "x" : "") + squareName(m.to);
    }
    const undo = makeMove(s, m);
    if (inCheck(s)) san += legalMoves(s).length ? "+" : "#";
    unmakeMove(s, m, undo);
    return san;
  }

  // ---------- Computer opponent ----------

  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const MATE = 100000;

  // Bonus for standing near the centre (0 in a corner, 6 in the middle).
  const CENTRE = Array.from({ length: 64 }, (_, i) =>
    Math.round(7 - Math.abs((i % 8) - 3.5) - Math.abs(Math.floor(i / 8) - 3.5))
  );

  // Score from the point of view of the side to move.
  function evaluate(s) {
    const { board } = s;
    let heavy = 0;
    for (const p of board) if ("nbrqNBRQ".includes(p)) heavy += VALUE[p.toLowerCase()];
    const endgame = heavy <= 2600;
    let score = 0;
    for (let i = 0; i < 64; i++) {
      const p = board[i];
      if (p === ".") continue;
      const white = p < "a";
      const type = p.toLowerCase();
      const row = white ? Math.floor(i / 8) : 7 - Math.floor(i / 8); // 7 = own back rank
      const file = i % 8;
      let v = VALUE[type];
      if (type === "p") {
        v += (6 - row) * (endgame ? 14 : 5);
        if ((file === 3 || file === 4) && row <= 4) v += 15;
      } else if (type === "n") v += CENTRE[i] * 8 - 20;
      else if (type === "b") v += CENTRE[i] * 4 - (row === 7 ? 15 : 0);
      else if (type === "r") v += row === 1 ? 20 : 0;
      else if (type === "q") v += CENTRE[i] * 2;
      else if (endgame) v += CENTRE[i] * 8;
      else v += (row === 7 ? 20 : -30) + (file <= 2 || file >= 6 ? 20 : 0);
      score += white ? v : -v;
    }
    return s.turn === "w" ? score : -score;
  }

  function orderMoves(s, moves) {
    const rank = (m) => {
      const victim = s.board[m.to];
      let r = m.promo ? VALUE[m.promo] : 0;
      if (victim !== ".") r += 10 * VALUE[victim.toLowerCase()] - VALUE[s.board[m.from].toLowerCase()] + 1000;
      return r;
    };
    return moves.sort((a, b) => rank(b) - rank(a));
  }

  const OUT_OF_TIME = {};

  // Keep looking at captures so the computer doesn't stop mid-exchange.
  function quiesce(s, alpha, beta, ctx) {
    if (Date.now() > ctx.deadline) throw OUT_OF_TIME;
    const stand = evaluate(s);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    for (const m of orderMoves(s, legalMoves(s, true))) {
      const undo = makeMove(s, m);
      const score = -quiesce(s, -beta, -alpha, ctx);
      unmakeMove(s, m, undo);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function search(s, depth, alpha, beta, ply, ctx) {
    if (Date.now() > ctx.deadline) throw OUT_OF_TIME;
    const moves = legalMoves(s);
    if (!moves.length) return inCheck(s) ? -MATE + ply : 0;
    if (s.half >= 100) return 0;
    if (inCheck(s) && ply < 8) depth++;
    if (depth <= 0) return quiesce(s, alpha, beta, ctx);
    for (const m of orderMoves(s, moves)) {
      const undo = makeMove(s, m);
      const score = -search(s, depth - 1, -beta, -alpha, ply + 1, ctx);
      unmakeMove(s, m, undo);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  const LEVELS = {
    easy: { depth: 1, ms: 800, noise: 160 },
    medium: { depth: 2, ms: 1500, noise: 25 },
    hard: { depth: 6, ms: 2000, noise: 0 },
  };

  // Picks a move for the side to move. `keys` = earlier position keys.
  function bestMove(state, level = "medium", keys = []) {
    const s = { ...state, board: state.board.slice() };
    const { depth, ms, noise } = LEVELS[level] || LEVELS.medium;
    const ctx = { deadline: Infinity };
    const seen = new Set(keys);
    let moves = orderMoves(s, legalMoves(s));
    if (!moves.length) return null;
    // A little randomness so games don't repeat themselves.
    const jitter = new Map(moves.map((m) => [m, Math.random() * (noise || 8)]));
    let best = moves[0];
    const start = Date.now();

    // Search deeper one level at a time until the time budget runs out.
    for (let d = 1; d <= depth; d++) {
      const scored = [];
      try {
        let top = -Infinity;
        for (const m of moves) {
          const undo = makeMove(s, m);
          let score;
          // Moving into a position already seen counts as a draw.
          if (seen.size && seen.has(positionKey(s))) score = 0;
          else {
            // Margin keeps scores exact for moves close enough to be picked.
            const floor = top === -Infinity ? -MATE * 2 : top - noise - 10;
            score = -search(s, d - 1, -MATE * 2, -floor, 1, ctx);
          }
          unmakeMove(s, m, undo);
          top = Math.max(top, score);
          scored.push({ m, score: score + jitter.get(m) });
        }
      } catch (e) {
        if (e !== OUT_OF_TIME) throw e;
        break;
      }
      scored.sort((a, b) => b.score - a.score);
      best = scored[0].m;
      moves = scored.map((x) => x.m);
      // Depth 1 always completes; deeper passes respect the clock.
      ctx.deadline = start + ms;
    }
    return best;
  }

  return {
    START, fromFEN, positionKey, legalMoves, makeMove, unmakeMove, attacked,
    inCheck, insufficientMaterial, gameResult, toSAN, bestMove, squareName, colorOf,
  };
}

if (typeof module !== "undefined") module.exports = createChessEngine;
