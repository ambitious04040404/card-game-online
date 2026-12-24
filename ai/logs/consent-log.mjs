// 同意済み対戦ログ (テスト環境だけ)。
//
// 原則:
// - 既定は OFF。開発者本人が同意して ON にした対戦だけ記録する。
// - 記録するのは公開盤面・合法手・候補評価・選択行動・思考時間・最終結果だけ。
// - 相手の手札内容と両者の山札順は記録しない (枚数だけ)。名前・トークン等の
//   個人情報も記録しない。外部サービスへ自動送信しない。
// - 保存先は呼び出し側が決める (既定はメモリ内)。ブラウザ組み込み時は
//   localStorage キー "ai-consent-log-v1" を想定し、削除は clear() /
//   localStorage.removeItem("ai-consent-log-v1")。Node検証時は JSONL ファイルへ
//   書き出し、ファイル削除が削除方法になる。
//
// バンドル (assets.json) へは組み込んでいない。組み込み箇所の仕様は
// ai/README.md「対戦ログの組み込み仕様」を参照。

function publicUnit(u) {
  return {
    uid: u.uid, id: u.id, atk: u.atk, hp: u.hp,
    attacksUsed: u.attacksUsed ?? 0,
    guarded: !!u.guarded,
    cantAttackTurn: u.cantAttackTurn ?? null,
    cantGuardTurn: u.cantGuardTurn ?? null,
    token: !!u.token,
  };
}

/** CPU視点の公開盤面だけを抜き出す。相手手札・山札順・個人情報は含めない。 */
export function publicState(state, cpuSeat) {
  return {
    phase: state.phase,
    current: state.current,
    firstPlayer: state.firstPlayer,
    turnNumber: state.turnNumber,
    pending: state.pending ? { ...state.pending } : null,
    decisiveManaActive: !!state.decisiveManaActive,
    players: state.players.map((pl, seat) => ({
      seat,
      deckType: pl.deckType,
      energy: pl.energy,
      bases: [...pl.bases],
      hq: pl.hq,
      turnCount: pl.turnCount,
      // 自分の手札はCPUにとって既知情報。相手は枚数だけ。
      hand: seat === cpuSeat ? pl.hand.map((c) => c.id) : undefined,
      handCount: pl.hand.length,
      deckCount: pl.deck.length,
      discard: pl.discard.map((c) => c.id),
      front: pl.front.map(publicUnit),
      back: pl.back.map(publicUnit),
    })),
  };
}

export function createConsentLogger(options = {}) {
  let consent = !!options.enabled;
  const records = [];
  const sink = typeof options.sink === "function" ? options.sink : null;
  const sessionId = options.sessionId ?? `session-${Date.now().toString(36)}`;

  function push(record) {
    if (!consent) return null;
    const entry = { sessionId, at: new Date().toISOString(), ...record };
    records.push(entry);
    if (sink) sink(entry);
    return entry;
  }

  return {
    get consent() { return consent; },
    /** 同意ON/OFF。OFFにすると以後の記録は止まる。purge=trueで既存記録も消す。 */
    setConsent(enabled, { purge = false } = {}) {
      consent = !!enabled;
      if (purge) records.length = 0;
      return consent;
    },
    /**
     * CPU判断を1件記録する。
     * candidates: [{action, score}] 候補評価 (CPU内部評価を渡せる場合)。
     * 渡せない場合は空配列でよく、その旨は呼び出し側が candidatesSource に書く。
     */
    recordDecision({ state, cpuSeat, legalActions = [], candidates = [], candidatesSource = "none", chosenAction, thinkingMs }) {
      return push({
        kind: "decision",
        cpuSeat,
        publicState: publicState(state, cpuSeat),
        legalActions,
        candidates,
        candidatesSource,
        chosenAction,
        thinkingMs: Math.round(thinkingMs ?? 0),
      });
    },
    recordResult({ winnerSeat, winReason, turns }) {
      return push({ kind: "result", winnerSeat, winReason, turns });
    },
    records() { return [...records]; },
    toJsonl() { return records.map((r) => JSON.stringify(r)).join("\n") + (records.length ? "\n" : ""); },
    /** 削除方法: メモリ内記録を全消去する。ファイル/localStorage保存時はそちらも消すこと。 */
    clear() { records.length = 0; },
  };
}
