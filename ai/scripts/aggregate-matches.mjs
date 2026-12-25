// Stage 1B (3)(4): matches.mjs のシャード結果を集計する。
// 判断生データ (JSONL) から正確な平均/p95/最大/5100ms超過を再集計する。
// 使い方:
//   node ai/scripts/aggregate-matches.mjs --mode round-robin [--shards 4]
//   node ai/scripts/aggregate-matches.mjs --mode candidate-final [--shards 4]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { DECK_TYPES } from "../../game.js";
import { arg, toCsv, summarizeMs } from "./lib-match.mjs";

const mode = arg("mode", "round-robin");
const shards = Number(arg("shards", "4"));
const prefix = arg("out-prefix", {
  "round-robin": "ai/results/round-robin-v1398",
  "candidate-final": "ai/results/candidate-a-final",
  "candidate-select": "ai/results/candidate-a-select",
  "candidate-indep": "ai/results/candidate-a-indep",
  "candidate-legacy": "ai/results/candidate-a-legacy",
}[mode]);

function readCsv(path) {
  const lines = readFileSync(path, "utf8").trim().split("\n");
  const header = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const vals = line.split(",");
    return Object.fromEntries(header.map((h, i) => [h, vals[i]]));
  });
}
let games = [];
let raw = [];
for (let i = 0; i < shards; i++) {
  const suffix = shards > 1 ? `-shard${i}` : "";
  const csvPath = `${prefix}-games${suffix}.csv`;
  if (!existsSync(csvPath)) { console.log(`missing ${csvPath}`); continue; }
  games.push(...readCsv(csvPath));
  const rawPath = `${prefix}-decisions${suffix}.jsonl`;
  if (existsSync(rawPath)) {
    raw.push(...readFileSync(rawPath, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)));
  }
}
console.log(`mode=${mode} games=${games.length} rawGames=${raw.length}`);
writeFileSync(`${prefix}-games.csv`, toCsv(
  Object.keys(games[0] ?? {}),
  games.map((g) => Object.values(g)),
));

const allMsA = raw.flatMap((r) => r.decisionMsA);
const allMsB = raw.flatMap((r) => r.decisionMsB);
const timing = {
  mode, games: games.length,
  clock: "performance.now() (単調時計), 判断単位",
  sideA: summarizeMs(allMsA), sideB: summarizeMs(allMsB),
  combined: summarizeMs([...allMsA, ...allMsB]),
};
writeFileSync(`${prefix}-timing.json`, JSON.stringify(timing, null, 2) + "\n");
console.log(JSON.stringify(timing, null, 2));

if (mode === "round-robin") {
  const decks = DECK_TYPES.map((d) => d.id);
  const table = Object.fromEntries(decks.map((d) => [d, { deck: d, games: 0, wins: 0, losses: 0, draws: 0, score: 0, firstGames: 0, firstWins: 0, secondGames: 0, secondWins: 0 }]));
  const pairRows = [];
  for (const g of games) {
    const a = table[g.deck_a]; const b = table[g.deck_b];
    a.games++; b.games++;
    const aFirst = g.a_first === "1";
    (aFirst ? a.firstGames++ : a.secondGames++);
    (!aFirst ? b.firstGames++ : b.secondGames++);
    if (g.result === "A_win") { a.wins++; b.losses++; a.score += 1; if (aFirst) a.firstWins++; else a.secondWins++; }
    else if (g.result === "B_win") { b.wins++; a.losses++; b.score += 1; if (!aFirst) b.firstWins++; else b.secondWins++; }
    else { a.draws++; b.draws++; a.score += 0.5; b.score += 0.5; }
  }
  // 相手別W/L/D (各デッキ視点)
  for (const d of decks) {
    for (const opp of decks) {
      if (d === opp) continue;
      const gs = games.filter((g) => (g.deck_a === d && g.deck_b === opp) || (g.deck_a === opp && g.deck_b === d));
      let w = 0, l = 0, dr = 0;
      for (const g of gs) {
        const dIsA = g.deck_a === d;
        if (g.result === "draw") dr++;
        else if ((g.result === "A_win") === dIsA) w++;
        else l++;
      }
      pairRows.push([d, opp, gs.length, w, l, dr, gs.length ? +((w + dr * 0.5) / gs.length).toFixed(4) : ""]);
    }
  }
  writeFileSync(`${prefix}-pairs.csv`, toCsv(
    ["deck", "opponent", "games", "wins", "losses", "draws", "score_rate"], pairRows));
  const ranked = Object.values(table)
    .map((t) => ({ ...t, scoreRate: t.games ? +(t.score / t.games).toFixed(4) : 0 }))
    .sort((x, y) => y.score - x.score || y.wins - x.wins);
  writeFileSync(`${prefix}-standings.csv`, toCsv(
    ["rank", "deck", "games", "wins", "losses", "draws", "score", "score_rate", "first_games", "first_wins", "second_games", "second_wins"],
    ranked.map((t, i) => [i + 1, t.deck, t.games, t.wins, t.losses, t.draws, t.score, t.scoreRate, t.firstGames, t.firstWins, t.secondGames, t.secondWins]),
  ));
  console.log(ranked.map((t, i) => `${i + 1}. ${t.deck} ${t.wins}W-${t.losses}L-${t.draws}D score=${t.score}/${t.games}`).join("\n"));
} else {
  // candidate系: deckA=aggro(candidate) 視点
  const opps = [...new Set(games.map((g) => g.deck_b))];
  const rows = opps.map((opp) => {
    const gs = games.filter((g) => g.deck_b === opp);
    const w = gs.filter((g) => g.result === "A_win").length;
    const l = gs.filter((g) => g.result === "B_win").length;
    const d = gs.filter((g) => g.result === "draw").length;
    const first = gs.filter((g) => g.a_first === "1");
    const second = gs.filter((g) => g.a_first !== "1");
    return [opp, gs.length, w, l, d, gs.length ? +((w + d * 0.5) / gs.length).toFixed(4) : "",
      first.length, first.filter((g) => g.result === "A_win").length,
      second.length, second.filter((g) => g.result === "A_win").length,
      +(gs.reduce((a, g) => a + Number(g.turns), 0) / gs.length).toFixed(2)];
  });
  writeFileSync(`${prefix}-summary.csv`, toCsv(
    ["opponent", "games", "candidate_wins", "candidate_losses", "draws", "score_rate", "first_games", "first_wins", "second_games", "second_wins", "avg_turns"], rows));
  const w = games.filter((g) => g.result === "A_win").length;
  const l = games.filter((g) => g.result === "B_win").length;
  const d = games.filter((g) => g.result === "draw").length;
  console.log(`candidate total: ${w}W-${l}L-${d}D / ${games.length} scoreRate=${((w + d * 0.5) / games.length).toFixed(4)}`);
  console.log(rows.map((r) => r.join(" ")).join("\n"));
}
