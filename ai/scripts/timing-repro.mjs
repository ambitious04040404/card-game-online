// Stage 1B (3): 中断再開分 (baseline part2) から数試合を同一シードで再実行し、
// 勝敗が元のCSVと一致すること、2回実行で行動列が再現することを確認する。
// 判断時間は performance.now() で生データを保存する。
// 注意: 探索は壁時計デッドラインで打ち切られるため、行動列が完全一致しない
// 場合がある。その場合は不一致として正直に記録する。
// 使い方: node ai/scripts/timing-repro.mjs [--games 4]
//         [--out-prefix ai/results/timing-repro]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DECK_TYPES } from "../../game.js";
import * as baseline from "../cpu/ai.mjs";
import { playGame, arg, toCsv, summarizeMs } from "./lib-match.mjs";

const gamesToCheck = Number(arg("games", "4"));
const outPrefix = arg("out-prefix", "ai/results/timing-repro");
const decks = DECK_TYPES.map((d) => d.id);

const lines = readFileSync("ai/results/baseline-v1398-part2-games.csv", "utf8").trim().split("\n");
const header = lines[0].split(",");
const part2 = lines.slice(1).map((l) => Object.fromEntries(header.map((h, i) => [h, l.split(",")[i]])));
const targets = part2.slice(0, gamesToCheck);
console.log(`part2 games=${part2.length} checking=${targets.length}`);

function cpu() {
  return {
    label: "baseline-master",
    nextAction: (s, seat, level) => baseline.cpuNextAction(s, seat, level),
    setSeed: (seed) => baseline.setCpuSearchSeed(seed),
    resetStats: () => baseline.resetCpuSearchStats(),
  };
}
const rows = [];
const raw = [];
for (const t of targets) {
  const runs = [];
  for (let run = 0; run < 2; run++) {
    // 基準測定と同じ条件: deckA=aggro, 相手indexは全デッキ順、seedはCSV記載値
    const r = playGame({
      deckA: "aggro", deckB: t.opponent, gameIndex: Number(t.game),
      seed: Number(t.seed), cpuForSeat: () => cpu(), recordTrace: true,
    });
    runs.push(r);
    raw.push({ opponent: t.opponent, game: Number(t.game), seed: Number(t.seed), run, result: r.result, decisionMsA: r.decisionMsA, decisionMsB: r.decisionMsB });
    console.log(`${t.opponent} g${t.game} run${run} ${r.result} (csv=${t.result}) turns=${r.turns} trace=${r.trace.length}`);
  }
  const resultMatchesCsv = runs.every((r) => (r.result === "A_win" ? "aggro_win" : r.result === "B_win" ? "aggro_loss" : "draw") === t.result);
  const traceIdentical = JSON.stringify(runs[0].trace) === JSON.stringify(runs[1].trace);
  let firstDiff = -1;
  if (!traceIdentical) {
    const n = Math.max(runs[0].trace.length, runs[1].trace.length);
    for (let i = 0; i < n; i++) if (runs[0].trace[i] !== runs[1].trace[i]) { firstDiff = i; break; }
  }
  rows.push([t.opponent, t.game, t.seed, t.result, runs[0].result, runs[1].result,
    resultMatchesCsv ? 1 : 0, traceIdentical ? 1 : 0, firstDiff, runs[0].trace.length, runs[1].trace.length]);
}
mkdirSync(dirname(outPrefix), { recursive: true });
writeFileSync(`${outPrefix}.csv`, toCsv(
  ["opponent", "game", "seed", "csv_result", "rerun1_result", "rerun2_result", "result_matches_csv", "trace_identical", "first_trace_diff_index", "trace_len1", "trace_len2"], rows));
writeFileSync(`${outPrefix}-decisions.jsonl`, raw.map((r) => JSON.stringify(r)).join("\n") + "\n");
const allMs = raw.flatMap((r) => [...r.decisionMsA, ...r.decisionMsB]);
console.log(JSON.stringify({ timingAllDecisions: summarizeMs(allMs) }, null, 2));
console.log(`wrote ${outPrefix}.csv`);
