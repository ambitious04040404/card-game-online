// CPU AI：既存版の方針（アグロは砦優先、コントロールはガード・除去重視、
// ランプは錬成＋大型）を
// ヒューリスティックで再現する。1手ずつ返し、クライアントが間隔を空けて適用する。
import {
applyAction, defOf, spellEffectId, bothBasesDown, canPlayReason, cantAttackActive, cantGuardActive, castleAttackDamage,
decisionPlayer, effectiveCost, eligibleGuards, findUnit, forcedSecondAttackOf, frontBaseIndex, isAccelerated,
isFinalShowdown, isFunkiTarget, maxAttacks, setLogQuiet, spellTargetUids, CARDS, DECK_RECIPES,
type GameAction, type GameState, type PlayerState, type Unit,
} from "../../game.js";

/** master（最強）は挑戦モード専用。最終段階「覇竜デッキ」に勝つと自由対戦でも選べる */
export type CpuLevel = "weak" | "normal" | "strong" | "master";
export function isStrongPlus(level: CpuLevel): boolean {
  return level === "strong" || level === "master";
}

function styleOf(deckType: string): string {
  if (deckType === "strongest") return "aggro";
  if (deckType === "second-strongest" || deckType === "aoeTempo" || deckType === "fairyAggro") return "midrange";
  if (deckType === "haryu") return "ramp"; // 覇竜デッキはランプ寄り（錬成＋大型温存）
  if (deckType === "custom" || deckType === "cpuchallenge") return "midrange";
  // スタートデッキ2種はどちらもミッドレンジ寄りでプレイする
  if (deckType === "starterAttack" || deckType === "starterDefense") return "midrange";
  // 連勝戦・2ピック・構築戦の序盤相手（CPU専用の弱めデッキ）
  if (deckType === "weakRush") return "aggro";
  if (deckType === "weakWall" || deckType === "weakGiant") return "control";
  if (deckType === "weakSquire") return "midrange";
  return deckType;
}
function unitValue(u: Unit): number {
  // 連撃（決戦の覇竜）は除去・ガード対象として重く見る
  return u.atk * 1.4 + u.hp + (u.doubleAttack || u.id === "reimei-no-tenshou-kishi" ? u.atk * 0.9 : 0);
}
function rnd(p: number): boolean { return Math.random() < p; }
function pick<T>(a: T[]): T | undefined { return a[Math.floor(Math.random() * a.length)]; }

export function cpuMulligan(s: GameState, p: number, level: CpuLevel): number[] {
  const pl = s.players[p];
  if (!pl) return [];
  const style = styleOf(pl.deckType);
  if (level === "master") {
    // 最強：序盤に動ける低コストを確保し、重い札は1枚だけ残す
    let bigKept = 0;
    return pl.hand.filter((card) => {
      const c = defOf(s, card.id);
      if (!c) return false;
      const bigLimit = style === "ramp" || style === "control" ? 6 : 5;
      if (c.cost > bigLimit) {
        if (c.type === "unit" && bigKept === 0 && style !== "aggro") { bigKept++; return false; }
        return true;
      }
      if (c.type === "spell" && c.cost >= 6) return true;
      return false;
    }).map((c) => c.uid);
  }
  return pl.hand.filter((card) => {
    const c = defOf(s, card.id);
    if (!c) return false;
    if (level === "weak") return rnd(0.25);
    const keepCost = style === "aggro" ? 4 : style === "ramp" || style === "control" ? 6 : 5;
    if (c.cost > keepCost) return true;
    if (c.type === "spell" && c.cost >= 6) return true;
    return false;
  }).map((c) => c.uid);
}

function cpuGuard(s: GameState, p: number, level: CpuLevel): GameAction {
  const pend = s.pending;
  if (!pend || pend.kind !== "guard") return { type: "guard", uid: null };
  const pl = s.players[p];
  const attacker = findUnit(s, pend.attackerUid)?.unit;
  if (!pl || !attacker) return { type: "guard", uid: null };
  const style = styleOf(pl.deckType);
  const guards = eligibleGuards(s, p, pend.target.kind === "unit" ? pend.target.uid : null);
  if (!guards.length) return { type: "guard", uid: null };
  if (level === "weak" && rnd(0.5)) return { type: "guard", uid: null };

  // 守る価値：城・砦が壊れる／対象ユニットが死ぬ場合に高い
  let protectValue = 0;
  if (pend.target.kind === "hq") { const castleDmg = castleAttackDamage(s, attacker); protectValue = castleDmg >= pl.hq ? 100 : 2 + castleDmg * (style === "aggro" ? 0.4 : 0.9); }
  else if (pend.target.kind === "base") {
    const hp = pl.bases[pend.target.idx] ?? 0;
    protectValue = attacker.atk >= hp ? (style === "aggro" ? 3 : 7) : attacker.atk * (style === "aggro" ? 0.2 : 0.6);
  } else {
    const target = findUnit(s, pend.target.uid)?.unit;
    if (target) protectValue = attacker.atk >= target.hp ? unitValue(target) * 0.8 : attacker.atk * 0.5;
  }
  let best: Unit | null = null;
  let bestScore = protectValue * (level === "master" ? 0.42 : 0.55); // ガードしない場合の基準
  for (const g of guards) {
    const dies = attacker.atk >= g.hp;
    const kills = g.atk >= attacker.hp;
    let score = protectValue - (dies ? unitValue(g) : attacker.atk * 0.7) + (kills ? unitValue(attacker) * 0.7 : g.atk * 0.4);
    if (style === "control" || style === "ramp") score += 0.8;
    if (level === "master" && kills && !dies) score += 1.2; // 一方的に倒せるガードは確実に取る
    if (style === "aggro") score -= 1.2;
    if (level === "normal") score += Math.random() * 0.6 - 0.3;
    if (score > bestScore) { bestScore = score; best = g; }
  }
  return { type: "guard", uid: best ? best.uid : null };
}

function cpuCounterGuard(s: GameState, p: number, _level: CpuLevel): GameAction {
  const pend = s.pending;
  if (!pend || pend.kind !== "counterGuard") return { type: "guard", uid: null };
  const pl = s.players[p];
  const target = findUnit(s, pend.targetUid)?.unit;
  if (!pl || !target) return { type: "guard", uid: null };
  if (target.hp > pend.dmg) return { type: "guard", uid: null }; // 死なないなら受けない
  const guards = eligibleGuards(s, p, pend.targetUid)
    .filter((g) => g.hp > pend.dmg && unitValue(g) < unitValue(target));
  const best = guards.sort((a, b) => unitValue(a) - unitValue(b))[0];
  return { type: "guard", uid: best ? best.uid : null };
}

function cpuBonus(s: GameState, p: number, level: CpuLevel = "normal"): GameAction {
  const pend = s.pending;
  const pl = s.players[p];
  if (!pend || pend.kind !== "bonus" || !pl) return { type: "bonus", choice: "e1" };
  const wantDraw = pl.hand.length <= (level === "master" ? 4 : 3) && pl.deck.length > 4;
  if (pend.which === 1) return { type: "bonus", choice: wantDraw ? "d1" : "e1" };
  return { type: "bonus", choice: pl.hand.length <= 2 && pl.deck.length > 4 ? "d2" : wantDraw ? "e1d1" : "e2" };
}

/**
 * 旧保存データで自傷の選択待ちのまま残った場合の確定。
 * 受け先は選べず、一番手前の砦（砦がなければ城）へ入る。
 * 新規召喚では召喚と同時に自動で入るため、ここには来ない。
 */
function cpuSelfDamage(s: GameState, p: number, _level: CpuLevel): GameAction {
  const pl = s.players[p];
  const front = pl ? frontBaseIndex(pl) : null;
  return { type: "selfDamage", idx: front ?? 2 };
}

function cpuCounterTarget(s: GameState, p: number): GameAction {
  const pend = s.pending;
  const op = s.players[1 - p];
  if (!pend || pend.kind !== "counterTarget" || !op || !op.front.length) return { type: "endTurn" };
  const killable = op.front.filter((u) => u.hp <= pend.dmg);
  const pool = killable.length ? killable : op.front;
  const best = pool.slice().sort((a, b) => unitValue(b) - unitValue(a))[0];
  return { type: "counterTarget", uid: (best as Unit).uid };
}

/** 呪文を撃つべきか判定し、撃つならアクションを返す */
function cpuSpell(s: GameState, p: number, level: CpuLevel, style: string): GameAction | null {
  const pl = s.players[p];
  const op = s.players[1 - p];
  if (!pl || !op) return null;
  const spells = pl.hand.filter((c) => defOf(s, c.id)?.type === "spell" && !canPlayReason(s, p, c));
  // 優先度順に評価
  const sorted = spells.slice().sort((a, b) => spellPriority(b.id) - spellPriority(a.id));
  for (const card of sorted) {
    const t = spellTargetUids(s, p, card.id);
    const targetOf = (uid: number) => findUnit(s, uid)?.unit;
    switch (card.id) {
      case "shuen": {
        const victims = op.front.concat(op.back);
        const value = victims.reduce((sum, u) => sum + unitValue(u), 0);
        // マナ回復はないため、破壊するユニットの価値だけで判定する
        if (victims.length >= 3 || value >= 14
          || (level === "master" && value >= 12)
          || (!isStrongPlus(level) && value >= 10)) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "dragon-breath": {
        const kills = op.front.filter((u) => u.hp <= 3).length;
        if (kills >= 2 || op.front.length >= 4
          || (level === "master" && kills >= 1 && op.front.length >= 3)
          || (op.front.length >= 2 && effectiveCost(s, p, card.id) <= 3)) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "kaen-hosha": {
        const kills = op.front.filter((u) => u.hp <= 1).length + op.back.filter((u) => u.hp <= 1).length;
        if (kills >= 2 || (kills >= 1 && op.front.length >= 3) || op.front.length >= 4) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "raigeki": {
        const candidates = t.uids.map(targetOf).filter((u): u is Unit => !!u)
          .filter((u) => findUnit(s, u.uid)?.owner !== p && u.hp <= 3
            && (u.atk >= 3 || (level === "master" && u.atk >= 2 && unitValue(u) >= 5)));
        const best = candidates.sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (best) return { type: "cast", uid: card.uid, targets: [best.uid] };
        break;
      }
      case "soukan-no-kaze": {
        const candidates = t.uids.map(targetOf).filter((u): u is Unit => !!u)
          .filter((u) => (defOf(s, u.id)?.cost ?? 0) >= (level === "master" ? 5 : 6)
            || (u.atk >= (level === "master" ? 3 : 4) && findUnit(s, u.uid)?.row === "front"));
        const best = candidates.sort((a, b) => (defOf(s, b.id)?.cost ?? 0) - (defOf(s, a.id)?.cost ?? 0))[0];
        if (best) return { type: "cast", uid: card.uid, targets: [best.uid] };
        break;
      }
      case "sou-soukan-no-arashi": {
        // 価値の高い2体をまとめて戻す。1体だけでも大型・高AP前衛なら撃つ
        const candidates = t.uids.map(targetOf).filter((u): u is Unit => !!u)
          .sort((a, b) => unitValue(b) - unitValue(a));
        const top = candidates.slice(0, 2);
        const costSum = top.reduce((sum, u) => sum + (defOf(s, u.id)?.cost ?? 0), 0);
        const first = top[0];
        if (top.length >= 2 && (costSum >= 7 || top.every((u) => u.atk >= 3)
          || (level === "master" && costSum >= 6))) {
          return { type: "cast", uid: card.uid, targets: top.map((u) => u.uid) };
        }
        if (first && ((defOf(s, first.id)?.cost ?? 0) >= 6
          || (first.atk >= 4 && findUnit(s, first.uid)?.row === "front"))) {
          return { type: "cast", uid: card.uid, targets: [first.uid] };
        }
        break;
      }
      case "reito-ice": {
        const threats = op.front.concat(op.back).filter((u) => u.atk >= 3).sort((a, b) => b.atk - a.atk);
        const best = threats[0];
        if (best && (style === "control" || style === "midrange" || style === "ramp" || best.atk >= 4)) {
          return { type: "cast", uid: card.uid, targets: [best.uid] };
        }
        break;
      }
      case "seijaku-no-kane": {
        // 相手の前衛・後衛を問わず2体までを次の相手ターン終了まで
        // アタック不可・ガード不可にして1枚ドロー。ガードできる前衛を
        // 止める価値（このターンのアタックを通す）と止めるAPの合計で選ぶ。
        // 既に攻守とも止まっているユニットは対象にしない
        if (pl.deck.length === 0) break;
        const scoreOf = (u: Unit): number => {
          let sc = u.atk * 1.2;
          if (op.front.some((x) => x.uid === u.uid) && !u.token
            && u.attacksUsed === 0 && !u.guarded && !cantGuardActive(s, u, 1 - p)) {
            sc += 2.2 + u.hp * 0.25;
          }
          if (cantAttackActive(s, u, 1 - p)) sc -= u.atk * 0.9;
          return sc;
        };
        const pick = op.front.concat(op.back)
          .filter((u) => !(cantAttackActive(s, u, 1 - p) && cantGuardActive(s, u, 1 - p)))
          .sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 2);
        if (!pick.length) break;
        const sum = pick.reduce((acc, u) => acc + scoreOf(u), 0);
        const guardsStopped = pick.filter((u) =>
          op.front.some((x) => x.uid === u.uid) && !u.token
          && u.attacksUsed === 0 && !u.guarded && !cantGuardActive(s, u, 1 - p)).length;
        const myAttackers = pl.front.filter((u) =>
          u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p)).length;
        const use = level === "weak" ? sum >= 7
          : pick.length >= 2
            ? (sum >= 5.5 || (guardsStopped >= 1 && myAttackers >= 1 && sum >= 4.5)
              || (pl.hand.length <= 3 && sum >= 4))
            : (sum >= 5 || (guardsStopped >= 1 && myAttackers >= 2 && sum >= 4.2));
        if (use) return { type: "cast", uid: card.uid, targets: pick.map((u) => u.uid) };
        break;
      }
      case "hono-no-ya": {
        // 前衛・後衛問わず1ダメージ、ドローなし。LP1を落とせる時だけ撃つ
        // （後衛の高AP・巫女系を優先して落とす）
        const candidates = t.uids.map(targetOf).filter((u): u is Unit => !!u);
        const kill = candidates.filter((u) => u.hp <= 1)
          .sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (kill) return { type: "cast", uid: card.uid, targets: [kill.uid] };
        break;
      }
      case "funsai-no-ichigeki": {
        // 前衛1体に4ダメージ。倒せる前衛（高AP・高コスト優先）を狙い、
        // 小さい前衛しかいない時は温存する。AP4以上をLP1まで削れる場合も撃つ
        const candidates = t.uids.map(targetOf).filter((u): u is Unit => !!u);
        const kills = candidates.filter((u) => u.hp <= 4
          && (u.atk >= 3 || (defOf(s, u.id)?.cost ?? 0) >= 4
            || (level === "master" && u.atk >= 2 && unitValue(u) >= 5)));
        const bestKill = kills.sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (bestKill) return { type: "cast", uid: card.uid, targets: [bestKill.uid] };
        const chip = candidates.filter((u) => u.atk >= 4 && u.hp === 5)
          .sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (chip && (style === "aggro" || level === "master")) {
          return { type: "cast", uid: card.uid, targets: [chip.uid] };
        }
        break;
      }
      case "koyosei-no-mure":
        return { type: "cast", uid: card.uid, targets: [] };
      case "goyoku-na-shukuen":
        if (pl.deck.length > 3) return { type: "cast", uid: card.uid, targets: [] };
        break;
      case "chiisaki-monotachi-no-funki": {
        // 対象2体以上なら全体+1/+1＋1ドローで十分。1体でも前衛の高APなら撃ち、
        // 手札が細い時はドロー目的でも撃つ（対象ゼロの空撃ちはしない）
        const buffTargets = pl.front.concat(pl.back).filter((u) => isFunkiTarget(s, u));
        if (buffTargets.length >= 2
          || buffTargets.some((u) => u.atk >= 2 && pl.front.some((x) => x.uid === u.uid))
          || (buffTargets.length >= 1 && pl.hand.length <= 2 && pl.deck.length > 3)) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "udon": {
        const damaged = t.uids.map(targetOf).filter((u): u is Unit => !!u)
          .filter((u) => u.hp < u.maxHp && u.atk >= 2)
          .sort((a, b) => unitValue(b) - unitValue(a));
        const first = damaged[0];
        if (first) {
          // 2体とも1以上傷ついていれば振り分け、そうでなければ1体に2回復
          const second = damaged[1];
          const targets = second && first.maxHp - first.hp === 1 ? [first.uid, second.uid] : [first.uid];
          return { type: "cast", uid: card.uid, targets };
        }
        if (style !== "mofumofu" && pl.hand.length <= 2) {
          const any = t.uids.map(targetOf).filter((u): u is Unit => !!u)[0];
          if (any) return { type: "cast", uid: card.uid, targets: [any.uid] };
        }
        break;
      }
      default:
        break;
    }
  }
  return null;
}
function spellPriority(id: string): number {
  const order = ["shuen", "dragon-breath", "kaen-hosha", "raigeki", "funsai-no-ichigeki", "sou-soukan-no-arashi",
    "seijaku-no-kane", "soukan-no-kaze", "reito-ice", "chiisaki-monotachi-no-funki", "koyosei-no-mure",
    "goyoku-na-shukuen", "hono-no-ya", "udon"];
  const i = order.indexOf(id);
  return i < 0 ? 0 : order.length - i;
}

function cpuSummonOrConvert(s: GameState, p: number, style: string, level: CpuLevel = "normal"): GameAction | null {
  const pl = s.players[p];
  if (!pl || pl.attackStarted) return null;
  const units = pl.hand.filter((c) => {
    const def = defOf(s, c.id);
    if (def?.type !== "unit" || canPlayReason(s, p, c)) return false;
    // 決戦の覇竜：自傷は一番手前の砦（砦がなければ城）へ自動で入る。
    // 両砦が壊れていて自傷で城が落ちるなら出さない
    if (def.summonSelfDamage && frontBaseIndex(pl) === null && pl.hq <= def.summonSelfDamage) return false;
    // 自傷で最後の砦が壊れて決戦状態に入る場合は、城に余裕があり
    // 相手の前衛が薄く、決戦マナで出したい大型がある時だけ出す
    // （相手に戦利品が入り、城を直接狙われるようになるため）
    if (def.summonSelfDamage && !isAccelerated(s)) {
      const front = frontBaseIndex(pl);
      if (front !== null && (pl.bases[front] ?? 0) <= def.summonSelfDamage
        && (pl.bases[1 - front] ?? 0) <= 0) {
        const opFrontAtk = (s.players[1 - p]?.front ?? []).reduce((sum, u) => sum + u.atk, 0);
        const bigInHand = pl.hand.some((x) => {
          const d = defOf(s, x.id);
          return !!d && d.type === "unit" && d.cost >= 6 && x.uid !== c.uid;
        });
        if (!(pl.hq >= 7 && opFrontAtk <= 4 && (bigInHand || isStrongPlus(level)))) return false;
      }
    }
    return true;
  });
  if (units.length) {
    // 高コスト優先。ただし手札に安いユニットが複数あれば展開を優先する場面もある
    const sorted = units.slice().sort((a, b) => (defOf(s, b.id)?.cost ?? 0) - (defOf(s, a.id)?.cost ?? 0));
    const best = sorted[0];
    if (best) return { type: "summon", uid: best.uid };
  }
  // 錬成：あと1マナで出せるユニットがある／ランプ系は積極的に
  const canConvert = !pl.converted && !(s.firstPlayer === p && pl.turnCount === 1);
  if (canConvert && pl.hand.length >= 2) {
    const nextUnit = pl.hand.filter((c) => defOf(s, c.id)?.type === "unit" && effectiveCost(s, p, c.id) === pl.energy + 1);
    const fodder = pl.hand
      .filter((c) => !nextUnit.some((u) => u.uid === c.uid))
      // 最強は決戦の覇竜を錬成材料にしない（2枚目以降も温存する）
      .filter((c) => !(level === "master" && (defOf(s, c.id)?.doubleAttack || defOf(s, c.id)?.doubleAttackDecisiveOnly)))
      .sort((a, b) => fodderScore(s, b.id, style) - fodderScore(s, a.id, style))[0];
    if (fodder && (nextUnit.length > 0 || style === "ramp" || pl.energy >= 8)) {
      return { type: "convert", uid: fodder.uid };
    }
  }
  return null;
}
function fodderScore(s: GameState, id: string, style: string): number {
  const c = defOf(s, id);
  if (!c) return 0;
  let score = c.cost;
  if (c.type === "spell" && (spellEffectId(s, id) === "shuen" || spellEffectId(s, id) === "dragon-breath")) score -= 6; // 除去は温存
  if (c.type === "spell" && spellEffectId(s, id) === "sou-soukan-no-arashi") score -= 3; // 2体戻しも温存寄り
  if (c.type === "spell" && spellEffectId(s, id) === "seijaku-no-kane") score -= 2; // 2体止めも温存寄り
  if (c.type === "spell" && spellEffectId(s, id) === "funsai-no-ichigeki") score -= 2; // 前衛除去も温存寄り
  if (style === "ramp" && c.type === "unit" && c.cost >= 6) score -= 6; // 大型は温存
  return score;
}

/**
 * 強いCPUのランプ／コントロール限定の選択肢：
 * 「決戦状態になるまでアタックしない」受けの構えを取るかどうか。
 * 常に取るのではなく、手札（まだ出せない大型・温存したい除去）と
 * 盤面（前衛の有利不利・ガードの厚さ・砦の残り・相手の圧力）で毎ターン判定する。
 * 決戦状態に入ればマナ収入+4で大型や除去を連打できるため、
 * それまではアタック宣言をせず迎撃も発生させずに貯める、という狙い。
 * 逆に、砦を壊して自分から決戦状態にできる／盤面が有利／待つ手札がない
 * 場合は通常どおりアタックする。長引きすぎ防止にターン数でも攻めへ寄せる。
 */
export function cpuHoldsAttacksUntilDecisive(s: GameState, p: number, level: CpuLevel): boolean {
  const pl = s.players[p];
  const op = s.players[1 - p];
  if (!pl || !op || !isStrongPlus(level)) return false;
  if (pl.deckType !== "ramp" && pl.deckType !== "control" && pl.deckType !== "haryu") return false;
  if (isAccelerated(s) || pl.attackStarted) return false;
  const attackers = pl.front.filter((u) =>
    u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p));
  if (!attackers.length) return false;

  if (pl.deck.length < 12) return false; // デッキ切れの時計：待つほど不利
  const structAtk = attackers.filter((u) => !u.token)
    .reduce((sum, u) => sum + u.atk * (maxAttacks(s, u) - u.attacksUsed), 0);
  const opBasesLeft = op.bases.filter((hp) => hp > 0);
  const opBaseHp = Math.min(...opBasesLeft);
  // 自分から砦を壊して決戦状態にできる／ガード不在で砦を一方的に削れるなら攻める
  if (opBasesLeft.length === 1 && structAtk >= opBaseHp) return false;
  if (op.front.length === 0 && op.back.length === 0 && structAtk >= 4) return false;
  if (structAtk >= 9 && op.bases.reduce((sum, hp) => sum + Math.max(hp, 0), 0) <= 4) return false;
  if (op.front.length === 0 && structAtk >= 3) return false;

  let score = pl.deckType === "ramp" || pl.deckType === "haryu" ? 0.5 : 0;
  // 手札：決戦状態のマナ+4で出したい大型・温存したい除去があるほど待つ
  let bigWaiting = 0;
  let removal = 0;
  for (const card of pl.hand) {
    const c = defOf(s, card.id);
    if (!c) continue;
    if (c.type === "unit" && c.cost >= 7 && effectiveCost(s, p, card.id) > pl.energy) {
      bigWaiting += c.cost >= 9 ? 3 : 2;
    }
    const eff = spellEffectId(s, card.id);
    if (eff === "shuen" || eff === "dragon-breath") removal += 1.5;
    if (eff === "sou-soukan-no-arashi") removal += 1;
  }
  score += Math.min(bigWaiting, 4) + Math.min(removal, 3);
  if (pl.hand.length >= 5) score += 1;
  if (pl.hand.length <= 2) score -= 2; // 待つ材料がないなら攻める

  // 盤面：前衛で負けている／厚いガードがいるほど、アタックの見返りが薄い
  const ownValue = pl.front.reduce((sum, u) => sum + unitValue(u), 0);
  const opValue = op.front.reduce((sum, u) => sum + unitValue(u), 0);
  if (opValue >= ownValue + 4) score += 2;
  else if (opValue > ownValue) score += 1;
  else if (ownValue >= opValue + 6) score -= 3;
  else if (ownValue > opValue + 2) score -= 1.5;
  if (op.front.filter((u) => u.hp >= 3).length >= 2) score += 1;
  if (attackers.every((u) => u.hp <= 2) && op.front.some((u) => u.atk >= 2)) score += 1;

  // 砦：自分の砦が削れているほど決戦状態が近く、相手の砦が脆いほど攻め得
  const ownBasesLeft = pl.bases.filter((hp) => hp > 0);
  if (ownBasesLeft.length === 1) score += 2;
  const ownBaseHp = pl.bases.reduce((sum, hp) => sum + Math.max(hp, 0), 0);
  if (ownBaseHp <= 3) score += 1.5;
  else if (ownBaseHp <= 5) score += 0.5;
  if (opBasesLeft.length === 1) score -= 2;
  if (opBaseHp <= 2) score -= 1.5;

  // 相手の圧力：相手が砦を壊しに来ているなら、待てば決戦状態になる。
  // 相手の前衛が空なら、決戦状態は自分から作るしかない
  const opAtk = op.front.reduce((sum, u) => sum + u.atk, 0);
  if (opAtk >= 4) score += 1;
  if (op.front.length === 0) score -= 2;

  // 長引きすぎ・山札切れ防止：終盤は待つ価値を下げる
  if (pl.turnCount >= 10) score -= Math.min((pl.turnCount - 9) * 0.7, 4);
  if (pl.deck.length <= 8) score -= 2;

  // 最強は温存構えの選択肢を少し広く持つ（採否は深い探索で比べる）。
  // 強いは温存しすぎると決戦入りが遅れて不利になるため条件を厳しくする
  // （テスト版のランプ同士256試合測定で確認した調整）
  return score >= (level === "master" ? 2.5 : 4.5);
}

function cpuAttack(
  s: GameState, p: number, level: CpuLevel, style: string, forcedUid?: number,
): GameAction | null {
  const pl = s.players[p];
  const op = s.players[1 - p];
  if (!pl || !op) return null;
  if (forcedUid === undefined && cpuHoldsAttacksUntilDecisive(s, p, level)) return null;
  const attackers = pl.front.filter((u) =>
    u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p)
    && (forcedUid === undefined || u.uid === forcedUid));
  if (!attackers.length) return null;
  const structTarget = bothBasesDown(op)
    ? { kind: "hq" as const }
    : { kind: "base" as const, idx: op.bases[0] > 0 ? 0 : 1 };
  const structHp = structTarget.kind === "hq" ? op.hq : (op.bases[structTarget.idx] ?? 0);

  // リーサル：城を壊せるなら最優先
  if (structTarget.kind === "hq") {
    const totalAtk = attackers.filter((u) => !u.token).reduce((sum, u) => sum + castleAttackDamage(s, u) * (maxAttacks(s, u) - u.attacksUsed), 0);
    if (totalAtk >= op.hq) {
      const a = attackers.find((u) => !u.token);
      if (a) return { type: "attack", uid: a.uid, target: structTarget };
    }
  }
  for (const a of attackers.slice().sort((x, y) => y.atk - x.atk)) {
    if (a.token) {
      const kill = op.front.filter((u) => u.hp <= a.atk).sort((x, y) => y.atk - x.atk)[0];
      if (kill) return { type: "attack", uid: a.uid, target: { kind: "unit", uid: kill.uid } };
      const chip = op.front.slice().sort((x, y) => y.atk - x.atk)[0];
      if (chip && level !== "strong") return { type: "attack", uid: a.uid, target: { kind: "unit", uid: chip.uid } };
      if (chip && chip.atk >= (level === "master" ? 2 : 3)) return { type: "attack", uid: a.uid, target: { kind: "unit", uid: chip.uid } };
      continue;
    }
    // 砦を壊せる／アグロは砦優先
    const breaksStruct = (structTarget.kind === "hq" ? castleAttackDamage(s, a) : a.atk) >= structHp;
    if (breaksStruct || style === "aggro") {
      if (!(level === "weak" && rnd(0.3))) return { type: "attack", uid: a.uid, target: structTarget };
    }
    // 有利なトレード
    const trades = op.front.filter((u) => u.hp <= a.atk && (u.atk < a.hp || unitValue(u) > unitValue(a) + 1))
      .sort((x, y) => unitValue(y) - unitValue(x));
    const trade = trades[0];
    if (trade && style !== "aggro") return { type: "attack", uid: a.uid, target: { kind: "unit", uid: trade.uid } };
    if (trade && trade.atk >= 4) return { type: "attack", uid: a.uid, target: { kind: "unit", uid: trade.uid } };
    // それ以外は砦・城へ（弱いCPUはたまにユニットへ）
    if (level === "weak" && rnd(0.35) && op.front.length) {
      const t = pick(op.front);
      if (t) return { type: "attack", uid: a.uid, target: { kind: "unit", uid: t.uid } };
    }
    return { type: "attack", uid: a.uid, target: structTarget };
  }
  return null;
}

/**
 * 旧CPU（固定優先順位＋条件分岐＋盤面評価と先読み）。
 * 弱い・普通・強いはこれを使う（強いは探索エンジン導入前の強さ）。
 * 探索エンジンを使うのは最強だけ。自動対戦テストの比較対象としても残す。
 * CPUの次の1手を返す。CPUの判断でない場合は null
 */
export function cpuNextActionLegacy(s: GameState, cpu: number, level: CpuLevel): GameAction | null {
  if (s.phase === "over") return null;
  const pl = s.players[cpu];
  if (!pl) return null;
  if (s.phase === "mulligan") {
    return pl.mulliganDone ? null : { type: "mulligan", uids: cpuMulligan(s, cpu, level) };
  }
  const decider = decisionPlayer(s);
  if (decider !== cpu) return null;
  if (s.pending) {
    switch (s.pending.kind) {
      case "guard": return cpuGuard(s, cpu, level);
      case "counterGuard": return cpuCounterGuard(s, cpu, level);
      case "bonus": return cpuBonus(s, cpu, level);
      case "selfDamage": return cpuSelfDamage(s, cpu, level);
      case "counterTarget": return cpuCounterTarget(s, cpu);
    }
  }
  const style = styleOf(pl.deckType);
  // 【連撃】の2回目は強制。呪文や他のユニットのアタックより先に行う
  const forced = forcedSecondAttackOf(s);
  if (forced?.player === cpu) {
    const op = s.players[1 - cpu];
    return cpuAttack(s, cpu, level, style, forced.unit.uid)
      ?? { type: "attack", uid: forced.unit.uid, target: op && bothBasesDown(op)
        ? { kind: "hq" as const }
        : { kind: "base" as const, idx: (op?.bases[0] ?? 0) > 0 ? 0 : 1 } };
  }
  // 召喚・錬成 → 呪文 → アタック → （アタック後の呪文）→ 終了
  const summon = cpuSummonOrConvert(s, cpu, style, level);
  if (summon) return summon;
  const spell = cpuSpell(s, cpu, level, style);
  if (spell && !pl.attackStarted) return spell;
  const attack = cpuAttack(s, cpu, level, style);
  if (attack) return attack;
  if (spell) return spell;
  return { type: "endTurn" };
}

/** CPU戦シミュレーション用：両者CPUで最後まで進める（検証用） */
export function simulateCpuGame(s: GameState, level: CpuLevel, maxSteps = 4000): GameState {
  for (let i = 0; i < maxSteps && s.phase !== "over"; i++) {
    const decider = s.phase === "mulligan"
      ? (s.players[0].mulliganDone ? 1 : 0)
      : decisionPlayer(s);
    if (decider === null) break;
    const action = cpuNextAction(s, decider, level);
    if (!action) break;
    const err = applyAction(s, decider, action);
    if (err) throw new Error(`CPU action rejected: ${err} (${JSON.stringify(action)})`);
  }
  return s;
}

// ============================================================
// 探索エンジン（最強のみ。強いは以前のヒューリスティックのまま）
//
// 旧CPUの固定優先順位ではなく、盤面を複製して合法手を実際に
// シミュレーションするビームサーチでターンを丸ごと最適化する。
//
// - 自分のターン：召喚・錬成・呪文・アタック順・対象・戦利品・
//   ターン終了までをビームサーチで比較する（自傷は一番手前の砦へ自動）
// - 相手のガード／迎撃対象／戦利品は「相手が最善を選ぶ」前提で
//   最も不利な分岐だけを残す（minimax）
// - 自分のターンの候補ごとに、相手の反撃ターンもビームサーチで
//   最小化し、次の自分のターン開始時点の盤面で評価する
// - リーサル（そのターンに勝てる手順）は専用のAND-OR探索で
//   最優先に探す（相手の全ガード分岐でも勝てる手順だけ採用）
// - 公平性：相手の手札・山札の中身は参照しない。公開情報
//   （相手の盤面・墓場・手札枚数・山札枚数）とプリセットデッキの
//   採用率から未知カードを推測してサンプリングする（決定化）。
//   自分の山札の順番も見ず、既知の構成だけをシャッフルする
// - 探索には時間上限を設け、計画をキャッシュして1手ごとに
//   再探索しない（相手の判断が想定と違った時だけ再計画する）
// ============================================================

/** 探索用乱数（テストで再現性が要る場合はシード固定できる） */
let searchRngState = (Date.now() % 2147483647) || 1;
export function setCpuSearchSeed(seed: number | null): void {
  searchRngState = seed === null
    ? (Date.now() % 2147483647) || 1
    : (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  lastOwnPlanKey = "";
  planCache.clear();
}
function searchRnd(): number {
  // mulberry32
  searchRngState = (searchRngState + 0x6d2b79f5) | 0;
  let t = searchRngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export interface CpuSearchStats {
  plans: number; cacheHits: number; lethalFound: number;
  totalMs: number; maxMs: number; nodes: number;
  lastBudgetMs: number; maxBudgetMs: number;
}
const searchStats: CpuSearchStats = {
  plans: 0, cacheHits: 0, lethalFound: 0, totalMs: 0, maxMs: 0, nodes: 0,
  lastBudgetMs: 0, maxBudgetMs: 0,
};
/** 同じ自分のターンで再探索したかどうか（再探索は予算を落とす） */
let lastOwnPlanKey = "";
export function getCpuSearchStats(): CpuSearchStats { return { ...searchStats }; }
export function resetCpuSearchStats(): void {
  searchStats.plans = 0; searchStats.cacheHits = 0; searchStats.lethalFound = 0;
  searchStats.totalMs = 0; searchStats.maxMs = 0; searchStats.nodes = 0;
  searchStats.lastBudgetMs = 0; searchStats.maxBudgetMs = 0;
  lastOwnPlanKey = "";
  planCache.clear();
}

interface SearchOpts {
  level: CpuLevel;
  /** セグメントごとのビーム幅（自分のターンが最も広い） */
  beamWidths: number[];
  candidateCounts: number[];
  timeMs: number;
  determinizations: number;
  maxDepthPerSegment: number;
}

/**
 * 探索予算（最強のみ。限界まで強くするため、待ち時間として
 * 許容できる上限まで使う）。
 * 1回のプラン探索で最大2.6秒、ガード判断は1.3秒、迎撃の対象・
 * ガードは1.1秒まで考える。ガード結果などで同じターンを再探索する
 * 時は1.3秒に落として、ターン全体の待ち時間を抑える。
 * 締切は壁時計なので端末が遅くても固まる時間は上限で止まる。
 * 強いは探索せず、以前のヒューリスティックで即座に決める。
 */
function searchBudgetMs(s: GameState, cpu: number, level: CpuLevel): number {
  const pend = s.pending;
  if (pend?.kind === "guard") return 1300;
  if (pend?.kind === "counterTarget" || pend?.kind === "counterGuard") {
    return 1100;
  }
  if (s.current === cpu) {
    const key = `${cpu}:${level}:${s.turnNumber}`;
    const replanning = lastOwnPlanKey === key;
    lastOwnPlanKey = key;
    if (replanning) return 1300;
  }
  return 2600;
}

function searchOpts(s: GameState, cpu: number, level: CpuLevel, timeMs: number): SearchOpts {
  // 盤面が大きい時は幅を絞って時間内に終端評価まで届かせ、
  // 小さい時は幅・候補を広げて読み漏らしを減らす（テスト版と同じ形）
  const me = s.players[cpu] as PlayerState;
  const op = s.players[1 - cpu] as PlayerState;
  const complexity = me.hand.length + me.front.length + op.front.length;
  // 最強のみ：予算2.6秒に合わせて幅・候補・決定化を上限まで広げる。
  // 盤面が大きい時だけ幅を絞り、時間切れで終端評価まで届かない
  // 事態を避ける（幅だけ広げて打ち切られると逆に弱くなるため、
  // 予算とセットで増やす）
  const width = complexity >= 20 ? 32 : complexity >= 14 ? 54 : 72;
  return {
    level,
    beamWidths: [
      width,
      Math.max(20, Math.round(width * 0.65)),
      Math.max(16, Math.round(width * 0.5)),
      Math.max(13, Math.round(width * 0.4)),
    ],
    candidateCounts: complexity >= 20 ? [13, 6, 5, 4] : [20, 9, 6, 5],
    timeMs,
    determinizations: 3,
    maxDepthPerSegment: complexity >= 20 ? 20 : complexity >= 14 ? 24 : 30,
  };
}

// ---------- 盤面の複製（ログ・カスタム定義は共有して高速化） ----------
function clonePlayer(pl: PlayerState): PlayerState {
  return {
    ...pl,
    deck: pl.deck.slice(), hand: pl.hand.slice(), discard: pl.discard.slice(),
    front: pl.front.map((u) => ({ ...u })), back: pl.back.map((u) => ({ ...u })),
    bases: [pl.bases[0], pl.bases[1]],
  };
}
function cloneState(s: GameState): GameState {
  return {
    ...s,
    players: [clonePlayer(s.players[0]), clonePlayer(s.players[1])],
    pending: s.pending ? { ...s.pending } : null,
    forcedSecondAttack: s.forcedSecondAttack ? { ...s.forcedSecondAttack } : null,
    log: [],
  };
}

// ---------- 公開情報だけの署名（計画キャッシュの照合用） ----------
function publicSig(s: GameState, cpu: number): string {
  const parts: string[] = [
    s.phase, String(s.current), String(s.turnNumber),
    s.pending ? JSON.stringify(s.pending) : "-",
    s.forcedSecondAttack ? `${s.forcedSecondAttack.player}:${s.forcedSecondAttack.uid}` : "-",
  ];
  for (let p = 0; p < 2; p++) {
    const pl = s.players[p] as PlayerState;
    parts.push([
      pl.energy, pl.bases[0], pl.bases[1], pl.hq, pl.turnCount,
      pl.converted ? 1 : 0, pl.attackStarted ? 1 : 0, pl.baseDeclared,
      pl.counterGuaranteed ? 1 : 0, pl.counterBoosted ? 1 : 0,
      pl.deck.length, pl.mulliganDone ? 1 : 0,
    ].join(","));
    const unitSig = (u: Unit) =>
      `${u.uid}.${u.id}.${u.atk}.${u.hp}.${u.attacksUsed}.${u.guarded ? 1 : 0}.${u.cantAttackTurn ?? 0}.${u.cantGuardTurn ?? 0}.${u.token ? 1 : 0}`;
    parts.push(pl.front.map(unitSig).join(";"));
    parts.push(pl.back.map(unitSig).join(";"));
    parts.push(pl.discard.map((c) => c.id).join(";"));
    // 自分の手札は既知、相手の手札は枚数だけ（公平性）
    parts.push(p === cpu ? pl.hand.map((c) => `${c.uid}.${c.id}`).join(";") : `h${pl.hand.length}`);
  }
  return parts.join("|");
}

/** 探索内部の重複除去用署名（決定化された世界の中でのみ使う） */
function stateSig(s: GameState): string {
  const parts: string[] = [
    String(s.current), s.pending ? JSON.stringify(s.pending) : "-",
    s.forcedSecondAttack ? `${s.forcedSecondAttack.player}:${s.forcedSecondAttack.uid}` : "-",
  ];
  for (let p = 0; p < 2; p++) {
    const pl = s.players[p] as PlayerState;
    parts.push([
      pl.energy, pl.bases[0], pl.bases[1], pl.hq, pl.turnCount,
      pl.converted ? 1 : 0, pl.attackStarted ? 1 : 0, pl.baseDeclared,
      pl.counterGuaranteed ? 1 : 0, pl.deck.length,
      pl.deck.length ? (pl.deck[pl.deck.length - 1]?.id ?? "") : "",
    ].join(","));
    const unitSig = (u: Unit) =>
      `${u.id}.${u.atk}.${u.hp}.${u.attacksUsed}.${u.guarded ? 1 : 0}.${u.cantAttackTurn ?? 0}.${u.cantGuardTurn ?? 0}`;
    parts.push(pl.front.map(unitSig).sort().join(";"));
    parts.push(pl.back.map(unitSig).sort().join(";"));
    parts.push(pl.hand.map((c) => c.id).sort().join(";"));
  }
  return parts.join("|");
}

// ---------- 決定化：未知情報を公開情報から推測する ----------
/** プリセットデッキ全体での採用枚数（公開情報としてのメタ推測） */
const META_WEIGHT: Record<string, number> = (() => {
  const w: Record<string, number> = {};
  for (const recipe of Object.values(DECK_RECIPES)) {
    for (const [id, n] of Object.entries(recipe)) w[id] = (w[id] ?? 0) + n;
  }
  return w;
})();

function determinize(s: GameState, cpu: number): GameState {
  const st = cloneState(s);
  const me = st.players[cpu] as PlayerState;
  const op = st.players[1 - cpu] as PlayerState;
  // 自分の山札：構成は既知だが順番は知らないのでシャッフルする
  for (let i = me.deck.length - 1; i > 0; i--) {
    const j = Math.floor(searchRnd() * (i + 1));
    const t = me.deck[i] as { uid: number; id: string };
    me.deck[i] = me.deck[j] as { uid: number; id: string };
    me.deck[j] = t;
  }
  // 相手の手札＋山札：中身は見ず、公開情報から推測して割り当てる。
  // 既に見えている相手カード（盤面・墓場）の分だけ同名上限3枚から引く。
  const unknownCount = op.hand.length + op.deck.length;
  if (unknownCount > 0) {
    const seen = new Map<string, number>();
    for (const u of op.front.concat(op.back)) {
      if (!u.token) seen.set(u.id, (seen.get(u.id) ?? 0) + 1);
    }
    for (const c of op.discard) seen.set(c.id, (seen.get(c.id) ?? 0) + 1);
    const pool: { id: string; weight: number; left: number }[] = [];
    for (const [id, def] of Object.entries(CARDS)) {
      if (def.token) continue;
      const left = 3 - (seen.get(id) ?? 0);
      if (left <= 0) continue;
      pool.push({ id, weight: 1 + (META_WEIGHT[id] ?? 0), left });
    }
    // 相手のカスタムカードが見えている場合は、その定義も候補に入れる
    if (st.customCards) {
      for (const id of Object.keys(st.customCards)) {
        if (CARDS[id]) continue;
        const left = 3 - (seen.get(id) ?? 0);
        if (left > 0) pool.push({ id, weight: 4, left });
      }
    }
    const sampled: string[] = [];
    for (let n = 0; n < unknownCount && pool.length; n++) {
      let total = 0;
      for (const e of pool) total += e.weight;
      let r = searchRnd() * total;
      let picked = pool[pool.length - 1] as { id: string; weight: number; left: number };
      for (const e of pool) {
        r -= e.weight;
        if (r <= 0) { picked = e; break; }
      }
      sampled.push(picked.id);
      picked.left--;
      if (picked.left <= 0) pool.splice(pool.indexOf(picked), 1);
    }
    // uid は元の手札・山札のものを再利用する（衝突回避）
    const uids = op.hand.concat(op.deck).map((c) => c.uid);
    const cards = sampled.map((id, i) => ({ uid: uids[i] ?? -(i + 1), id }));
    op.hand = cards.slice(0, op.hand.length);
    op.deck = cards.slice(op.hand.length);
  }
  return st;
}

// ---------- 盤面評価関数 ----------
const SPELL_HAND_VALUE: Record<string, number> = {
  "shuen": 27, "dragon-breath": 23, "raigeki": 17, "sou-soukan-no-arashi": 18,
  "soukan-no-kaze": 16, "kaen-hosha": 16, "funsai-no-ichigeki": 16, "seijaku-no-kane": 17, "reito-ice": 14, "koyosei-no-mure": 15,
  "chiisaki-monotachi-no-funki": 15, "goyoku-na-shukuen": 14, "hono-no-ya": 10, "udon": 12,
};
function handCardValue(s: GameState, id: string): number {
  const def = defOf(s, id);
  if (!def) return 8;
  if (def.type === "spell") return SPELL_HAND_VALUE[spellEffectId(s, id)] ?? 12;
  let v = 8.5 + def.cost * 2.3;
  if (def.doubleAttackDecisiveOnly) v += 7; // 決戦の覇竜は切り札として温存価値が高い
  if (def.haste) v += 3;
  return v;
}

function unitBoardValue(s: GameState, u: Unit, owner: number, row: "front" | "back"): number {
  const def = defOf(s, u.id);
  const cost = def?.cost ?? Math.max(1, Math.round((u.atk + u.maxHp - 1)));
  let v = u.atk * 10.5 + u.hp * 6.8 + cost * 1.6;
  const cant = cantAttackActive(s, u, owner);
  if (row === "front") {
    if (u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cant) v += u.atk * 2.6;
    // ガード能力：まだアタックしておらず割り込める前衛は守りの要
    // （「静寂の鐘」で止まっている前衛はガードできない）
    if (!u.token && u.attacksUsed === 0 && !u.guarded && !cantGuardActive(s, u, owner)) v += 5 + u.hp * 1.3;
  } else {
    v = v * 0.94 + 3; // 後衛は前衛除去から守られ、次ターン進軍する
  }
  if (u.token) v *= 0.72;
  if (cant) v -= u.atk * 3.5;
  if (def?.doubleAttackDecisiveOnly) v += isAccelerated(s) ? u.atk * 7 : 8;
  else if (u.doubleAttack || def?.doubleAttack) v += u.atk * 5;
  if (u.guarded) v -= 2;
  return v;
}

/** 攻める側が次のターンに砦・城へ通せる見込みダメージの脅威値 */
function structThreat(s: GameState, attackerSide: number): number {
  const atk = s.players[attackerSide] as PlayerState;
  const def = s.players[1 - attackerSide] as PlayerState;
  const attackers = atk.front.concat(atk.back)
    .filter((u) => u.atk > 0 && !cantAttackActive(s, u, attackerSide) && !u.token)
    .map((u) => u.atk * maxAttacks(s, u) + (bothBasesDown(def) && isFinalShowdown(s) ? maxAttacks(s, u) : 0))
    .sort((a, b) => b - a);
  if (!attackers.length) return 0;
  const guardCount = def.front.filter((u) => !u.token && !cantGuardActive(s, u, 1 - attackerSide)).length;
  // ガードは大きなアタックから止めに来る想定で割り引く
  let effective = 0;
  attackers.forEach((a, i) => { effective += i < guardCount ? a * 0.15 : a; });
  if (bothBasesDown(def)) {
    if (effective >= def.hq) return 240 + (effective - def.hq) * 10;
    return effective * 7 + (def.hq - effective <= 2 ? 42 : 0);
  }
  const frontIdx = frontBaseIndex(def) ?? 0;
  const frontHp = def.bases[frontIdx] ?? 0;
  if (effective >= frontHp) {
    const behind = frontIdx === 0 ? Math.max(def.bases[1], 0) : def.hq;
    return 46 + Math.min(effective - frontHp, behind) * 5;
  }
  return effective * 3.2;
}

function castleValue(hq: number): number {
  return hq * 11 + (hq <= 4 ? (5 - hq) * 9 : 0);
}
function baseValue(pl: PlayerState): number {
  let v = 0;
  for (const hp of pl.bases) if (hp > 0) v += 26 + hp * 6.5;
  if (bothBasesDown(pl)) v -= 30; // 決戦状態入り＋城が直接狙われる
  return v;
}

/** cpu 視点の盤面評価。大きいほど cpu 有利 */
export function evaluateState(s: GameState, cpu: number): number {
  if (s.phase === "over") {
    if (s.winner === cpu) return 100000;
    if (s.winner === 1 - cpu) return -100000;
    return 0;
  }
  const me = s.players[cpu] as PlayerState;
  const op = s.players[1 - cpu] as PlayerState;
  const style = styleOf(me.deckType);
  const structW = style === "aggro" ? 1.18 : style === "control" || style === "ramp" ? 0.94 : 1;
  const resourceW = style === "control" || style === "ramp" ? 1.12 : style === "aggro" ? 0.9 : 1;

  let score = 0;
  // 城・砦の耐久
  score += (castleValue(me.hq) - castleValue(op.hq)) * structW;
  score += (baseValue(me) - baseValue(op)) * structW;
  // 盤面の戦力（前衛・後衛、ガード能力、特殊効果込み）
  for (const u of me.front) score += unitBoardValue(s, u, cpu, "front");
  for (const u of me.back) score += unitBoardValue(s, u, cpu, "back");
  for (const u of op.front) score -= unitBoardValue(s, u, 1 - cpu, "front");
  for (const u of op.back) score -= unitBoardValue(s, u, 1 - cpu, "back");
  // 手札（自分は中身の価値、相手は枚数だけ＝公平性）
  const myHand = me.hand.map((c) => handCardValue(s, c.id)).sort((a, b) => b - a);
  myHand.forEach((v, i) => { score += v * Math.pow(0.86, i) * resourceW; });
  const opHandCount = op.hand.length;
  // 相手の手札は枚数だけ見るが、1枚の重さはデッキタイプで違う
  // （ランプ・コントロールの手札は大型・除去で重い。テスト版の
  // 平均手札価値に合わせる。ランプ相手を軽く見て押し切りに
  // 失敗する弱点の調整）
  const opStyle = styleOf(op.deckType);
  const opHandAvg = opStyle === "aggro" ? 10.8
    : opStyle === "ramp" ? 12.9
      : opStyle === "control" ? 13.4 : 11.8;
  score -= (opHandCount <= 6
    ? opHandCount * opHandAvg
    : 6 * opHandAvg + (opHandCount - 6) * opHandAvg * 0.64) * resourceW;
  // マナ（使える見込み込み。余りすぎは割り引く）
  const manaValue = (energy: number) => energy * 4.1 - Math.max(0, energy - 7) * 1.6;
  score += manaValue(me.energy) - manaValue(op.energy) * 0.92;
  if (!me.converted && me.hand.length >= 2) score += 2;
  // 山札（切れると負けなので残り僅かは大きく減点）
  const deckValue = (n: number) =>
    n * 0.3 - (n < 8 ? (8 - n) * (8 - n) * 1.1 : 0);
  score += deckValue(me.deck.length) - deckValue(op.deck.length);
  // 決戦状態：マナ収入+4は大型を抱える側に有利
  if (isAccelerated(s)) {
    const bigInHand = me.hand.filter((c) => (defOf(s, c.id)?.cost ?? 0) >= 6).length;
    score += bigInHand * 4.5 - 5;
    if (isFinalShowdown(s)) score += (me.hq - op.hq) * 2.5; // 城ダメージ+1の競り合い
  }
  // 次ターンの砦・城への脅威（リーサル圏内は大きく）
  score += structThreat(s, cpu) * 0.85 * structW;
  score -= structThreat(s, 1 - cpu) * 0.9;
  // 迎撃の見込み（アタック宣言済み／迎撃保証）
  const cur = s.players[s.current] as PlayerState;
  if ((cur.baseDeclared > 0 || cur.counterGuaranteed) && cur.front.length > 0) {
    const dmg = cur.baseDeclared >= 3 || cur.counterBoosted ? 3 : 1;
    score += (s.current === cpu ? -1 : 1) * dmg * 6;
  }
  return score;
}

// ---------- 合法手の列挙 ----------
function distinctById<T extends { id: string }>(cards: T[]): T[] {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

function legalActions(s: GameState, p: number): GameAction[] {
  const pl = s.players[p] as PlayerState;
  const op = s.players[1 - p] as PlayerState;
  const actions: GameAction[] = [];
  if (s.pending) {
    const pend = s.pending;
    switch (pend.kind) {
      case "guard": {
        actions.push({ type: "guard", uid: null });
        const seen = new Set<string>();
        for (const g of eligibleGuards(s, p, pend.target.kind === "unit" ? pend.target.uid : null)) {
          const key = `${g.id}.${g.atk}.${g.hp}`;
          if (seen.has(key)) continue;
          seen.add(key);
          actions.push({ type: "guard", uid: g.uid });
        }
        return actions;
      }
      case "counterGuard": {
        actions.push({ type: "guard", uid: null });
        const seen = new Set<string>();
        for (const g of eligibleGuards(s, p, pend.targetUid)) {
          const key = `${g.id}.${g.atk}.${g.hp}`;
          if (seen.has(key)) continue;
          seen.add(key);
          actions.push({ type: "guard", uid: g.uid });
        }
        return actions;
      }
      case "bonus": {
        const choices = pend.which === 1 ? ["e1", "d1"] : ["e2", "d2", "e1d1"];
        return choices.map((choice) => ({ type: "bonus", choice }) as GameAction);
      }
      case "selfDamage": {
        // 旧保存データ互換。受け先は選べず一番手前の砦（なければ城）のみ
        return [{ type: "selfDamage", idx: frontBaseIndex(pl) ?? 2 }];
      }
      case "counterTarget": {
        const seen = new Set<string>();
        for (const u of op.front) {
          const key = `${u.id}.${u.atk}.${u.hp}.${u.attacksUsed}`;
          if (seen.has(key)) continue;
          seen.add(key);
          actions.push({ type: "counterTarget", uid: u.uid });
        }
        return actions;
      }
    }
  }
  const forced = forcedSecondAttackOf(s);
  const attackers = pl.front.filter((u) =>
    u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p)
    && (!forced || u.uid === forced.unit.uid));
  const structTarget = bothBasesDown(op)
    ? { kind: "hq" as const }
    : { kind: "base" as const, idx: op.bases[0] > 0 ? 0 : 1 };
  const attackActions: GameAction[] = [];
  for (const a of attackers) {
    if (!a.token) attackActions.push({ type: "attack", uid: a.uid, target: structTarget });
    for (const t of op.front) {
      attackActions.push({ type: "attack", uid: a.uid, target: { kind: "unit", uid: t.uid } });
    }
  }
  if (forced) return attackActions;

  if (!pl.attackStarted) {
    // 召喚（同名は1枚分だけ）
    for (const card of distinctById(pl.hand)) {
      const def = defOf(s, card.id);
      if (def?.type === "unit" && !canPlayReason(s, p, card)) {
        actions.push({ type: "summon", uid: card.uid });
      }
    }
    // 錬成（同名は1枚分だけ。手札1枚の錬成は使い道がないので除く）
    const canConvert = !pl.converted && pl.hand.length >= 2
      && !(s.firstPlayer === p && pl.turnCount === 1);
    if (canConvert) {
      for (const card of distinctById(pl.hand)) {
        actions.push({ type: "convert", uid: card.uid });
      }
    }
  }
  // 呪文（対象の組み合わせまで列挙）
  for (const card of distinctById(pl.hand)) {
    const def = defOf(s, card.id);
    if (def?.type !== "spell" || canPlayReason(s, p, card)) continue;
    const eff = spellEffectId(s, card.id);
    const t = spellTargetUids(s, p, card.id);
    if (!t.needsTarget) {
      actions.push({ type: "cast", uid: card.uid, targets: [] });
    } else if (t.multi === 1) {
      for (const uid of t.uids) {
        // 雷撃で味方を撃つ手は探索から除く（得になる場面がほぼない）
        if (eff === "raigeki" && findUnit(s, uid)?.owner === p) continue;
        actions.push({ type: "cast", uid: card.uid, targets: [uid] });
      }
    } else {
      // うどん：単体と、傷ついた2体への振り分け／双風の嵐・静寂の鐘：単体と価値の高い2体の組み合わせ
      const units = t.uids.map((uid) => findUnit(s, uid)?.unit).filter((u): u is Unit => !!u);
      for (const u of units) actions.push({ type: "cast", uid: card.uid, targets: [u.uid] });
      const damaged = eff === "sou-soukan-no-arashi" || eff === "seijaku-no-kane"
        ? units.slice().sort((a, b) => unitValue(b) - unitValue(a)).slice(0, 5)
        : units.filter((u) => u.hp < u.maxHp);
      for (let i = 0; i < damaged.length; i++) {
        for (let j = i + 1; j < damaged.length; j++) {
          const a = damaged[i] as Unit; const b = damaged[j] as Unit;
          actions.push({ type: "cast", uid: card.uid, targets: [a.uid, b.uid] });
        }
      }
    }
  }
  actions.push(...attackActions);
  actions.push({ type: "endTurn" });
  return actions;
}

// ---------- ビームサーチ ----------
interface PathStep { player: number; action: GameAction; sig: string }
interface SearchNode {
  state: GameState; path: PathStep[]; score: number;
  /** 温存構えのアタック等、盤面評価に積み上げる調整値 */
  adj: number;
}

/**
 * 温存構え中のアタックへのペナルティ（禁止ではなく、探索の選択肢として
 * アタックしない案と比べられるようにする）。有利な交換・危険な
 * ユニットの処理・無防備な砦破壊はペナルティを軽くして、得なら
 * 例外として攻められる。トークンはガードできないのでほぼ通常どおり。
 * 探索エンジンがこの構えを無視してランプ／コントロールで
 * アタックし続ける弱点を直すための調整（テスト版と同じ考え方）。
 */
function holdAttackPenalty(
  s: GameState, cpu: number, level: CpuLevel, action: GameAction,
): number {
  if (action.type !== "attack") return 0;
  if (!cpuHoldsAttacksUntilDecisive(s, cpu, level)) return 0;
  const attacker = findUnit(s, action.uid)?.unit;
  if (!attacker) return 0;
  if (attacker.token) return 2.2;
  const op = s.players[1 - cpu] as PlayerState;
  if (action.target.kind === "unit") {
    const target = findUnit(s, action.target.uid)?.unit;
    if (target && attacker.atk >= target.hp && attacker.hp > target.atk) return 3.2;
    if (target && attacker.atk >= target.hp && target.atk >= 4) return 5.4;
    return 10;
  }
  if (action.target.kind === "base"
    && attacker.atk * (maxAttacks(s, attacker) - attacker.attacksUsed)
      >= (op.bases[action.target.idx] ?? 0)
    && eligibleGuards(s, 1 - cpu, null).length === 0) return 1.8;
  return 12;
}

/** ガード候補の代表だけ残す（最安・高LP・壁・有利交換・高AP・相打ち） */
function pruneGuardActions(
  s: GameState, p: number, actions: GameAction[], limit: number,
): GameAction[] {
  const guardActions = actions.filter(
    (a): a is Extract<GameAction, { type: "guard" }> =>
      a.type === "guard" && a.uid !== null,
  );
  if (guardActions.length <= limit) return actions;
  const pend = s.pending;
  const attacker = pend?.kind === "guard"
    ? findUnit(s, pend.attackerUid)?.unit : undefined;
  const units = guardActions
    .map((a) => ({ action: a, unit: findUnit(s, a.uid as number)?.unit }))
    .filter((x): x is { action: typeof guardActions[number]; unit: Unit } => !!x.unit);
  const picked = new Map<number, GameAction>();
  const add = (x?: { action: GameAction; unit: Unit }) => {
    if (x) picked.set(x.unit.uid, x.action);
  };
  const byValue = units.slice().sort((a, b) => unitValue(a.unit) - unitValue(b.unit));
  add(byValue[0]);
  add(units.slice().sort((a, b) => b.unit.hp - a.unit.hp)[0]);
  add(units.filter((x) => x.unit.atk === 0).sort((a, b) => b.unit.hp - a.unit.hp)[0]);
  if (attacker) {
    add(units.filter((x) => x.unit.atk >= attacker.hp && x.unit.hp > attacker.atk)
      .sort((a, b) => unitValue(a.unit) - unitValue(b.unit))[0]);
  }
  add(units.slice().sort((a, b) => b.unit.atk - a.unit.atk)[0]);
  if (attacker) {
    add(units.filter((x) => x.unit.atk >= attacker.hp)
      .sort((a, b) => unitValue(a.unit) - unitValue(b.unit))[0]);
  }
  for (const x of byValue) {
    if (picked.size >= limit) break;
    add(x);
  }
  void p;
  return actions.filter((a) =>
    a.type !== "guard" || a.uid === null || picked.has(a.uid));
}

/**
 * 合法手が多い局面ではカテゴリ別に候補を絞って探索時間を抑える
 * （最強は呪文12・召喚12・アタック26・錬成6まで残す）。
 * ターン終了は必ず残す（アタックしない案を比べられるように）。
 */
function pruneLegalActions(
  s: GameState, p: number, actions: GameAction[], _opts: SearchOpts,
  guardLimit: number,
): GameAction[] {
  if (s.pending) {
    if (s.pending.kind === "guard" || s.pending.kind === "counterGuard") {
      return pruneGuardActions(s, p, actions, guardLimit);
    }
    return actions;
  }
  if (actions.length <= 48) return actions;
  const pl = s.players[p] as PlayerState;
  const op = s.players[1 - p] as PlayerState;
  const prio = (a: GameAction): number => {
    switch (a.type) {
      case "cast": {
        const card = pl.hand.find((c) => c.uid === a.uid);
        const eff = card ? spellEffectId(s, card.id) : "";
        return 10 + (card ? effectiveCost(s, p, card.id) : 0)
          + (eff === "shuen" || eff === "dragon-breath" || eff === "kaen-hosha" || eff === "sou-soukan-no-arashi" ? 4 : 0);
      }
      case "summon": {
        const card = pl.hand.find((c) => c.uid === a.uid);
        const def = card ? defOf(s, card.id) : undefined;
        return 8 + (def?.atk ?? 0) + (def?.hp ?? 0);
      }
      case "convert": return 2;
      case "attack": {
        const attacker = findUnit(s, a.uid)?.unit;
        const atk = attacker?.atk ?? 0;
        if (a.target.kind === "hq") {
          return 14 + atk + (attacker && castleAttackDamage(s, attacker) >= op.hq ? 20 : 0);
        }
        if (a.target.kind === "base") {
          return 12 + atk + (atk >= (op.bases[a.target.idx] ?? 0) ? 10 : 0);
        }
        const target = findUnit(s, a.target.uid)?.unit;
        return 9 + atk + (target && atk >= target.hp ? unitValue(target) : 0);
      }
      default: return 0;
    }
  };
  const caps: [GameAction["type"], number][] =
    [["cast", 12], ["summon", 12], ["attack", 26], ["convert", 6]];
  const out: GameAction[] = [];
  for (const [type, cap] of caps) {
    out.push(...actions.filter((a) => a.type === type)
      .sort((a, b) => prio(b) - prio(a)).slice(0, cap));
  }
  out.push(...actions.filter((a) => a.type === "endTurn"));
  return out;
}

function applyOnClone(s: GameState, p: number, action: GameAction): GameState | null {
  const next = cloneState(s);
  // 探索内のドロー等の乱数は決定化済み山札の順序で決まる。
  // マリガンのシャッフルだけ乱数が要るが、探索はマリガン後から始まる。
  const err = applyAction(next, p, action, searchRnd);
  return err ? null : next;
}

function segmentEnded(s: GameState, segActor: number): boolean {
  return s.phase === "over" || (s.current !== segActor && !s.pending);
}

/**
 * 1ターン分（segActor のターンが終わるまで）をビームサーチし、
 * ターン終了時点の候補盤面を segActor にとって良い順に返す。
 * 相手の判断（ガード等）は相手にとって最善の分岐だけを残す。
 */
function* beamSegment(
  root: SearchNode, segActor: number, cpu: number,
  opts: SearchOpts, candidateCount: number, deadline: number, segIdx: number,
): Generator<void, SearchNode[]> {
  const preferHigh = segActor === cpu;
  const beamWidth = opts.beamWidths[segIdx] ?? 16;
  const pool: SearchNode[] = [];
  let beam: SearchNode[] = [root];
  for (let depth = 0; depth < opts.maxDepthPerSegment && beam.length; depth++) {
    const children: SearchNode[] = [];
    let timedOut = false;
    for (const node of beam) {
      // 画面側では一定時間ごとにここで制御を返し、固まらないようにする
      yield;
      if (segmentEnded(node.state, segActor)) { pool.push(node); continue; }
      // 締切を過ぎたら、それまでに集まった候補で決める
      // （最初の1手だけは必ず展開して、手が返らない事態を避ける）
      if (Date.now() > deadline && (pool.length || children.length)) {
        timedOut = true;
        pool.push(node);
        continue;
      }
      const actor = decisionPlayer(node.state);
      if (actor === null) { pool.push(node); continue; }
      const sig = actor === cpu ? publicSig(node.state, cpu) : "";
      // 実際のガード判断（ルート）は全候補を評価し、
      // 探索内部のガードは代表10体までに絞る
      const guardLimit = node === root && actor === cpu ? 99 : 10;
      const legal = pruneLegalActions(
        node.state, actor, legalActions(node.state, actor), opts, guardLimit,
      );
      const expanded: SearchNode[] = [];
      for (const action of legal) {
        const next = applyOnClone(node.state, actor, action);
        if (!next) continue;
        searchStats.nodes++;
        const adj = node.adj
          - (actor === cpu ? holdAttackPenalty(node.state, cpu, opts.level, action) : 0);
        expanded.push({
          state: next,
          path: [...node.path, { player: actor, action, sig }],
          score: evaluateState(next, cpu) + adj,
          adj,
        });
      }
      if (!expanded.length) { pool.push(node); continue; }
      if (actor !== segActor) {
        // 相手の判断：相手にとって最善（cpu にとって最悪）の分岐だけ残す。
        // 逆に相手ターン中の cpu の判断は cpu にとって最善だけ残す。
        expanded.sort((a, b) => (actor === cpu ? b.score - a.score : a.score - b.score));
        const best = expanded[0] as SearchNode;
        if (segmentEnded(best.state, segActor)) pool.push(best);
        else children.push(best);
      } else {
        for (const child of expanded) {
          if (segmentEnded(child.state, segActor)) pool.push(child);
          else children.push(child);
        }
      }
    }
    if (timedOut || !children.length) { beam = []; break; }
    // 重複盤面を除き、segActor にとって良い順にビーム幅まで残す。
    // わずかな乱数で同点付近の多様性を保つ（攻略されにくさ）。
    const bySig = new Map<string, SearchNode>();
    for (const child of children) {
      const key = stateSig(child.state);
      const prev = bySig.get(key);
      if (!prev || child.path.length < prev.path.length) bySig.set(key, child);
    }
    const uniq = [...bySig.values()];
    uniq.sort((a, b) => {
      // 同点付近の多様性は最小限にし、最善手を外しにくくする
      const jitter = (searchRnd() - 0.5) * 0.25;
      return preferHigh ? b.score - a.score + jitter : a.score - b.score + jitter;
    });
    beam = uniq.slice(0, beamWidth);
    if (Date.now() > deadline) break;
  }
  for (const node of beam) pool.push(node);
  // 候補：重複を除いて segActor にとって良い順。
  // 順位だけで切らず、アタックしない案・召喚中心の案・砦／城へ
  // 最も通した案も残す（順位は相手の応答を読む前の概算なので、
  // 概算で低い案が終端評価では最善になることがある。テスト版と同じ）
  const bySig = new Map<string, SearchNode>();
  for (const node of pool) {
    const key = stateSig(node.state);
    const prev = bySig.get(key);
    if (!prev || node.path.length < prev.path.length) bySig.set(key, node);
  }
  const all = [...bySig.values()];
  all.sort((a, b) => (preferHigh ? b.score - a.score : a.score - b.score));
  if (segActor !== cpu || all.length <= candidateCount) {
    return all.slice(0, candidateCount);
  }
  const countInPath = (node: SearchNode, type: GameAction["type"]) =>
    node.path.filter((step) => step.player === cpu && step.action.type === type).length;
  const structLeft = (node: SearchNode) => {
    const op = node.state.players[1 - cpu] as PlayerState;
    return Math.max(op.bases[0], 0) + Math.max(op.bases[1], 0) + Math.max(op.hq, 0);
  };
  const picked: SearchNode[] = [];
  const seen = new Set<SearchNode>();
  const pick = (node?: SearchNode) => {
    if (node && !seen.has(node) && picked.length < candidateCount) {
      seen.add(node);
      picked.push(node);
    }
  };
  all.slice(0, Math.max(4, Math.floor(candidateCount * 0.5))).forEach(pick);
  all.filter((n) => countInPath(n, "attack") === 0)
    .slice(0, 4).forEach(pick);
  all.slice().sort((a, b) =>
    countInPath(b, "summon") - countInPath(a, "summon") || b.score - a.score)
    .slice(0, 4).forEach(pick);
  all.slice().sort((a, b) =>
    structLeft(a) - structLeft(b) || b.score - a.score)
    .slice(0, 4).forEach(pick);
  for (const node of all) {
    if (picked.length >= candidateCount) break;
    pick(node);
  }
  return picked;
}

/**
 * セグメント（自分のターン→相手のターン→自分の次ターン→…）を
 * minimax で解く。各セグメントの候補ごとに次のセグメントを解き、
 * セグメントの手番側が最善の候補を選ぶ。
 * 時間は候補へ均等に配り、最初の候補の深掘りで全候補の評価が
 * 潰れないようにする（余った時間は残りの候補へ回る）。
 */
function* solveSegments(
  node: SearchNode, segments: number[], segIdx: number, cpu: number,
  opts: SearchOpts, deadline: number,
): Generator<void, { value: number; path: PathStep[] }> {
  if (segIdx >= segments.length || node.state.phase === "over") {
    return { value: node.score, path: node.path };
  }
  const segActor = segments[segIdx] as number;
  const candidateCount = opts.candidateCounts[segIdx] ?? 3;
  const isLast = segIdx === segments.length - 1;
  // 終端評価（相手・次の自分のターンの読み）の時間を残す
  const segDeadline = isLast
    ? deadline
    : Math.min(deadline, Date.now() + Math.max(50, (deadline - Date.now()) * 0.5));
  const candidates = yield* beamSegment(
    node, segActor, cpu, opts, candidateCount, segDeadline, segIdx,
  );
  if (!candidates.length) {
    return { value: node.score, path: node.path };
  }
  let best: { value: number; path: PathStep[] } | null = null;
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i] as SearchNode;
    const remaining = deadline - Date.now();
    if (!isLast && remaining <= 0 && best) break;
    const subDeadline = Date.now()
      + Math.max(30, remaining / (candidates.length - i));
    const sub = isLast
      ? { value: cand.score, path: cand.path }
      : yield* solveSegments(cand, segments, segIdx + 1, cpu, opts, subDeadline);
    if (!best || (segActor === cpu ? sub.value > best.value : sub.value < best.value)) {
      best = sub;
    }
    // 勝ち確定の候補が見つかったらそれ以上探さない
    if (segActor === cpu && best.value >= 100000) break;
    if (segActor !== cpu && best.value <= -100000) break;
  }
  return best as { value: number; path: PathStep[] };
}

// ---------- リーサル探索（そのターンに勝てる手順） ----------
function* findLethal(
  root: GameState, cpu: number, level: CpuLevel, deadline: number,
): Generator<void, PathStep[] | null> {
  const op = root.players[1 - cpu] as PlayerState;
  if (root.phase === "over" || op.hq <= 0) return null;
  if (root.current !== cpu && !root.pending) return null;
  // 砦が残っていても、砦2つ＋城をこのターンに落とし切れるならリーサル。
  // 通せる見込みダメージの上限が残り耐久に届かない局面では探さない
  const structRemaining =
    Math.max(op.bases[0], 0) + Math.max(op.bases[1], 0) + Math.max(op.hq, 0);
  const me = root.players[cpu] as PlayerState;
  const castleBonus = isFinalShowdown(root) ? 1 : 0;
  let potential = 0;
  for (const u of me.front) {
    if (u.token || u.atk <= 0 || cantAttackActive(root, u, cpu)) continue;
    potential += (u.atk + castleBonus)
      * Math.max(0, maxAttacks(root, u) - u.attacksUsed);
  }
  if (!me.attackStarted) {
    const energy = me.energy
      + (!me.converted && me.hand.length >= 2
        && !(root.firstPlayer === cpu && me.turnCount === 1) ? 1 : 0);
    for (const card of me.hand) {
      const def = defOf(root, card.id);
      if (def?.type === "unit" && def.haste
        && effectiveCost(root, cpu, card.id) <= energy) {
        potential += (def.atk ?? 0) + castleBonus;
      }
    }
  }
  if (potential < structRemaining) return null;

  const failed = new Set<string>();
  let nodes = 0;
  void level;
  const maxNodes = 20000;
  const maxDepth = 20;

  function* dfs(state: GameState, path: PathStep[], depth: number): Generator<void, PathStep[] | null> {
    if (state.phase === "over") return state.winner === cpu ? path : null;
    if (depth > maxDepth || nodes > maxNodes) return null;
    if ((nodes & 63) === 0 && Date.now() > deadline) return null;
    if ((nodes & 255) === 0) yield;
    const actor = decisionPlayer(state);
    if (actor === null) return null;
    // 自分のターンが終わったらリーサルではない
    if (state.current !== cpu && !state.pending) return null;
    const key = `${stateSig(state)}#${maxDepth - depth}`;
    if (failed.has(key)) return null;
    nodes++;
    let actions = legalActions(state, actor);
    if (actor === cpu && !state.pending) {
      // 勝ちに寄与しない手は除く：ターン終了・後衛召喚（速攻以外）・
      // ガードできないユニットへのアタック・除去以外の呪文
      actions = actions.filter((a) => {
        if (a.type === "endTurn") return false;
        if (a.type === "summon") {
          const card = (state.players[cpu] as PlayerState).hand
            .find((c) => c.uid === a.uid);
          const def = card ? defOf(state, card.id) : undefined;
          return !!def?.haste;
        }
        if (a.type === "attack" && a.target.kind === "unit") {
          const target = findUnit(state, a.target.uid)?.unit;
          return !!target && !target.token
            && target.attacksUsed === 0 && !target.guarded;
        }
        if (a.type === "cast") {
          const card = (state.players[cpu] as PlayerState).hand
            .find((c) => c.uid === a.uid);
          const eff = card ? spellEffectId(state, card.id) : "";
          return ["hono-no-ya", "funsai-no-ichigeki", "raigeki", "kaen-hosha", "dragon-breath",
            "shuen", "soukan-no-kaze", "sou-soukan-no-arashi", "seijaku-no-kane",
            "chiisaki-monotachi-no-funki", "koyosei-no-mure"].includes(eff);
        }
        return true;
      });
      // 城・砦へのアタック→除去→ガード処理→召喚→錬成の順に試す
      actions.sort((a, b) => {
        const rank = (x: GameAction) =>
          x.type === "attack" && x.target.kind === "hq" ? 0
            : x.type === "attack" && x.target.kind === "base" ? 1
              : x.type === "cast" ? 2
                : x.type === "attack" ? 3
                  : x.type === "summon" ? 4 : 5;
        return rank(a) - rank(b);
      });
    }
    const sig = actor === cpu ? publicSig(state, cpu) : "";
    if (actor !== cpu) {
      // 相手の判断：全分岐で勝てる場合だけリーサル成立
      let firstPath: PathStep[] | null = null;
      for (const action of actions) {
        const next = applyOnClone(state, actor, action);
        if (!next) continue;
        const sub = yield* dfs(next, [...path, { player: actor, action, sig }], depth + 1);
        if (!sub) { failed.add(key); return null; }
        firstPath = firstPath ?? sub;
      }
      return firstPath;
    }
    for (const action of actions) {
      const next = applyOnClone(state, actor, action);
      if (!next) continue;
      const sub = yield* dfs(next, [...path, { player: actor, action, sig }], depth + 1);
      if (sub) return sub;
      if (nodes > maxNodes || Date.now() > deadline) return null;
    }
    failed.add(key);
    return null;
  }
  return yield* dfs(root, [], 0);
}

// ---------- 計画キャッシュ ----------
const planCache = new Map<string, Map<string, GameAction>>();

function cachePlan(cpu: number, level: CpuLevel, path: PathStep[]): void {
  const entries = new Map<string, GameAction>();
  for (const step of path) {
    if (step.player === cpu && step.sig) entries.set(step.sig, step.action);
  }
  planCache.set(`${cpu}:${level}`, entries);
}

function actionKey(a: GameAction): string { return JSON.stringify(a); }

function isLegalNow(s: GameState, cpu: number, action: GameAction): boolean {
  const clone = cloneState(s);
  setLogQuiet(true);
  try {
    return applyAction(clone, cpu, action, searchRnd) === null;
  } finally {
    setLogQuiet(false);
  }
}

/**
 * 探索エンジンで次の1手を決める。
 * ジェネレータにして、リーサル探索と決定化の合間に呼び出し側へ
 * 制御を返せるようにする（画面側では合間に描画・音・演出を進め、
 * 最強CPUの思考中も画面が固まらないようにするため）。
 * 同期版はそのまま最後まで回すので、測定・自動対戦の挙動は変わらない。
 */
function* cpuSearchActionGen(
  s: GameState, cpu: number, level: CpuLevel,
): Generator<void, GameAction | null> {
  const started = Date.now();
  const budgetMs = searchBudgetMs(s, cpu, level);
  const opts = searchOpts(s, cpu, level, budgetMs);
  const deadline = started + budgetMs;
  searchStats.lastBudgetMs = budgetMs;
  if (budgetMs > searchStats.maxBudgetMs) searchStats.maxBudgetMs = budgetMs;
  setLogQuiet(true);
  try {
    // リーサル最優先。予算の半分まで探す。
    // 相手の非公開情報に触れないよう決定化した盤面で探す
    if (s.current === cpu || s.pending) {
      const lethalMs = Math.floor(budgetMs * 0.5);
      const lethal = yield* findLethal(
        determinize(s, cpu), cpu, level, Math.min(deadline, started + lethalMs),
      );
      if (lethal && lethal.length) {
        searchStats.lethalFound++;
        cachePlan(cpu, level, lethal);
        const first = lethal.find((step) => step.player === cpu);
        if (first && isLegalNow(s, cpu, first.action)) return first.action;
      }
      yield;
    }
    // 読みの深さ：自分のターン→相手のターン→自分の次ターン→
    // 相手の次のターン開始まで読む。
    // ガード等の判断中は、相手ターンの残り→自分のターン→相手ターン開始まで。
    const segments = s.current === cpu
      ? [cpu, 1 - cpu, cpu, 1 - cpu]
      : [1 - cpu, cpu, 1 - cpu];
    // 決定化を複数回行い、初手の評価を平均して未知情報への過適合を避ける
    const rootScores = new Map<string, { total: number; count: number; path: PathStep[] }>();
    for (let d = 0; d < opts.determinizations; d++) {
      const det = determinize(s, cpu);
      const root: SearchNode = {
        state: det, path: [], score: evaluateState(det, cpu), adj: 0,
      };
      const perDetDeadline = started
        + Math.floor((budgetMs * (d + 1)) / opts.determinizations);
      const solved = yield* solveSegments(root, segments, 0, cpu, opts, perDetDeadline);
      const first = solved.path.find((step) => step.player === cpu);
      if (!first) continue;
      const key = actionKey(first.action);
      const entry = rootScores.get(key) ?? { total: 0, count: 0, path: solved.path };
      entry.total += solved.value;
      entry.count++;
      rootScores.set(key, entry);
      if (Date.now() > deadline) break;
      yield;
    }
    let best: { avg: number; path: PathStep[] } | null = null;
    for (const entry of rootScores.values()) {
      const avg = entry.total / entry.count;
      if (!best || avg > best.avg) best = { avg, path: entry.path };
    }
    if (best) {
      cachePlan(cpu, level, best.path);
      const first = best.path.find((step) => step.player === cpu);
      if (first && isLegalNow(s, cpu, first.action)) return first.action;
    }
    return null;
  } finally {
    setLogQuiet(false);
    const ms = Date.now() - started;
    searchStats.plans++;
    searchStats.totalMs += ms;
    if (ms > searchStats.maxMs) searchStats.maxMs = ms;
  }
}

function cpuSearchAction(s: GameState, cpu: number, level: CpuLevel): GameAction | null {
  const gen = cpuSearchActionGen(s, cpu, level);
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

/** マリガン：残す手札の曲線（序盤に動けるか）で全組み合わせを評価する */
function cpuSearchMulligan(s: GameState, p: number, level: CpuLevel): number[] {
  const pl = s.players[p];
  if (!pl) return [];
  const style = styleOf(pl.deckType);
  const cardKeepValue = (id: string): number => {
    const def = defOf(s, id);
    if (!def) return 4;
    const byCost = [10, 10, 9.5, 8.5, 6.5, 5, 3.6, 2.6, 1.8];
    let v = byCost[Math.min(def.cost, 8)] ?? 1.8;
    if (def.type === "spell") {
      const eff = spellEffectId(s, id);
      v -= eff === "koyosei-no-mure" || eff === "goyoku-na-shukuen"
        || eff === "chiisaki-monotachi-no-funki" ? 0.5 : 2;
      if (def.cost >= 6) v -= 2;
    }
    if (def.doubleAttackDecisiveOnly) v = style === "aggro" ? 1 : 3.4;
    if ((style === "ramp" || style === "control") && def.type === "unit" && def.cost >= 6) v += 1.6;
    if (style === "aggro" && def.cost >= 5) v -= 1.5;
    return v;
  };
  const handScore = (ids: string[]): number => {
    const values = ids.map(cardKeepValue).sort((a, b) => b - a);
    let score = 0;
    values.forEach((v, i) => { score += v * Math.pow(0.9, i); });
    const costs = ids.map((id) => defOf(s, id)?.cost ?? 9);
    if (costs.some((c) => c <= 2)) score += 3;
    if (costs.some((c) => c === 3 || c === 4)) score += 1.6;
    return score;
  };
  void level;
  const expectedDraw = 6.4;
  let bestUids: number[] = [];
  let bestScore = -Infinity;
  const hand = pl.hand;
  for (let mask = 0; mask < (1 << hand.length); mask++) {
    const kept: string[] = [];
    const returned: number[] = [];
    hand.forEach((card, i) => {
      if (mask & (1 << i)) returned.push(card.uid);
      else kept.push(card.id);
    });
    const score = handScore(kept) + returned.length * expectedDraw - returned.length * 0.35;
    if (score > bestScore) { bestScore = score; bestUids = returned; }
  }
  return bestUids;
}

/**
 * CPUの次の1手を返す。CPUの判断でない場合は null。
 * 弱い・普通・強いは以前のヒューリスティック（強いは盤面評価＋
 * 先読みまで）、最強だけが探索エンジンで限界まで考える。
 */
export function cpuNextAction(s: GameState, cpu: number, level: CpuLevel): GameAction | null {
  if (s.phase === "over") return null;
  const pl = s.players[cpu];
  if (!pl) return null;
  if (level !== "master") return cpuNextActionLegacy(s, cpu, level);
  if (s.phase === "mulligan") {
    return pl.mulliganDone ? null : { type: "mulligan", uids: cpuSearchMulligan(s, cpu, level) };
  }
  if (decisionPlayer(s) !== cpu) return null;
  // 計画キャッシュ：公開情報が想定どおりなら再探索せず次の手を使う
  const cached = planCache.get(`${cpu}:${level}`)?.get(publicSig(s, cpu));
  if (cached && isLegalNow(s, cpu, cached)) {
    searchStats.cacheHits++;
    return cached;
  }
  const action = cpuSearchAction(s, cpu, level);
  if (action) return action;
  return cpuNextActionLegacy(s, cpu, level);
}

/**
 * 画面用：最強CPUの探索を合間に区切って進める。
 * 探索の予算・候補・評価は同期版と同じで、合間に描画と音の
 * スケジューラが動ける分だけ、思考中の固まりを避ける。
 */
export async function cpuNextActionAsync(
  s: GameState, cpu: number, level: CpuLevel,
): Promise<GameAction | null> {
  if (level !== "master" || s.phase === "over" || s.phase === "mulligan"
    || decisionPlayer(s) !== cpu) {
    return cpuNextAction(s, cpu, level);
  }
  const cached = planCache.get(`${cpu}:${level}`)?.get(publicSig(s, cpu));
  if (cached && isLegalNow(s, cpu, cached)) {
    searchStats.cacheHits++;
    return cached;
  }
  const gen = cpuSearchActionGen(s, cpu, level);
  let step = gen.next();
  let lastYieldAt = Date.now();
  while (!step.done) {
    // 探索側は細かく制御を返すが、実際に画面へ返すのは約40msごと。
    // 毎回タイマーを挟むと探索予算を待ち時間で食って弱くなるため。
    if (Date.now() - lastYieldAt >= 40) {
      // 合間はログ抑制を解いて、画面側の操作ログが消えないようにする
      setLogQuiet(false);
      await new Promise<void>((resolve) => { setTimeout(resolve, 0); });
      setLogQuiet(true);
      lastYieldAt = Date.now();
    }
    step = gen.next();
  }
  if (step.value) return step.value;
  return cpuNextActionLegacy(s, cpu, level);
}
