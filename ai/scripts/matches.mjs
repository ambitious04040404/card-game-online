// Stage 1B (3)(4) / Candidate A 評価: 試合実行 (シャード対応)。
// 判断ごとの生ms (performance.now) を JSONL に保存し、正確な平均/p95/最大/
// 5100ms超過を後から再集計できるようにする。
//
// モード:
//   round-robin      11デッキ最強CPU総当たり 各組合せ4試合 (自己対戦は順位除外)
//   candidate-final  Candidate A (ゲートON, aggroのみ) vs 全11デッキ 各4試合
//                    シードは基準44試合と同一 (paired比較)。選定用シードとは分離。
//   candidate-select Candidate A vs 4デッキ 各4試合 (選定用シード)
//   candidate-indep  Candidate A vs 4デッキ 各4試合 (最終評価用独立シード)
//   candidate-legacy Candidate A aggro vs 旧CPU aggro 8試合
// 使い方: node ai/scripts/matches.mjs --mode round-robin [--shard 0/4]
//         [--out-prefix ai/results/round-robin-v1398]
import { writeFileSync, mkdirSync, appendFileSync } from "node:fs";
import { dirname } from "node:path";
import { DECK_TYPES } from "../../game.js";
import * as baseline from "../cpu/ai.mjs";
import * as candidate from "../cpu/candidate-a.mjs";
import { playGame, arg, toCsv, summarizeMs } from "./lib-match.mjs";

const mode = arg("mode", "round-robin");
const [shardIdx, shardCount] = arg("shard", "0/1").split("/").map(Number);
const decks = DECK_TYPES.map((d) => d.id);

function baselineCpu(label = "baseline-master") {
  return {
    label,
    nextAction: (s, seat, level) => baseline.cpuNextAction(s, seat, level),
    setSeed: (seed) => baseline.setCpuSearchSeed(seed),
    resetStats: () => baseline.resetCpuSearchStats(),
    getStats: () => baseline.getCpuSearchStats(),
  };
}
function candidateCpu() {
  candidate.setCandidateAEnabled(true);
  return {
    label: "candidate-a",
    nextAction: (s, seat, level) => candidate.cpuNextAction(s, seat, level),
    setSeed: (seed) => candidate.setCpuSearchSeed(seed),
    resetStats: () => candidate.resetCpuSearchStats(),
    getStats: () => candidate.getCpuSearchStats(),
  };
}
function legacyCpu() {
  return {
    label: "legacy-heuristic",
    nextAction: (s, seat, level) => baseline.cpuNextActionLegacy(s, seat, level),
  };
}

// jobs: {deckA, deckB, game, seed, cpuForSeat}
let jobs = [];
let defaultPrefix = "";
if (mode === "round-robin") {
  defaultPrefix = "ai/results/round-robin-v1398";
  const seedBase = 20270101;
  let pairIdx = 0;
  for (let i = 0; i < decks.length; i++) {
    for (let j = i + 1; j < decks.length; j++, pairIdx++) {
      for (let g = 0; g < 4; g++) {
        jobs.push({
          deckA: decks[i], deckB: decks[j], game: g,
          seed: seedBase + pairIdx * 10000 + g * 131,
          cpuForSeat: () => baselineCpu(),
        });
      }
    }
  }
} else if (mode.startsWith("candidate-")) {
  const conf = {
    "candidate-final": { opponents: decks, seedBase: 20261225, games: 4, prefix: "ai/results/candidate-a-final" },
    "candidate-select": { opponents: ["control", "ramp", "strongest", "aoeTempo"], seedBase: 330000, games: 4, prefix: "ai/results/candidate-a-select" },
    "candidate-indep": { opponents: ["control", "ramp", "strongest", "aoeTempo"], seedBase: 440000, games: 4, prefix: "ai/results/candidate-a-indep" },
    "candidate-legacy": { opponents: ["aggro"], seedBase: 550000, games: 8, prefix: "ai/results/candidate-a-legacy" },
  }[mode];
  if (!conf) throw new Error(`unknown mode ${mode}`);
  defaultPrefix = conf.prefix;
  conf.opponents.forEach((opp, oi) => {
    for (let g = 0; g < conf.games; g++) {
      jobs.push({
        deckA: "aggro", deckB: opp, game: g,
        // candidate-final は基準44試合と同一シード式 (opponentIndexは全デッキ順)
        seed: conf.seedBase + (mode === "candidate-final" ? decks.indexOf(opp) : oi) * 10000 + g * 131,
        cpuForSeat: (seat, deckType) => {
          if (mode === "candidate-legacy" && deckType === "aggro" && seat !== undefined) {
            // deckA=aggro(candidate) / deckB=aggro(legacy) は席で判別できないため
            // playGame側の seatA 判定に頼らず、呼び出し順 (seat0,seat1) では決めない。
            // 代わりに下の wrapper で差し替える。
          }
          return deckType === "aggro" ? candidateCpu() : baselineCpu();
        },
      });
    }
  });
  if (mode === "candidate-legacy") {
    // seatA は PATTERN で決まる。playGame の cpuForSeat(seat, deckType) だけでは
    // どちらが deckA か分からないため、gameIndex から seatA を再計算する。
    const PATTERN = [[0, true], [1, false], [0, false], [1, true]];
    for (const job of jobs) {
      const seatA = PATTERN[job.game % 4][0];
      job.cpuForSeat = (seat) => (seat === seatA ? candidateCpu() : legacyCpu());
    }
  }
} else {
  throw new Error(`unknown mode ${mode}`);
}

const outPrefix = arg("out-prefix", defaultPrefix);
const offset = Number(arg("offset", "0"));
const myJobs = jobs.filter((_, i) => i % shardCount === shardIdx).slice(offset);
console.log(`mode=${mode} jobs=${jobs.length} shard=${shardIdx}/${shardCount} mine=${myJobs.length}`);
mkdirSync(dirname(outPrefix), { recursive: true });
const suffix = shardCount > 1 ? `-shard${shardIdx}` : "";
const rawPath = `${outPrefix}-decisions${suffix}.jsonl`;
writeFileSync(rawPath, "");

const rows = [];
function writeCsv() {
  writeFileSync(`${outPrefix}-games${suffix}.csv`, toCsv(
    ["deck_a", "deck_b", "game", "seed", "seat_a", "a_first", "result", "winner_seat", "win_reason", "turns", "steps", "wall_ms", "cpu_a", "cpu_b", "decisions_a", "mean_ms_a", "p95_ms_a", "max_ms_a", "over_5100_a", "decisions_b", "mean_ms_b", "p95_ms_b", "max_ms_b", "over_5100_b"],
    rows.map((r) => {
      const ma = summarizeMs(r.decisionMsA);
      const mb = summarizeMs(r.decisionMsB);
      return [r.deckA, r.deckB, r.game, r.seed, r.seatA, r.aFirst, r.result, r.winnerSeat, r.winReason,
        r.turns, r.steps, r.wallMs, r.cpuLabelA, r.cpuLabelB,
        ma.count, ma.meanMs, ma.p95Ms, ma.maxMs, ma.over5100,
        mb.count, mb.meanMs, mb.p95Ms, mb.maxMs, mb.over5100];
    }),
  ));
}
for (const job of myJobs) {
  const r = playGame(job);
  rows.push(r);
  appendFileSync(rawPath, JSON.stringify({
    deckA: r.deckA, deckB: r.deckB, game: r.game, seed: r.seed, result: r.result,
    decisionMsA: r.decisionMsA, decisionMsB: r.decisionMsB,
  }) + "\n");
  writeCsv();
  console.log(`${r.deckA} vs ${r.deckB} g${r.game} seed=${r.seed} ${r.result} turns=${r.turns} wall=${(r.wallMs / 1000).toFixed(1)}s`);
}
console.log(`done shard ${shardIdx}: ${rows.length} games -> ${outPrefix}-games${suffix}.csv, raw ${rawPath}`);
