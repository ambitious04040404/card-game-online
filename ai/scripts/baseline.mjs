// 基準測定: Ver1.3.98固定 (bcaf4ab) の標準アグロ最強CPU (deckType=aggro, level=master)
// vs 全プリセットデッキの最強CPU。カード/デッキ/ルールは基準版 game.js/cards.js をそのまま使う。
// CPUは ai/cpu/ai.mjs (オンライン版スペース server/src/ai.ts のスナップショット)。
// 思考予算はCPU本体の通常設定のまま (1プラン最大2.6秒、ガード1.3秒等)。
// 5.1秒は上限条件として、判断単位の超過件数を数える。予算を水増ししない。
//
// 使い方:
//   node ai/scripts/baseline.mjs [--games-per-opponent 2] [--seed-base 20261225]
//        [--opponents aggro,control] [--out-prefix ai/results/baseline-v1398]
//        [--shard 0/1]   (並行実行は壁時計予算を圧迫し探索量が変わるため既定は直列)
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createGame, applyAction, decisionPlayer, deckIdsFor, DECK_TYPES } from "../../game.js";
import { cpuNextAction, getCpuSearchStats, resetCpuSearchStats, setCpuSearchSeed } from "../cpu/ai.mjs";

function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const gamesPerOpponent = Number(arg("games-per-opponent", "2"));
const seedBase = Number(arg("seed-base", "20261225"));
const outPrefix = arg("out-prefix", "ai/results/baseline-v1398");
const opponentsArg = arg("opponents", "all");
const shardArg = arg("shard", "0/1");
const skipJobs = Number(arg("skip-jobs", "0"));
const [shardIdx, shardCount] = shardArg.split("/").map(Number);

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 席と先後の均衡パターン (aggroSeat, aggroFirst)
// 2試合: 席も先後も反転。4試合: 全組み合わせ。
const PATTERN = [[0, true], [1, false], [0, false], [1, true]];

function playGame(opponentDeck, g, opponentIndex) {
  const [aggroSeat, aggroFirst] = PATTERN[g % PATTERN.length];
  const oppSeat = 1 - aggroSeat;
  const seed = seedBase + opponentIndex * 10000 + g * 131;
  const baseRng = mulberry(seed);
  let firstCall = true;
  const firstSeat = aggroFirst ? aggroSeat : oppSeat;
  const rng = () => {
    if (firstCall) { firstCall = false; return firstSeat === 0 ? 0.25 : 0.75; }
    return baseRng();
  };
  const deckTypes = [];
  deckTypes[aggroSeat] = "aggro";
  deckTypes[oppSeat] = opponentDeck;
  const names = ["CPU-A", "CPU-B"];
  const s = createGame(names, deckTypes, deckTypes, [deckIdsFor(deckTypes[0]), deckIdsFor(deckTypes[1])], rng);
  setCpuSearchSeed(seed ^ 0x5eed);
  resetCpuSearchStats();
  const decisionMs = { aggro: [], opponent: [] };
  let steps = 0;
  const started = Date.now();
  while (s.phase !== "over" && steps++ < 4000) {
    const decider = s.phase === "mulligan"
      ? (s.players[0].mulliganDone ? 1 : 0)
      : decisionPlayer(s);
    if (decider === null || decider === undefined) break;
    const t0 = Date.now();
    const action = cpuNextAction(s, decider, "master");
    const ms = Date.now() - t0;
    decisionMs[decider === aggroSeat ? "aggro" : "opponent"].push(ms);
    if (!action) break;
    const err = applyAction(s, decider, action, rng);
    if (err) throw new Error(`action rejected: ${err} (${JSON.stringify(action)}) deck=${opponentDeck} g=${g} seed=${seed}`);
  }
  const stats = getCpuSearchStats();
  const result = s.winner === null ? "draw" : s.winner === aggroSeat ? "aggro_win" : "aggro_loss";
  return {
    opponent: opponentDeck, game: g, seed, aggroSeat, aggroFirst: aggroFirst ? 1 : 0,
    result, winnerSeat: s.winner ?? "", winReason: s.winReason ?? "",
    turns: s.turnNumber, steps, wallMs: Date.now() - started,
    aggroDecisions: decisionMs.aggro.length,
    aggroDecisionMs: decisionMs.aggro,
    opponentDecisionMs: decisionMs.opponent,
    plans: stats.plans, cacheHits: stats.cacheHits, lethalFound: stats.lethalFound,
    planTotalMs: stats.totalMs, planMaxMs: stats.maxMs, maxBudgetMs: stats.maxBudgetMs,
  };
}

function pct(sorted, q) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}
function summarizeMs(all) {
  const sorted = [...all].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    count: sorted.length,
    meanMs: sorted.length ? +(sum / sorted.length).toFixed(1) : 0,
    p95Ms: pct(sorted, 0.95),
    maxMs: sorted.length ? sorted[sorted.length - 1] : 0,
    over5100: sorted.filter((ms) => ms > 5100).length,
  };
}

const opponents = opponentsArg === "all"
  ? DECK_TYPES.map((d) => d.id)
  : opponentsArg.split(",");
const jobs = [];
opponents.forEach((deck, oi) => {
  for (let g = 0; g < gamesPerOpponent; g++) jobs.push({ deck, g, oi });
});
const myJobs = jobs.filter((_, i) => i >= skipJobs && i % shardCount === shardIdx);

const rows = [];
function writeGamesCsv() {
  mkdirSync(dirname(outPrefix), { recursive: true });
  const suffix0 = shardCount > 1 ? `-shard${shardIdx}` : "";
  const csv = [
    "opponent,game,seed,aggro_seat,aggro_first,result,winner_seat,win_reason,turns,steps,wall_ms,aggro_decisions,plans,cache_hits,lethal_found,plan_total_ms,plan_max_ms,max_budget_ms,aggro_decision_mean_ms,aggro_decision_p95_ms,aggro_decision_max_ms,aggro_over_5100",
    ...rows.map((r) => {
      const m = summarizeMs(r.aggroDecisionMs);
      return [r.opponent, r.game, r.seed, r.aggroSeat, r.aggroFirst, r.result, r.winnerSeat, r.winReason, r.turns, r.steps, r.wallMs, r.aggroDecisions, r.plans, r.cacheHits, r.lethalFound, r.planTotalMs, r.planMaxMs, r.maxBudgetMs, m.meanMs, m.p95Ms, m.maxMs, m.over5100].join(",");
    }),
  ].join("\n") + "\n";
  writeFileSync(`${outPrefix}-games${suffix0}.csv`, csv);
}
for (const job of myJobs) {
  const row = playGame(job.deck, job.g, job.oi);
  rows.push(row);
  writeGamesCsv();
  console.log(`${row.opponent} g${row.game} seed=${row.seed} aggroSeat=${row.aggroSeat} first=${row.aggroFirst} ${row.result} turns=${row.turns} wall=${(row.wallMs / 1000).toFixed(1)}s plans=${row.plans} planMax=${row.planMaxMs}ms`);
}

mkdirSync(dirname(outPrefix), { recursive: true });
const suffix = shardCount > 1 ? `-shard${shardIdx}` : "";
const gamesCsv = [
  "opponent,game,seed,aggro_seat,aggro_first,result,winner_seat,win_reason,turns,steps,wall_ms,aggro_decisions,plans,cache_hits,lethal_found,plan_total_ms,plan_max_ms,max_budget_ms,aggro_decision_mean_ms,aggro_decision_p95_ms,aggro_decision_max_ms,aggro_over_5100",
  ...rows.map((r) => {
    const m = summarizeMs(r.aggroDecisionMs);
    return [r.opponent, r.game, r.seed, r.aggroSeat, r.aggroFirst, r.result, r.winnerSeat, r.winReason, r.turns, r.steps, r.wallMs, r.aggroDecisions, r.plans, r.cacheHits, r.lethalFound, r.planTotalMs, r.planMaxMs, r.maxBudgetMs, m.meanMs, m.p95Ms, m.maxMs, m.over5100].join(",");
  }),
].join("\n") + "\n";
writeFileSync(`${outPrefix}-games${suffix}.csv`, gamesCsv);

const summaryRows = [];
for (const deck of opponents) {
  const rs = rows.filter((r) => r.opponent === deck);
  if (!rs.length) continue;
  const wins = rs.filter((r) => r.result === "aggro_win").length;
  const losses = rs.filter((r) => r.result === "aggro_loss").length;
  const draws = rs.filter((r) => r.result === "draw").length;
  const m = summarizeMs(rs.flatMap((r) => r.aggroDecisionMs));
  summaryRows.push({
    opponent: deck, games: rs.length, wins, losses, draws,
    winRate: rs.length ? +(wins / rs.length).toFixed(4) : 0,
    avgTurns: +(rs.reduce((a, r) => a + r.turns, 0) / rs.length).toFixed(2),
    ...m,
  });
}
const totalWins = rows.filter((r) => r.result === "aggro_win").length;
const totalLosses = rows.filter((r) => r.result === "aggro_loss").length;
const totalDraws = rows.filter((r) => r.result === "draw").length;
const allAggroMs = summarizeMs(rows.flatMap((r) => r.aggroDecisionMs));
const allOppMs = summarizeMs(rows.flatMap((r) => r.opponentDecisionMs));
const ranked = [...summaryRows].sort((a, b) => b.winRate - a.winRate);
const summaryCsv = [
  "rank_by_aggro_winrate,opponent,games,aggro_wins,aggro_losses,draws,aggro_win_rate,avg_turns,aggro_decisions,decision_mean_ms,decision_p95_ms,decision_max_ms,over_5100",
  ...ranked.map((r, i) => [i + 1, r.opponent, r.games, r.wins, r.losses, r.draws, r.winRate, r.avgTurns, r.count, r.meanMs, r.p95Ms, r.maxMs, r.over5100].join(",")),
].join("\n") + "\n";
writeFileSync(`${outPrefix}-summary${suffix}.csv`, summaryCsv);

const meta = {
  baselineCommit: "bcaf4abd94692938da7ec7482beb97062efef355",
  baselineVersion: "1.3.98",
  aggroDeckType: "aggro", level: "master",
  cpuBudgetNote: "CPU本体の通常予算のまま (1プラン最大2600ms/ガード1300ms/迎撃1100ms/再計画1300ms)。5.1秒は判断単位の上限条件として超過を数えた。",
  seedBase, gamesPerOpponent, opponents, shard: shardArg,
  pattern: "g%4: [seat0,first],[seat1,second],[seat0,second],[seat1,first]",
  total: { games: rows.length, aggroWins: totalWins, aggroLosses: totalLosses, draws: totalDraws, aggroWinRate: rows.length ? +(totalWins / rows.length).toFixed(4) : 0 },
  aggroDecisionMs: allAggroMs, opponentDecisionMs: allOppMs,
  firstGames: rows.filter((r) => r.aggroFirst).length,
  secondGames: rows.filter((r) => !r.aggroFirst).length,
  firstWins: rows.filter((r) => r.aggroFirst && r.result === "aggro_win").length,
  secondWins: rows.filter((r) => !r.aggroFirst && r.result === "aggro_win").length,
  generatedAt: new Date().toISOString(),
};
writeFileSync(`${outPrefix}-meta${suffix}.json`, JSON.stringify(meta, null, 2) + "\n");
console.log(JSON.stringify(meta, null, 2));
