// Raumschach (5×5×5 chess) rules and computer opponent.
// A cell is x (file a–e) + 5*y (rank 1–5) + 25*z (level A–E). White moves up in y and z.
// Uppercase = white, lowercase = black, "." = empty. U = unicorn.
const Cube = (() => {
  const xyz = (i) => [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25)];
  const at = (x, y, z) => (x >= 0 && x < 5 && y >= 0 && y < 5 && z >= 0 && z < 5 ? x + 5 * y + 25 * z : -1);
  const name = (i) => { const [x, y, z] = xyz(i); return "ABCDE"[z] + "abcde"[x] + (y + 1); };
  const colorOf = (p) => (p === "." ? null : p < "a" ? "w" : "b");
  const other = (c) => (c === "w" ? "b" : "w");

  const all = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) all.push([x, y, z]);
  const axes = (d) => d.filter(Boolean).length;
  const DIRS = {
    r: all.filter((d) => axes(d) === 1),  // through faces (6)
    b: all.filter((d) => axes(d) === 2),  // through edges (12)
    u: all.filter((d) => axes(d) === 3),  // through corners (8)
    q: all, k: all,
  };
  const knight = [];
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) for (const [m, n] of [[1, 2], [2, 1]])
    for (const s of [1, -1]) for (const t of [1, -1]) { const d = [0, 0, 0]; d[a] = m * s; d[b] = n * t; knight.push(d); }

  const walk = (i, dirs, max) => dirs.map((d) => {
    const ray = [];
    let [x, y, z] = xyz(i);
    while (ray.length < max) {
      x += d[0]; y += d[1]; z += d[2];
      const j = at(x, y, z);
      if (j < 0) break;
      ray.push(j);
    }
    return ray;
  }).filter((r) => r.length);

  const RAYS = {};
  for (const t of "rbuq") RAYS[t] = Array.from({ length: 125 }, (_, i) => walk(i, DIRS[t], 4));
  RAYS.k = Array.from({ length: 125 }, (_, i) => walk(i, DIRS.k, 1));
  RAYS.n = Array.from({ length: 125 }, (_, i) => walk(i, knight, 1));
  // Pawns: step forward or up; capture on a diagonal that goes forward and/or up.
  const pawn = (f) => ({
    step: [[0, f, 0], [0, 0, f]],
    take: [[1, f, 0], [-1, f, 0], [1, 0, f], [-1, 0, f], [0, f, f]],
  });
  const PAWN = {};
  for (const [c, f] of [["w", 1], ["b", -1]]) {
    PAWN[c] = Array.from({ length: 125 }, (_, i) => ({
      step: walk(i, pawn(f).step, 1).flat(), take: walk(i, pawn(f).take, 1).flat(),
    }));
  }

  function start() {
    const board = Array(125).fill(".");
    const put = (z, y, row) => [...row].forEach((p, x) => (board[at(x, y, z)] = p));
    put(0, 0, "RNKNR"); put(0, 1, "PPPPP"); put(1, 0, "BUQBU"); put(1, 1, "PPPPP");
    put(4, 4, "rnknr"); put(4, 3, "ppppp"); put(3, 4, "ubqub"); put(3, 3, "ppppp");
    return { board, turn: "w", quiet: 0 };
  }

  function pseudo(s) {
    const { board, turn } = s;
    const out = [];
    for (let i = 0; i < 125; i++) {
      const p = board[i];
      if (colorOf(p) !== turn) continue;
      const type = p.toLowerCase();
      if (type === "p") {
        const last = turn === "w" ? [4, 4] : [0, 0];
        const add = (to) => {
          const [, y, z] = xyz(to);
          if (y === last[0] && z === last[1]) for (const promo of "qurbn") out.push({ from: i, to, promo });
          else out.push({ from: i, to });
        };
        for (const to of PAWN[turn][i].step) if (board[to] === ".") add(to);
        for (const to of PAWN[turn][i].take) if (colorOf(board[to]) === other(turn)) add(to);
        continue;
      }
      for (const ray of RAYS[type][i]) {
        for (const to of ray) {
          const c = colorOf(board[to]);
          if (c !== turn) out.push({ from: i, to });
          if (c) break;
        }
      }
    }
    return out;
  }

  function attacked(board, sq, by) {
    const mine = (j, t) => board[j] === (by === "w" ? t.toUpperCase() : t);
    for (const t of "nk") for (const r of RAYS[t][sq]) if (mine(r[0], t)) return true;
    for (const t of "rbu") for (const ray of RAYS[t][sq]) {
      for (const j of ray) {
        if (board[j] === ".") continue;
        if (mine(j, t) || mine(j, "q")) return true;
        break;
      }
    }
    // An enemy pawn attacks sq if it sits where one of OUR pawns on sq could capture.
    for (const j of PAWN[other(by)][sq].take) if (mine(j, "p")) return true;
    return false;
  }

  const inCheck = (s, c = s.turn) => attacked(s.board, s.board.indexOf(c === "w" ? "K" : "k"), other(c));

  function make(s, m) {
    const piece = s.board[m.from];
    const undo = { piece, captured: s.board[m.to], quiet: s.quiet };
    s.board[m.to] = m.promo ? (s.turn === "w" ? m.promo.toUpperCase() : m.promo) : piece;
    s.board[m.from] = ".";
    s.quiet = undo.captured !== "." || piece.toLowerCase() === "p" ? 0 : s.quiet + 1;
    s.turn = other(s.turn);
    return undo;
  }
  function unmake(s, m, u) {
    s.board[m.from] = u.piece;
    s.board[m.to] = u.captured;
    s.quiet = u.quiet;
    s.turn = other(s.turn);
  }
  function legal(s) {
    const mover = s.turn;
    return pseudo(s).filter((m) => {
      const u = make(s, m);
      const ok = !inCheck(s, mover);
      unmake(s, m, u);
      return ok;
    });
  }

  function result(s, seen = []) {
    if (!legal(s).length) return inCheck(s) ? { winner: other(s.turn), reason: "checkmate" } : { winner: null, reason: "stalemate" };
    if (s.board.every((p) => p === "." || p.toLowerCase() === "k")) return { winner: null, reason: "only kings left" };
    if (s.quiet >= 100) return { winner: null, reason: "the fifty-move rule" };
    const key = s.board.join("") + s.turn;
    if (seen.filter((k) => k === key).length >= 3) return { winner: null, reason: "repetition" };
    return null;
  }

  const VALUE = { p: 1, n: 4, b: 3.5, u: 2.5, r: 5, q: 10, k: 0 };
  function score(s) {
    let total = 0;
    for (let i = 0; i < 125; i++) {
      const p = s.board[i];
      if (p === ".") continue;
      const [x, y, z] = xyz(i);
      const type = p.toLowerCase();
      let v = VALUE[type];
      if (type === "p") v += 0.08 * (p === "P" ? y + z : 8 - y - z);
      else if (type !== "k") v += 0.03 * (6 - Math.abs(x - 2) - Math.abs(y - 2) - Math.abs(z - 2));
      total += p === "P" || p < "a" ? v : -v;
    }
    return s.turn === "w" ? total : -total;
  }

  const order = (s, moves) => {
    const rank = (m) => (s.board[m.to] === "." ? 0 : 20 * VALUE[s.board[m.to].toLowerCase()] - VALUE[s.board[m.from].toLowerCase()] + 100);
    return moves.sort((a, b) => rank(b) - rank(a));
  };
  const LATE = {};
  function search(s, depth, alpha, beta, deadline) {
    if (Date.now() > deadline) throw LATE;
    if (depth <= 0) {
      // Only captures from here, so it doesn't stop in the middle of a trade.
      const stand = score(s);
      if (stand >= beta || depth < -3) return stand;
      alpha = Math.max(alpha, stand);
    }
    const moves = order(s, legal(s));
    if (!moves.length) return inCheck(s) ? -1000 - depth : 0;
    for (const m of moves) {
      if (depth <= 0 && s.board[m.to] === ".") continue;
      const u = make(s, m);
      const v = -search(s, depth - 1, -beta, -alpha, deadline);
      unmake(s, m, u);
      if (v >= beta) return v;
      alpha = Math.max(alpha, v);
    }
    return alpha;
  }

  function best(state, level) {
    const s = { ...state, board: state.board.slice() };
    let moves = order(s, legal(s));
    if (!moves.length) return null;
    const { depth, noise, ms } = level === "hard" ? { depth: 3, noise: 0.05, ms: 2000 } : { depth: 1, noise: 1.5, ms: 800 };
    let pick = moves[0];
    const deadline = Date.now() + ms;
    for (let d = 1; d <= depth; d++) {
      const scored = [];
      try {
        for (const m of moves) {
          const u = make(s, m);
          const v = -search(s, d - 1, -2000, 2000, d === 1 ? Infinity : deadline);
          unmake(s, m, u);
          scored.push({ m, v: v + Math.random() * noise });
        }
      } catch (e) {
        if (e !== LATE) throw e;
        break;
      }
      scored.sort((a, b) => b.v - a.v);
      pick = scored[0].m;
      moves = scored.map((x) => x.m);
    }
    return pick;
  }

  return { xyz, at, name, colorOf, start, legal, make, unmake, inCheck, attacked, result, best, DIRS, RAYS, PAWN };
})();
if (typeof module !== "undefined") module.exports = Cube;
