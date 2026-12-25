// Stage 1B 共通: 試合実行・局面収集・集計ユーティリティ。
// カード/デッキ/ルールは基準版 game.js/cards.js をそのまま使う。
// CPUは呼び出し側が渡す (基準 ai.mjs / Candidate A candidate-a.mjs / 旧CPU)。
// 思考時間は performance.now() (単調時計) で判断単位に測る。
import { createGame, applyAction, decisionPlayer, deckIdsFor, defOf, eligibleGuards, cantAttackActive, maxAttacks } from "../../game.js";

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

// 席と先後の均衡パターン [seatOfDeckA, deckAFirst]
export const PATTERN = [[0, true], [1, false], [0, false], [1, true]];

export function summarizeMs(all) {
  const sorted = [...all].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const pct = (q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0);
  return {
    count: sorted.length,
    meanMs: sorted.length ? +(sum / sorted.length).toFixed(1) : 0,
    p95Ms: +pct(0.95).toFixed(1),
    maxMs: sorted.length ? +sorted[sorted.length - 1].toFixed(1) : 0,
    over5100: sorted.filter((ms) => ms > 5100).length,
  };
}

export function csvEscape(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}
export function toCsv(header, rows) {
  return header.join(",") + "\n" + rows.map((r) => r.map(csvEscape).join(",")).join("\n") + "\n";
}

/**
 * 1試合を実行する。
 * cpuForSeat(seat, deckType) -> { nextAction(state, seat, level), setSeed?, resetStats?, getStats?, label }
 * 戻り値: 勝敗・ターン・判断生データ (seat別ms配列)・行動列 (再現確認用)。
 */
export function playGame({ deckA, deckB, gameIndex, game, seed, cpuForSeat, level = "master", recordTrace = false }) {
  gameIndex = gameIndex ?? game ?? 0;
  const [seatA, aFirst] = PATTERN[gameIndex % PATTERN.length];
  const seatB = 1 - seatA;
  const firstSeat = aFirst ? seatA : seatB;
  const baseRng = mulberry(seed);
  let firstCall = true;
  const rng = () => {
    if (firstCall) { firstCall = false; return firstSeat === 0 ? 0.25 : 0.75; }
    return baseRng();
  };
  const deckTypes = [];
  deckTypes[seatA] = deckA;
  deckTypes[seatB] = deckB;
  const s = createGame(["CPU-A", "CPU-B"], deckTypes, deckTypes,
    [deckIdsFor(deckTypes[0]), deckIdsFor(deckTypes[1])], rng);
  const cpus = [cpuForSeat(0, deckTypes[0]), cpuForSeat(1, deckTypes[1])];
  for (const c of cpus) { c.setSeed?.(seed ^ 0x5eed); c.resetStats?.(); }
  const decisionMs = { A: [], B: [] };
  const trace = [];
  let steps = 0;
  const started = performance.now();
  while (s.phase !== "over" && steps++ < 4000) {
    const decider = s.phase === "mulligan"
      ? (s.players[0].mulliganDone ? 1 : 0)
      : decisionPlayer(s);
    if (decider === null || decider === undefined) break;
    const t0 = performance.now();
    const action = cpus[decider].nextAction(s, decider, level);
    const ms = performance.now() - t0;
    decisionMs[decider === seatA ? "A" : "B"].push(+ms.toFixed(2));
    if (!action) break;
    if (recordTrace) trace.push(`${decider}:${JSON.stringify(action)}`);
    const err = applyAction(s, decider, action, rng);
    if (err) throw new Error(`action rejected: ${err} (${JSON.stringify(action)}) ${deckA} vs ${deckB} g=${gameIndex} seed=${seed}`);
  }
  const result = s.winner === null ? "draw" : s.winner === seatA ? "A_win" : "B_win";
  return {
    deckA, deckB, game: gameIndex, seed, seatA, aFirst: aFirst ? 1 : 0,
    result, winnerSeat: s.winner ?? "", winReason: s.winReason ?? "",
    turns: s.turnNumber, steps, wallMs: Math.round(performance.now() - started),
    decisionMsA: decisionMs.A, decisionMsB: decisionMs.B,
    cpuLabelA: cpus[seatA].label ?? "", cpuLabelB: cpus[seatB].label ?? "",
    statsA: cpus[seatA].getStats?.() ?? null,
    trace,
  };
}

// --- 局面収集 (癖測定・同一性比較・回帰テスト用) ---
// 旧CPU同士で進め、アグロ側 (seat0) の判断局面をカテゴリ条件で拾う。
// 局面は structuredClone で保存し、再現レシピ (seed等) を併記する。
export function positionFeatures(s, cpu) {
  const me = s.players[cpu];
  const op = s.players[1 - cpu];
  const attackers = me.front.filter((u) => u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, cpu));
  const structRemaining = Math.max(op.bases[0], 0) + Math.max(op.bases[1], 0) + Math.max(op.hq, 0);
  const potential = attackers.reduce((a, u) => a + u.atk * Math.max(0, maxAttacks(s, u) - u.attacksUsed), 0);
  const handEffs = me.hand.map((c) => defOf(s, c.id)).filter(Boolean);
  const spellIds = me.hand.map((c) => c.id);
  const guards = eligibleGuards(s, 1 - cpu, null).length;
  return { attackers: attackers.length, structRemaining, potential, guards,
    handUnits: handEffs.filter((d) => d.type === "unit").length,
    handSpells: handEffs.filter((d) => d.type === "spell").length,
    spellIds, energy: me.energy, front: me.front.length, opFront: op.front.length,
    basesDown: op.bases.filter((b) => b <= 0).length, myBasesDown: me.bases.filter((b) => b <= 0).length };
}

export const CATEGORIES = {
  lethal: (f, s) => f.potential >= f.structRemaining - 2 && f.attackers >= 2 && s.turnNumber >= 4,
  "attack-order": (f) => f.attackers >= 3 && f.guards >= 1,
  "guard-break": (f) => f.guards >= 2 && f.spellIds.some((id) => ["soukan-no-kaze", "sou-soukan-no-arashi", "seijaku-no-kane", "reito-ice"].includes(id)),
  removal: (f) => f.opFront >= 2 && f.spellIds.some((id) => ["hono-no-ya", "funsai-no-ichigeki", "raigeki", "kaen-hosha", "dragon-breath", "shuen"].includes(id)),
  overdeploy: (f, s) => f.front >= 3 && f.handUnits >= 2 && s.turnNumber >= 4,
  mana: (f, s) => f.energy >= 3 && s.players[0].hand.some((c) => (defOf(s, c.id)?.cost ?? 0) > f.energy),
  lookahead: (f, s) => s.turnNumber >= 6 && (f.basesDown >= 1 || f.myBasesDown >= 1),
};

/**
 * カテゴリごとに perCategory 局面を集める。
 * legacyNextAction: 局面進行用の旧CPU関数 (高速)。
 */
export function collectPositions({ legacyNextAction, perCategory = 3, seedBase = 910000, opponents = ["control", "ramp", "midrange", "strongest", "aggro", "aoeTempo"] }) {
  const found = Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, []]));
  const seenSig = new Set();
  let gameIdx = 0;
  const need = () => Object.values(found).some((v) => v.length < perCategory);
  while (need() && gameIdx < 120) {
    const opponent = opponents[gameIdx % opponents.length];
    const seed = seedBase + gameIdx * 7919;
    gameIdx++;
    const baseRng = mulberry(seed);
    let firstCall = true;
    const rng = () => { if (firstCall) { firstCall = false; return 0.25; } return baseRng(); };
    const s = createGame(["CPU-A", "CPU-B"], ["aggro", opponent], ["aggro", opponent],
      [deckIdsFor("aggro"), deckIdsFor(opponent)], rng);
    let steps = 0;
    while (s.phase !== "over" && steps++ < 4000 && need()) {
      const decider = s.phase === "mulligan"
        ? (s.players[0].mulliganDone ? 1 : 0)
        : decisionPlayer(s);
      if (decider === null || decider === undefined) break;
      if (decider === 0 && s.phase !== "mulligan" && !s.pending && s.current === 0) {
        const f = positionFeatures(s, 0);
        for (const [cat, cond] of Object.entries(CATEGORIES)) {
          if (found[cat].length >= perCategory) continue;
          if (!cond(f, s)) continue;
          const sig = `${cat}:${seed}:${s.turnNumber}:${s.players[0].front.map((u) => u.uid).join(".")}`;
          if (seenSig.has(sig)) continue;
          seenSig.add(sig);
          found[cat].push({
            category: cat, index: found[cat].length, opponent, gameSeed: seed,
            step: steps, turn: s.turnNumber, features: f,
            state: structuredClone(s),
          });
        }
      }
      const action = legacyNextAction(s, decider, "master");
      if (!action) break;
      const err = applyAction(s, decider, action, rng);
      if (err) throw new Error(`legacy action rejected: ${err}`);
    }
  }
  return found;
}
