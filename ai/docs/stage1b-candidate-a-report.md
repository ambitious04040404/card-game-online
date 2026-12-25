# Stage 1B + Candidate A 報告書

固定基準: `bcaf4abd94692938da7ec7482beb97062efef355` (Ver1.3.98)。
ブランチ: `ai/aggro-optimization`。変更は `ai/` 配下のみ。既存ゲームファイル無変更
(`node ai/scripts/verify-ai.mjs` で確認)。mainへのマージ・PR・公開・デプロイなし。

**結論を先に**: 単独首位も癖耐性も独立評価で確認できていない。Candidate A は
paired 44試合で基準 30勝14敗 に対し 27勝17敗 と下回り、改善は確認できなかった。
採用・公開統合はしない。以下はその根拠と限界。

用語: 取り込んだCPUソース (`ai/cpu/ai.ts` / `ai.mjs`) は完全照合できていないため
「公開版基準」ではなく **「同時期ソース代理基準」** と呼ぶ。

## 測定条件の共通注意 (重要)

- 探索は壁時計デッドライン (1プラン2.6秒等) で打ち切られる。同一シード・同一コードでも
  完了する反復数が実行環境で変わり、行動が変わる。実測: 基準CPU自己対照
  (同一局面・同一シードを2回) は 4/7 一致、同一シード再実行4試合の行動列は
  0/4 完全一致 (最初の分岐は2〜4手目)、勝敗が元CSVと両実行とも一致したのは 2/4。
  つまり「同一シード=完全再現」ではない。全測定はこの非決定性を含む。
- 試合測定は4コアで最大4プロセス並列実行した。競合により探索の完了反復数が
  単独実行より減り得る。条件は全デッキ・全候補で揃えたが、絶対値は
  単独実行時の値とずれる可能性がある。
- 試合数が小さい (各組合せ4試合)。勝率の誤差は大きく、44試合でも
  95%区間はおよそ±14pt。順位・優劣の断定には使えない。

## Stage 1B

### 1. CPU同一性
公開バンドル (`assets.json` 内JS) を Node `vm` + DOMスタブでヘッドレス実行し、
minified `cpuNextAction` 相当をフックして、固定局面21 (7カテゴリ×3) ×2シード=42比較。
一致 25/42 = **59.5%** (`ai/results/bundle-identity-v1398.csv`)。
不一致17件はCSVに全件記録。ただし上記の自己対照一致率 (4/7≒57%) と同程度であり、
不一致の大半はデッドライン非決定性で説明でき、コード差異の証拠にはならない。
逆に同一性が証明できたとも言えない。よって「同時期ソース代理基準」の呼称を維持する。

### 2. 検証コマンド
- `node ai/scripts/verify-dist.mjs`: 配布対象ファイルだけを一時ディレクトリへ展開し
  既存 `npm test` を実行 → `Ver1.3.98 package tests passed` / PASSED。
  (固定基準アーカイブ全体では `render.yaml` が期待一覧外のため失敗する点を回避)
- `node ai/scripts/verify-ai.mjs`: ai/内 .mjs 16ファイルの構文、同意ログOFFで記録なし、
  Candidate Aゲート (master+aggroのみ・既定OFF)、合法手API、既存ゲームファイルが
  bcafから無変更、スナップショット登録 → PASSED。
- 既存 `package.json` は変更していない。

### 3. 時間計測
判断ごとの生データを JSONL に保存し、`performance.now()` (単調時計) で再集計。
- 総当たり220試合: 判断21,697件、平均832.5ms、p95 2697.9ms、最大3203.3ms、5100ms超過0件。
- Candidate A 最終44試合 (候補側): 判断2,107件、平均767.4ms、p95 2695.9ms、
  最大2965.7ms、超過0件。
- 中断再開分 (part2) 先頭4試合を同一シードで各2回再実行
  (`ai/results/timing-repro.csv`): 行動列完全一致 0/4、勝敗が元CSVと一致 2/4。
  再現しない主因はデッドライン非決定性。再実行分528判断の平均702.9ms、
  p95 2677.5ms、最大2773.3ms、超過0件。

### 4. 順位基準 (総当たり)
現行11デッキ最強CPU同士、各組合せ4試合・席と先後均衡・自己対戦除外、計220試合。
シード基準 20270101。暫定順位 (`round-robin-v1398-standings.csv`、引分0.5):

| 順位 | デッキ | W-L-D | 得点率 | 先攻勝 | 後攻勝 |
|---|---|---|---|---|---|
| 1 | fairyAggro | 28-12-0 | .700 | 17/20 | 11/20 |
| 2 | aggro | 26-14-0 | .650 | 17/20 | 9/20 |
| 2 | aoeTempo | 26-14-0 | .650 | 13/20 | 13/20 |
| 4 | second-strongest | 25-15-0 | .625 | 14/20 | 11/20 |
| 5 | midrange | 21-19-0 | .525 | 13/20 | 8/20 |
| 6 | haryu | 19-21-0 | .475 | 12/20 | 7/20 |
| 7 | starterAttack | 17-23-0 | .425 | 10/20 | 7/20 |
| 8 | strongest | 16-24-0 | .400 | 10/20 | 6/20 |
| 9 | control | 15-25-0 | .375 | 9/20 | 6/20 |
| 10 | ramp | 14-26-0 | .350 | 9/20 | 5/20 |
| 11 | starterDefense | 13-27-0 | .325 | 11/20 | 2/20 |

aggro は同率2位で単独首位ではない。相手別は `round-robin-v1398-pairs.csv`。

### 5. ログ
読み取り専用 root候補API (`getLastRootCandidates()` / `cpuLegalActions()`) を
Candidate Aモジュールに追加。実値ログ例 `ai/logs/example-consent-log-stage1b.jsonl`
(6判断、合法手4〜9件、候補最大3件、選択手・思考時間を実測記録)。
キャッシュ済みプランの判断では root候補が0件になる旨もそのまま記録。
相手手札内容・山札順・個人情報は含まず、自動送信なし、既定OFF。
API記録が選択を変えないことは下記7の gate-off 対照 (6/7、自己対照4/7) で確認。

### 6. 癖測定
7カテゴリ (確定リーサル/攻撃順/ガード突破/除去の使用・温存/過剰展開/マナ温存/
数ターン先) 各3局面 ×20探索シード = 420判断
(`habit-stage1b-runs.csv` / `habit-stage1b-summary.csv`)。
最多行動率は局面により 45%〜100%、エントロピー 0〜1.92bit。
100%集中は21局面中6局面。弱い手のランダム選択は入れていない。
上位候補の評価差 (平均) も記録したが、リーサル局面の一部は相手砦崩壊済み・
ガード0の易しい局面であり、癖耐性の証明にはならない。

### 7. 変更範囲の保証
Candidate A は `level=master` かつ `deckType=aggro` のときだけ有効な明示ゲート付き
(既定OFF)。固定局面7×各ケースの回帰 (`regression-gate.csv`):
- 基準自己対照 4/7、gate-off aggro 6/7、
- gate-on midrange 5/7、control 6/7、ramp 7/7、strongest 6/7、aggro+strong 7/7。
不一致は自己対照でも同程度に起きるため、ゲート外への影響は確認されなかった。
完全一致はデッドライン非決定性のため原理的に保証できない。

## Candidate A

内容 (`ai/cpu/candidate-a.mjs`、基準スナップショットは上書きせず分離登録
`candidate-a-lethal-attack-order`):
- 攻撃順: ガード可能ユニットを倒す攻撃・小さい攻撃者でのガード釣りに小さな
  ビーム評価ボーナス、大きい攻撃者を先に使う場合の小さなペナルティ、枝刈り優先。
- 確定リーサル: ガード除去/ドロー/バフ/除去呪文で届く場合に探索対象を拡大、
  対象・呪文候補を追加、ノード上限20,000→60,000、深さ20→24、
  リーサル探索への予算配分50%→60% (全体予算は現行上限の内側)。
- カード・デッキ・ルール変更なし。他CPU弱体化なし。非公開情報不使用。

評価 (候補選定シードと最終評価シードを分離):
| 評価 | シード基準 | 結果 |
|---|---|---|
| 選定 (control/ramp/strongest/aoeTempo 各4) | 330000 | 14勝2敗 |
| 最終 paired (全11デッキ各4、基準と同一シード) | 20261225 | **27勝17敗** (基準30勝14敗) |
| 独立 (同4デッキ各4) | 440000 | 9勝7敗 |
| 過去CPU legacy-heuristic aggro 8試合 | 550000 | 6勝2敗 |

最終44試合の相手別: starterAttack 3-1、starterDefense 4-0、aggro 2-2、
midrange 3-1、control 4-0、ramp 2-2、strongest 3-1、second-strongest 2-2、
aoeTempo **0-4** (基準2-2)、fairyAggro 2-2、haryu 2-2。
先攻12/22勝、後攻15/22勝 (基準は先後とも15/22)。
候補を組み込んだ総当たり順位は未測定 (最終44試合だけでは順位は出せない)。

判定: 選定シードでは良く見えたが、paired最終と独立評価では基準を上回らず、
aoeTempo戦の悪化が目立つ。サンプルが小さく誤差範囲内とも言えるが、
「改善した」と主張できる根拠はない。単独首位・癖耐性は未確認。
次の候補では、攻撃順ボーナスの強さ調整と aoeTempo 型 (全体除去) への
過剰展開ケアを分けて測ること、試合数を増やすことが必要。

## 再現コマンド

```
node ai/scripts/verify-dist.mjs
node ai/scripts/verify-ai.mjs
node ai/scripts/bundle-identity.mjs --seeds-per-position 2
node ai/scripts/matches.mjs --mode round-robin --shard 0/4   # 0..3 を並列
node ai/scripts/aggregate-matches.mjs --mode round-robin --shards 4
node ai/scripts/habit-stage1b.mjs --seeds 20 --shard 0/2     # 0..1
node ai/scripts/regression-gate.mjs
node ai/scripts/log-example-stage1b.mjs
node ai/scripts/timing-repro.mjs --games 4
node ai/scripts/matches.mjs --mode candidate-select --shard 0/2
node ai/scripts/matches.mjs --mode candidate-final  --shard 0/4
node ai/scripts/matches.mjs --mode candidate-indep  --shard 0/2
node ai/scripts/matches.mjs --mode candidate-legacy --shard 0/2
node ai/scripts/aggregate-matches.mjs --mode candidate-final --shards 4
```

シード一覧: 基準/最終paired 20261225、総当たり 20270101、選定 330000、
独立 440000、legacy 550000、バンドル同一性 555000〜、癖 777000〜、
回帰 880001〜880003、局面収集 910000〜。

## 未検証・限界

- バンドルCPUと取り込みソースの完全同一性 (一致率59.5%は自己対照と同水準)。
- Candidate A を組み込んだ総当たり順位、人間相手での癖耐性・読みにくさ。
- 並列実行による探索競合の影響の定量化。単独実行での再測は未実施。
- 試合数不足 (各組合せ4試合)。優劣・順位とも誤差が大きい。
- リーサル局面の一部が易しすぎる。固定局面集の質の改善が必要。
