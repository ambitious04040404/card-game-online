// Candidate A: ai/cpu/ai.mjs (同時期ソース代理基準 ai-cpu-v1398-bcaf) のコピーに
// ゲート付き改善を加えた候補。基準スナップショット ai.mjs / ai.ts は上書きしない。
// 改善は level=master かつ deckType=aggro のときだけ、かつ
// setCandidateAEnabled(true) のときだけ有効 (明示的ゲート)。
// 内容: (1) 確定リーサル探索の見落とし削減 (ガード除去/ドロー呪文・
// ガード可能ユニットへの攻撃を探索対象に含め、潜在打点の閾値を緩める)
// (2) 攻撃順の微調整 (小さい攻撃者でガードを釣る/ガード可能ユニットを
// 先に除去する手順をビーム内で少し優遇)。
// あわせて読み取り専用の root 候補評価API (getLastRootCandidates /
// cpuLegalActions) を追加する。記録のみで選択は変えない。
import {
  applyAction,
  defOf,
  spellEffectId,
  bothBasesDown,
  canPlayReason,
  cantAttackActive,
  cantGuardActive,
  castleAttackDamage,
  decisionPlayer,
  effectiveCost,
  eligibleGuards,
  findUnit,
  forcedSecondAttackOf,
  frontBaseIndex,
  isAccelerated,
  isFinalShowdown,
  isFunkiTarget,
  maxAttacks,
  setLogQuiet,
  spellTargetUids,
  CARDS,
  DECK_RECIPES
} from "../../game.js";
let candidateAEnabled = false;
export function setCandidateAEnabled(v) { candidateAEnabled = !!v; }
export function isCandidateAEnabled() { return candidateAEnabled; }
export function isCandidateAGateActive(s, cpu, level) {
  return candidateAEnabled && level === "master" && s?.players?.[cpu]?.deckType === "aggro";
}
let lastRootCandidates = { candidates: [], lethal: false, cached: false, chosen: null };
export function getLastRootCandidates() {
  return {
    lethal: lastRootCandidates.lethal,
    cached: lastRootCandidates.cached,
    chosen: lastRootCandidates.chosen ? JSON.parse(JSON.stringify(lastRootCandidates.chosen)) : null,
    candidates: lastRootCandidates.candidates.map((c) => ({
      action: JSON.parse(JSON.stringify(c.action)),
      avgScore: c.avgScore, count: c.count,
    })),
  };
}
export function cpuLegalActions(s, p) {
  return legalActions(s, p).map((a) => JSON.parse(JSON.stringify(a)));
}
export function isStrongPlus(level) {
  return level === "strong" || level === "master";
}
function styleOf(deckType) {
  if (deckType === "strongest")
    return "aggro";
  if (deckType === "second-strongest" || deckType === "aoeTempo" || deckType === "fairyAggro")
    return "midrange";
  if (deckType === "haryu")
    return "ramp";
  if (deckType === "custom" || deckType === "cpuchallenge")
    return "midrange";
  if (deckType === "starterAttack" || deckType === "starterDefense")
    return "midrange";
  if (deckType === "weakRush")
    return "aggro";
  if (deckType === "weakWall" || deckType === "weakGiant")
    return "control";
  if (deckType === "weakSquire")
    return "midrange";
  return deckType;
}
function unitValue(u) {
  return u.atk * 1.4 + u.hp + (u.doubleAttack || u.id === "reimei-no-tenshou-kishi" ? u.atk * 0.9 : 0);
}
function rnd(p) {
  return Math.random() < p;
}
function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}
export function cpuMulligan(s, p, level) {
  const pl = s.players[p];
  if (!pl)
    return [];
  const style = styleOf(pl.deckType);
  if (level === "master") {
    let bigKept = 0;
    return pl.hand.filter((card) => {
      const c = defOf(s, card.id);
      if (!c)
        return false;
      const bigLimit = style === "ramp" || style === "control" ? 6 : 5;
      if (c.cost > bigLimit) {
        if (c.type === "unit" && bigKept === 0 && style !== "aggro") {
          bigKept++;
          return false;
        }
        return true;
      }
      if (c.type === "spell" && c.cost >= 6)
        return true;
      return false;
    }).map((c) => c.uid);
  }
  return pl.hand.filter((card) => {
    const c = defOf(s, card.id);
    if (!c)
      return false;
    if (level === "weak")
      return rnd(0.25);
    const keepCost = style === "aggro" ? 4 : style === "ramp" || style === "control" ? 6 : 5;
    if (c.cost > keepCost)
      return true;
    if (c.type === "spell" && c.cost >= 6)
      return true;
    return false;
  }).map((c) => c.uid);
}
function cpuGuard(s, p, level) {
  const pend = s.pending;
  if (!pend || pend.kind !== "guard")
    return { type: "guard", uid: null };
  const pl = s.players[p];
  const attacker = findUnit(s, pend.attackerUid)?.unit;
  if (!pl || !attacker)
    return { type: "guard", uid: null };
  const style = styleOf(pl.deckType);
  const guards = eligibleGuards(s, p, pend.target.kind === "unit" ? pend.target.uid : null);
  if (!guards.length)
    return { type: "guard", uid: null };
  if (level === "weak" && rnd(0.5))
    return { type: "guard", uid: null };
  let protectValue = 0;
  if (pend.target.kind === "hq") {
    const castleDmg = castleAttackDamage(s, attacker);
    protectValue = castleDmg >= pl.hq ? 100 : 2 + castleDmg * (style === "aggro" ? 0.4 : 0.9);
  } else if (pend.target.kind === "base") {
    const hp = pl.bases[pend.target.idx] ?? 0;
    protectValue = attacker.atk >= hp ? style === "aggro" ? 3 : 7 : attacker.atk * (style === "aggro" ? 0.2 : 0.6);
  } else {
    const target = findUnit(s, pend.target.uid)?.unit;
    if (target)
      protectValue = attacker.atk >= target.hp ? unitValue(target) * 0.8 : attacker.atk * 0.5;
  }
  let best = null;
  let bestScore = protectValue * (level === "master" ? 0.42 : 0.55);
  for (const g of guards) {
    const dies = attacker.atk >= g.hp;
    const kills = g.atk >= attacker.hp;
    let score = protectValue - (dies ? unitValue(g) : attacker.atk * 0.7) + (kills ? unitValue(attacker) * 0.7 : g.atk * 0.4);
    if (style === "control" || style === "ramp")
      score += 0.8;
    if (level === "master" && kills && !dies)
      score += 1.2;
    if (style === "aggro")
      score -= 1.2;
    if (level === "normal")
      score += Math.random() * 0.6 - 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = g;
    }
  }
  return { type: "guard", uid: best ? best.uid : null };
}
function cpuCounterGuard(s, p, _level) {
  const pend = s.pending;
  if (!pend || pend.kind !== "counterGuard")
    return { type: "guard", uid: null };
  const pl = s.players[p];
  const target = findUnit(s, pend.targetUid)?.unit;
  if (!pl || !target)
    return { type: "guard", uid: null };
  if (target.hp > pend.dmg)
    return { type: "guard", uid: null };
  const guards = eligibleGuards(s, p, pend.targetUid).filter((g) => g.hp > pend.dmg && unitValue(g) < unitValue(target));
  const best = guards.sort((a, b) => unitValue(a) - unitValue(b))[0];
  return { type: "guard", uid: best ? best.uid : null };
}
function cpuBonus(s, p, level = "normal") {
  const pend = s.pending;
  const pl = s.players[p];
  if (!pend || pend.kind !== "bonus" || !pl)
    return { type: "bonus", choice: "e1" };
  const wantDraw = pl.hand.length <= (level === "master" ? 4 : 3) && pl.deck.length > 4;
  if (pend.which === 1)
    return { type: "bonus", choice: wantDraw ? "d1" : "e1" };
  return { type: "bonus", choice: pl.hand.length <= 2 && pl.deck.length > 4 ? "d2" : wantDraw ? "e1d1" : "e2" };
}
function cpuSelfDamage(s, p, _level) {
  const pl = s.players[p];
  const front = pl ? frontBaseIndex(pl) : null;
  return { type: "selfDamage", idx: front ?? 2 };
}
function cpuCounterTarget(s, p) {
  const pend = s.pending;
  const op = s.players[1 - p];
  if (!pend || pend.kind !== "counterTarget" || !op || !op.front.length)
    return { type: "endTurn" };
  const killable = op.front.filter((u) => u.hp <= pend.dmg);
  const pool = killable.length ? killable : op.front;
  const best = pool.slice().sort((a, b) => unitValue(b) - unitValue(a))[0];
  return { type: "counterTarget", uid: best.uid };
}
function cpuSpell(s, p, level, style) {
  const pl = s.players[p];
  const op = s.players[1 - p];
  if (!pl || !op)
    return null;
  const spells = pl.hand.filter((c) => defOf(s, c.id)?.type === "spell" && !canPlayReason(s, p, c));
  const sorted = spells.slice().sort((a, b) => spellPriority(b.id) - spellPriority(a.id));
  for (const card of sorted) {
    const t = spellTargetUids(s, p, card.id);
    const targetOf = (uid) => findUnit(s, uid)?.unit;
    switch (card.id) {
      case "shuen": {
        const victims = op.front.concat(op.back);
        const value = victims.reduce((sum, u) => sum + unitValue(u), 0);
        if (victims.length >= 3 || value >= 14 || level === "master" && value >= 12 || !isStrongPlus(level) && value >= 10) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "dragon-breath": {
        const kills = op.front.filter((u) => u.hp <= 3).length;
        if (kills >= 2 || op.front.length >= 4 || level === "master" && kills >= 1 && op.front.length >= 3 || op.front.length >= 2 && effectiveCost(s, p, card.id) <= 3) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "kaen-hosha": {
        const kills = op.front.filter((u) => u.hp <= 1).length + op.back.filter((u) => u.hp <= 1).length;
        if (kills >= 2 || kills >= 1 && op.front.length >= 3 || op.front.length >= 4) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "raigeki": {
        const candidates = t.uids.map(targetOf).filter((u) => !!u).filter((u) => findUnit(s, u.uid)?.owner !== p && u.hp <= 3 && (u.atk >= 3 || level === "master" && u.atk >= 2 && unitValue(u) >= 5));
        const best = candidates.sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (best)
          return { type: "cast", uid: card.uid, targets: [best.uid] };
        break;
      }
      case "soukan-no-kaze": {
        const candidates = t.uids.map(targetOf).filter((u) => !!u).filter((u) => (defOf(s, u.id)?.cost ?? 0) >= (level === "master" ? 5 : 6) || u.atk >= (level === "master" ? 3 : 4) && findUnit(s, u.uid)?.row === "front");
        const best = candidates.sort((a, b) => (defOf(s, b.id)?.cost ?? 0) - (defOf(s, a.id)?.cost ?? 0))[0];
        if (best)
          return { type: "cast", uid: card.uid, targets: [best.uid] };
        break;
      }
      case "sou-soukan-no-arashi": {
        const candidates = t.uids.map(targetOf).filter((u) => !!u).sort((a, b) => unitValue(b) - unitValue(a));
        const top = candidates.slice(0, 2);
        const costSum = top.reduce((sum, u) => sum + (defOf(s, u.id)?.cost ?? 0), 0);
        const first = top[0];
        if (top.length >= 2 && (costSum >= 7 || top.every((u) => u.atk >= 3) || level === "master" && costSum >= 6)) {
          return { type: "cast", uid: card.uid, targets: top.map((u) => u.uid) };
        }
        if (first && ((defOf(s, first.id)?.cost ?? 0) >= 6 || first.atk >= 4 && findUnit(s, first.uid)?.row === "front")) {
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
        if (pl.deck.length === 0)
          break;
        const scoreOf = (u) => {
          let sc = u.atk * 1.2;
          if (op.front.some((x) => x.uid === u.uid) && !u.token && u.attacksUsed === 0 && !u.guarded && !cantGuardActive(s, u, 1 - p)) {
            sc += 2.2 + u.hp * 0.25;
          }
          if (cantAttackActive(s, u, 1 - p))
            sc -= u.atk * 0.9;
          return sc;
        };
        const pick = op.front.concat(op.back).filter((u) => !(cantAttackActive(s, u, 1 - p) && cantGuardActive(s, u, 1 - p))).sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 2);
        if (!pick.length)
          break;
        const sum = pick.reduce((acc, u) => acc + scoreOf(u), 0);
        const guardsStopped = pick.filter((u) => op.front.some((x) => x.uid === u.uid) && !u.token && u.attacksUsed === 0 && !u.guarded && !cantGuardActive(s, u, 1 - p)).length;
        const myAttackers = pl.front.filter((u) => u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p)).length;
        const use = level === "weak" ? sum >= 7 : pick.length >= 2 ? sum >= 5.5 || guardsStopped >= 1 && myAttackers >= 1 && sum >= 4.5 || pl.hand.length <= 3 && sum >= 4 : sum >= 5 || guardsStopped >= 1 && myAttackers >= 2 && sum >= 4.2;
        if (use)
          return { type: "cast", uid: card.uid, targets: pick.map((u) => u.uid) };
        break;
      }
      case "hono-no-ya": {
        const candidates = t.uids.map(targetOf).filter((u) => !!u);
        const kill = candidates.filter((u) => u.hp <= 1).sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (kill)
          return { type: "cast", uid: card.uid, targets: [kill.uid] };
        break;
      }
      case "funsai-no-ichigeki": {
        const candidates = t.uids.map(targetOf).filter((u) => !!u);
        const kills = candidates.filter((u) => u.hp <= 4 && (u.atk >= 3 || (defOf(s, u.id)?.cost ?? 0) >= 4 || level === "master" && u.atk >= 2 && unitValue(u) >= 5));
        const bestKill = kills.sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (bestKill)
          return { type: "cast", uid: card.uid, targets: [bestKill.uid] };
        const chip = candidates.filter((u) => u.atk >= 4 && u.hp === 5).sort((a, b) => unitValue(b) - unitValue(a))[0];
        if (chip && (style === "aggro" || level === "master")) {
          return { type: "cast", uid: card.uid, targets: [chip.uid] };
        }
        break;
      }
      case "koyosei-no-mure":
        return { type: "cast", uid: card.uid, targets: [] };
      case "goyoku-na-shukuen":
        if (pl.deck.length > 3)
          return { type: "cast", uid: card.uid, targets: [] };
        break;
      case "chiisaki-monotachi-no-funki": {
        const buffTargets = pl.front.concat(pl.back).filter((u) => isFunkiTarget(s, u));
        if (buffTargets.length >= 2 || buffTargets.some((u) => u.atk >= 2 && pl.front.some((x) => x.uid === u.uid)) || buffTargets.length >= 1 && pl.hand.length <= 2 && pl.deck.length > 3) {
          return { type: "cast", uid: card.uid, targets: [] };
        }
        break;
      }
      case "udon": {
        const damaged = t.uids.map(targetOf).filter((u) => !!u).filter((u) => u.hp < u.maxHp && u.atk >= 2).sort((a, b) => unitValue(b) - unitValue(a));
        const first = damaged[0];
        if (first) {
          const second = damaged[1];
          const targets = second && first.maxHp - first.hp === 1 ? [first.uid, second.uid] : [first.uid];
          return { type: "cast", uid: card.uid, targets };
        }
        if (style !== "mofumofu" && pl.hand.length <= 2) {
          const any = t.uids.map(targetOf).filter((u) => !!u)[0];
          if (any)
            return { type: "cast", uid: card.uid, targets: [any.uid] };
        }
        break;
      }
      default:
        break;
    }
  }
  return null;
}
function spellPriority(id) {
  const order = [
    "shuen",
    "dragon-breath",
    "kaen-hosha",
    "raigeki",
    "funsai-no-ichigeki",
    "sou-soukan-no-arashi",
    "seijaku-no-kane",
    "soukan-no-kaze",
    "reito-ice",
    "chiisaki-monotachi-no-funki",
    "koyosei-no-mure",
    "goyoku-na-shukuen",
    "hono-no-ya",
    "udon"
  ];
  const i = order.indexOf(id);
  return i < 0 ? 0 : order.length - i;
}
function cpuSummonOrConvert(s, p, style, level = "normal") {
  const pl = s.players[p];
  if (!pl || pl.attackStarted)
    return null;
  const units = pl.hand.filter((c) => {
    const def = defOf(s, c.id);
    if (def?.type !== "unit" || canPlayReason(s, p, c))
      return false;
    if (def.summonSelfDamage && frontBaseIndex(pl) === null && pl.hq <= def.summonSelfDamage)
      return false;
    if (def.summonSelfDamage && !isAccelerated(s)) {
      const front = frontBaseIndex(pl);
      if (front !== null && (pl.bases[front] ?? 0) <= def.summonSelfDamage && (pl.bases[1 - front] ?? 0) <= 0) {
        const opFrontAtk = (s.players[1 - p]?.front ?? []).reduce((sum, u) => sum + u.atk, 0);
        const bigInHand = pl.hand.some((x) => {
          const d = defOf(s, x.id);
          return !!d && d.type === "unit" && d.cost >= 6 && x.uid !== c.uid;
        });
        if (!(pl.hq >= 7 && opFrontAtk <= 4 && (bigInHand || isStrongPlus(level))))
          return false;
      }
    }
    return true;
  });
  if (units.length) {
    const sorted = units.slice().sort((a, b) => (defOf(s, b.id)?.cost ?? 0) - (defOf(s, a.id)?.cost ?? 0));
    const best = sorted[0];
    if (best)
      return { type: "summon", uid: best.uid };
  }
  const canConvert = !pl.converted && !(s.firstPlayer === p && pl.turnCount === 1);
  if (canConvert && pl.hand.length >= 2) {
    const nextUnit = pl.hand.filter((c) => defOf(s, c.id)?.type === "unit" && effectiveCost(s, p, c.id) === pl.energy + 1);
    const fodder = pl.hand.filter((c) => !nextUnit.some((u) => u.uid === c.uid)).filter((c) => !(level === "master" && (defOf(s, c.id)?.doubleAttack || defOf(s, c.id)?.doubleAttackDecisiveOnly))).sort((a, b) => fodderScore(s, b.id, style) - fodderScore(s, a.id, style))[0];
    if (fodder && (nextUnit.length > 0 || style === "ramp" || pl.energy >= 8)) {
      return { type: "convert", uid: fodder.uid };
    }
  }
  return null;
}
function fodderScore(s, id, style) {
  const c = defOf(s, id);
  if (!c)
    return 0;
  let score = c.cost;
  if (c.type === "spell" && (spellEffectId(s, id) === "shuen" || spellEffectId(s, id) === "dragon-breath"))
    score -= 6;
  if (c.type === "spell" && spellEffectId(s, id) === "sou-soukan-no-arashi")
    score -= 3;
  if (c.type === "spell" && spellEffectId(s, id) === "seijaku-no-kane")
    score -= 2;
  if (c.type === "spell" && spellEffectId(s, id) === "funsai-no-ichigeki")
    score -= 2;
  if (style === "ramp" && c.type === "unit" && c.cost >= 6)
    score -= 6;
  return score;
}
export function cpuHoldsAttacksUntilDecisive(s, p, level) {
  const pl = s.players[p];
  const op = s.players[1 - p];
  if (!pl || !op || !isStrongPlus(level))
    return false;
  if (pl.deckType !== "ramp" && pl.deckType !== "control" && pl.deckType !== "haryu")
    return false;
  if (isAccelerated(s) || pl.attackStarted)
    return false;
  const attackers = pl.front.filter((u) => u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p));
  if (!attackers.length)
    return false;
  if (pl.deck.length < 12)
    return false;
  const structAtk = attackers.filter((u) => !u.token).reduce((sum, u) => sum + u.atk * (maxAttacks(s, u) - u.attacksUsed), 0);
  const opBasesLeft = op.bases.filter((hp) => hp > 0);
  const opBaseHp = Math.min(...opBasesLeft);
  if (opBasesLeft.length === 1 && structAtk >= opBaseHp)
    return false;
  if (op.front.length === 0 && op.back.length === 0 && structAtk >= 4)
    return false;
  if (structAtk >= 9 && op.bases.reduce((sum, hp) => sum + Math.max(hp, 0), 0) <= 4)
    return false;
  if (op.front.length === 0 && structAtk >= 3)
    return false;
  let score = pl.deckType === "ramp" || pl.deckType === "haryu" ? 0.5 : 0;
  let bigWaiting = 0;
  let removal = 0;
  for (const card of pl.hand) {
    const c = defOf(s, card.id);
    if (!c)
      continue;
    if (c.type === "unit" && c.cost >= 7 && effectiveCost(s, p, card.id) > pl.energy) {
      bigWaiting += c.cost >= 9 ? 3 : 2;
    }
    const eff = spellEffectId(s, card.id);
    if (eff === "shuen" || eff === "dragon-breath")
      removal += 1.5;
    if (eff === "sou-soukan-no-arashi")
      removal += 1;
  }
  score += Math.min(bigWaiting, 4) + Math.min(removal, 3);
  if (pl.hand.length >= 5)
    score += 1;
  if (pl.hand.length <= 2)
    score -= 2;
  const ownValue = pl.front.reduce((sum, u) => sum + unitValue(u), 0);
  const opValue = op.front.reduce((sum, u) => sum + unitValue(u), 0);
  if (opValue >= ownValue + 4)
    score += 2;
  else if (opValue > ownValue)
    score += 1;
  else if (ownValue >= opValue + 6)
    score -= 3;
  else if (ownValue > opValue + 2)
    score -= 1.5;
  if (op.front.filter((u) => u.hp >= 3).length >= 2)
    score += 1;
  if (attackers.every((u) => u.hp <= 2) && op.front.some((u) => u.atk >= 2))
    score += 1;
  const ownBasesLeft = pl.bases.filter((hp) => hp > 0);
  if (ownBasesLeft.length === 1)
    score += 2;
  const ownBaseHp = pl.bases.reduce((sum, hp) => sum + Math.max(hp, 0), 0);
  if (ownBaseHp <= 3)
    score += 1.5;
  else if (ownBaseHp <= 5)
    score += 0.5;
  if (opBasesLeft.length === 1)
    score -= 2;
  if (opBaseHp <= 2)
    score -= 1.5;
  const opAtk = op.front.reduce((sum, u) => sum + u.atk, 0);
  if (opAtk >= 4)
    score += 1;
  if (op.front.length === 0)
    score -= 2;
  if (pl.turnCount >= 10)
    score -= Math.min((pl.turnCount - 9) * 0.7, 4);
  if (pl.deck.length <= 8)
    score -= 2;
  return score >= (level === "master" ? 2.5 : 4.5);
}
function cpuAttack(s, p, level, style, forcedUid) {
  const pl = s.players[p];
  const op = s.players[1 - p];
  if (!pl || !op)
    return null;
  if (forcedUid === undefined && cpuHoldsAttacksUntilDecisive(s, p, level))
    return null;
  const attackers = pl.front.filter((u) => u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p) && (forcedUid === undefined || u.uid === forcedUid));
  if (!attackers.length)
    return null;
  const structTarget = bothBasesDown(op) ? { kind: "hq" } : { kind: "base", idx: op.bases[0] > 0 ? 0 : 1 };
  const structHp = structTarget.kind === "hq" ? op.hq : op.bases[structTarget.idx] ?? 0;
  if (structTarget.kind === "hq") {
    const totalAtk = attackers.filter((u) => !u.token).reduce((sum, u) => sum + castleAttackDamage(s, u) * (maxAttacks(s, u) - u.attacksUsed), 0);
    if (totalAtk >= op.hq) {
      const a = attackers.find((u) => !u.token);
      if (a)
        return { type: "attack", uid: a.uid, target: structTarget };
    }
  }
  for (const a of attackers.slice().sort((x, y) => y.atk - x.atk)) {
    if (a.token) {
      const kill = op.front.filter((u) => u.hp <= a.atk).sort((x, y) => y.atk - x.atk)[0];
      if (kill)
        return { type: "attack", uid: a.uid, target: { kind: "unit", uid: kill.uid } };
      const chip = op.front.slice().sort((x, y) => y.atk - x.atk)[0];
      if (chip && level !== "strong")
        return { type: "attack", uid: a.uid, target: { kind: "unit", uid: chip.uid } };
      if (chip && chip.atk >= (level === "master" ? 2 : 3))
        return { type: "attack", uid: a.uid, target: { kind: "unit", uid: chip.uid } };
      continue;
    }
    const breaksStruct = (structTarget.kind === "hq" ? castleAttackDamage(s, a) : a.atk) >= structHp;
    if (breaksStruct || style === "aggro") {
      if (!(level === "weak" && rnd(0.3)))
        return { type: "attack", uid: a.uid, target: structTarget };
    }
    const trades = op.front.filter((u) => u.hp <= a.atk && (u.atk < a.hp || unitValue(u) > unitValue(a) + 1)).sort((x, y) => unitValue(y) - unitValue(x));
    const trade = trades[0];
    if (trade && style !== "aggro")
      return { type: "attack", uid: a.uid, target: { kind: "unit", uid: trade.uid } };
    if (trade && trade.atk >= 4)
      return { type: "attack", uid: a.uid, target: { kind: "unit", uid: trade.uid } };
    if (level === "weak" && rnd(0.35) && op.front.length) {
      const t = pick(op.front);
      if (t)
        return { type: "attack", uid: a.uid, target: { kind: "unit", uid: t.uid } };
    }
    return { type: "attack", uid: a.uid, target: structTarget };
  }
  return null;
}
export function cpuNextActionLegacy(s, cpu, level) {
  if (s.phase === "over")
    return null;
  const pl = s.players[cpu];
  if (!pl)
    return null;
  if (s.phase === "mulligan") {
    return pl.mulliganDone ? null : { type: "mulligan", uids: cpuMulligan(s, cpu, level) };
  }
  const decider = decisionPlayer(s);
  if (decider !== cpu)
    return null;
  if (s.pending) {
    switch (s.pending.kind) {
      case "guard":
        return cpuGuard(s, cpu, level);
      case "counterGuard":
        return cpuCounterGuard(s, cpu, level);
      case "bonus":
        return cpuBonus(s, cpu, level);
      case "selfDamage":
        return cpuSelfDamage(s, cpu, level);
      case "counterTarget":
        return cpuCounterTarget(s, cpu);
    }
  }
  const style = styleOf(pl.deckType);
  const forced = forcedSecondAttackOf(s);
  if (forced?.player === cpu) {
    const op = s.players[1 - cpu];
    return cpuAttack(s, cpu, level, style, forced.unit.uid) ?? { type: "attack", uid: forced.unit.uid, target: op && bothBasesDown(op) ? { kind: "hq" } : { kind: "base", idx: (op?.bases[0] ?? 0) > 0 ? 0 : 1 } };
  }
  const summon = cpuSummonOrConvert(s, cpu, style, level);
  if (summon)
    return summon;
  const spell = cpuSpell(s, cpu, level, style);
  if (spell && !pl.attackStarted)
    return spell;
  const attack = cpuAttack(s, cpu, level, style);
  if (attack)
    return attack;
  if (spell)
    return spell;
  return { type: "endTurn" };
}
export function simulateCpuGame(s, level, maxSteps = 4000) {
  for (let i = 0;i < maxSteps && s.phase !== "over"; i++) {
    const decider = s.phase === "mulligan" ? s.players[0].mulliganDone ? 1 : 0 : decisionPlayer(s);
    if (decider === null)
      break;
    const action = cpuNextAction(s, decider, level);
    if (!action)
      break;
    const err = applyAction(s, decider, action);
    if (err)
      throw new Error(`CPU action rejected: ${err} (${JSON.stringify(action)})`);
  }
  return s;
}
let searchRngState = Date.now() % 2147483647 || 1;
export function setCpuSearchSeed(seed) {
  searchRngState = seed === null ? Date.now() % 2147483647 || 1 : Math.abs(Math.floor(seed)) % 2147483646 + 1;
  lastOwnPlanKey = "";
  planCache.clear();
}
function searchRnd() {
  searchRngState = searchRngState + 1831565813 | 0;
  let t = searchRngState;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const searchStats = {
  plans: 0,
  cacheHits: 0,
  lethalFound: 0,
  totalMs: 0,
  maxMs: 0,
  nodes: 0,
  lastBudgetMs: 0,
  maxBudgetMs: 0
};
let lastOwnPlanKey = "";
export function getCpuSearchStats() {
  return { ...searchStats };
}
export function resetCpuSearchStats() {
  searchStats.plans = 0;
  searchStats.cacheHits = 0;
  searchStats.lethalFound = 0;
  searchStats.totalMs = 0;
  searchStats.maxMs = 0;
  searchStats.nodes = 0;
  searchStats.lastBudgetMs = 0;
  searchStats.maxBudgetMs = 0;
  lastOwnPlanKey = "";
  planCache.clear();
}
function searchBudgetMs(s, cpu, level) {
  const pend = s.pending;
  if (pend?.kind === "guard")
    return 1300;
  if (pend?.kind === "counterTarget" || pend?.kind === "counterGuard") {
    return 1100;
  }
  if (s.current === cpu) {
    const key = `${cpu}:${level}:${s.turnNumber}`;
    const replanning = lastOwnPlanKey === key;
    lastOwnPlanKey = key;
    if (replanning)
      return 1300;
  }
  return 2600;
}
function searchOpts(s, cpu, level, timeMs) {
  const me = s.players[cpu];
  const op = s.players[1 - cpu];
  const complexity = me.hand.length + me.front.length + op.front.length;
  const width = complexity >= 20 ? 32 : complexity >= 14 ? 54 : 72;
  return {
    level,
    beamWidths: [
      width,
      Math.max(20, Math.round(width * 0.65)),
      Math.max(16, Math.round(width * 0.5)),
      Math.max(13, Math.round(width * 0.4))
    ],
    candidateCounts: complexity >= 20 ? [13, 6, 5, 4] : [20, 9, 6, 5],
    timeMs,
    determinizations: 3,
    maxDepthPerSegment: complexity >= 20 ? 20 : complexity >= 14 ? 24 : 30
  };
}
function clonePlayer(pl) {
  return {
    ...pl,
    deck: pl.deck.slice(),
    hand: pl.hand.slice(),
    discard: pl.discard.slice(),
    front: pl.front.map((u) => ({ ...u })),
    back: pl.back.map((u) => ({ ...u })),
    bases: [pl.bases[0], pl.bases[1]]
  };
}
function cloneState(s) {
  return {
    ...s,
    players: [clonePlayer(s.players[0]), clonePlayer(s.players[1])],
    pending: s.pending ? { ...s.pending } : null,
    forcedSecondAttack: s.forcedSecondAttack ? { ...s.forcedSecondAttack } : null,
    log: []
  };
}
function publicSig(s, cpu) {
  const parts = [
    s.phase,
    String(s.current),
    String(s.turnNumber),
    s.pending ? JSON.stringify(s.pending) : "-",
    s.forcedSecondAttack ? `${s.forcedSecondAttack.player}:${s.forcedSecondAttack.uid}` : "-"
  ];
  for (let p = 0;p < 2; p++) {
    const pl = s.players[p];
    parts.push([
      pl.energy,
      pl.bases[0],
      pl.bases[1],
      pl.hq,
      pl.turnCount,
      pl.converted ? 1 : 0,
      pl.attackStarted ? 1 : 0,
      pl.baseDeclared,
      pl.counterGuaranteed ? 1 : 0,
      pl.counterBoosted ? 1 : 0,
      pl.deck.length,
      pl.mulliganDone ? 1 : 0
    ].join(","));
    const unitSig = (u) => `${u.uid}.${u.id}.${u.atk}.${u.hp}.${u.attacksUsed}.${u.guarded ? 1 : 0}.${u.cantAttackTurn ?? 0}.${u.cantGuardTurn ?? 0}.${u.token ? 1 : 0}`;
    parts.push(pl.front.map(unitSig).join(";"));
    parts.push(pl.back.map(unitSig).join(";"));
    parts.push(pl.discard.map((c) => c.id).join(";"));
    parts.push(p === cpu ? pl.hand.map((c) => `${c.uid}.${c.id}`).join(";") : `h${pl.hand.length}`);
  }
  return parts.join("|");
}
function stateSig(s) {
  const parts = [
    String(s.current),
    s.pending ? JSON.stringify(s.pending) : "-",
    s.forcedSecondAttack ? `${s.forcedSecondAttack.player}:${s.forcedSecondAttack.uid}` : "-"
  ];
  for (let p = 0;p < 2; p++) {
    const pl = s.players[p];
    parts.push([
      pl.energy,
      pl.bases[0],
      pl.bases[1],
      pl.hq,
      pl.turnCount,
      pl.converted ? 1 : 0,
      pl.attackStarted ? 1 : 0,
      pl.baseDeclared,
      pl.counterGuaranteed ? 1 : 0,
      pl.deck.length,
      pl.deck.length ? pl.deck[pl.deck.length - 1]?.id ?? "" : ""
    ].join(","));
    const unitSig = (u) => `${u.id}.${u.atk}.${u.hp}.${u.attacksUsed}.${u.guarded ? 1 : 0}.${u.cantAttackTurn ?? 0}.${u.cantGuardTurn ?? 0}`;
    parts.push(pl.front.map(unitSig).sort().join(";"));
    parts.push(pl.back.map(unitSig).sort().join(";"));
    parts.push(pl.hand.map((c) => c.id).sort().join(";"));
  }
  return parts.join("|");
}
const META_WEIGHT = (() => {
  const w = {};
  for (const recipe of Object.values(DECK_RECIPES)) {
    for (const [id, n] of Object.entries(recipe))
      w[id] = (w[id] ?? 0) + n;
  }
  return w;
})();
function determinize(s, cpu) {
  const st = cloneState(s);
  const me = st.players[cpu];
  const op = st.players[1 - cpu];
  for (let i = me.deck.length - 1;i > 0; i--) {
    const j = Math.floor(searchRnd() * (i + 1));
    const t = me.deck[i];
    me.deck[i] = me.deck[j];
    me.deck[j] = t;
  }
  const unknownCount = op.hand.length + op.deck.length;
  if (unknownCount > 0) {
    const seen = new Map;
    for (const u of op.front.concat(op.back)) {
      if (!u.token)
        seen.set(u.id, (seen.get(u.id) ?? 0) + 1);
    }
    for (const c of op.discard)
      seen.set(c.id, (seen.get(c.id) ?? 0) + 1);
    const pool = [];
    for (const [id, def] of Object.entries(CARDS)) {
      if (def.token)
        continue;
      const left = 3 - (seen.get(id) ?? 0);
      if (left <= 0)
        continue;
      pool.push({ id, weight: 1 + (META_WEIGHT[id] ?? 0), left });
    }
    if (st.customCards) {
      for (const id of Object.keys(st.customCards)) {
        if (CARDS[id])
          continue;
        const left = 3 - (seen.get(id) ?? 0);
        if (left > 0)
          pool.push({ id, weight: 4, left });
      }
    }
    const sampled = [];
    for (let n = 0;n < unknownCount && pool.length; n++) {
      let total = 0;
      for (const e of pool)
        total += e.weight;
      let r = searchRnd() * total;
      let picked = pool[pool.length - 1];
      for (const e of pool) {
        r -= e.weight;
        if (r <= 0) {
          picked = e;
          break;
        }
      }
      sampled.push(picked.id);
      picked.left--;
      if (picked.left <= 0)
        pool.splice(pool.indexOf(picked), 1);
    }
    const uids = op.hand.concat(op.deck).map((c) => c.uid);
    const cards = sampled.map((id, i) => ({ uid: uids[i] ?? -(i + 1), id }));
    op.hand = cards.slice(0, op.hand.length);
    op.deck = cards.slice(op.hand.length);
  }
  return st;
}
const SPELL_HAND_VALUE = {
  shuen: 27,
  "dragon-breath": 23,
  raigeki: 17,
  "sou-soukan-no-arashi": 18,
  "soukan-no-kaze": 16,
  "kaen-hosha": 16,
  "funsai-no-ichigeki": 16,
  "seijaku-no-kane": 17,
  "reito-ice": 14,
  "koyosei-no-mure": 15,
  "chiisaki-monotachi-no-funki": 15,
  "goyoku-na-shukuen": 14,
  "hono-no-ya": 10,
  udon: 12
};
function handCardValue(s, id) {
  const def = defOf(s, id);
  if (!def)
    return 8;
  if (def.type === "spell")
    return SPELL_HAND_VALUE[spellEffectId(s, id)] ?? 12;
  let v = 8.5 + def.cost * 2.3;
  if (def.doubleAttackDecisiveOnly)
    v += 7;
  if (def.haste)
    v += 3;
  return v;
}
function unitBoardValue(s, u, owner, row) {
  const def = defOf(s, u.id);
  const cost = def?.cost ?? Math.max(1, Math.round(u.atk + u.maxHp - 1));
  let v = u.atk * 10.5 + u.hp * 6.8 + cost * 1.6;
  const cant = cantAttackActive(s, u, owner);
  if (row === "front") {
    if (u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cant)
      v += u.atk * 2.6;
    if (!u.token && u.attacksUsed === 0 && !u.guarded && !cantGuardActive(s, u, owner))
      v += 5 + u.hp * 1.3;
  } else {
    v = v * 0.94 + 3;
  }
  if (u.token)
    v *= 0.72;
  if (cant)
    v -= u.atk * 3.5;
  if (def?.doubleAttackDecisiveOnly)
    v += isAccelerated(s) ? u.atk * 7 : 8;
  else if (u.doubleAttack || def?.doubleAttack)
    v += u.atk * 5;
  if (u.guarded)
    v -= 2;
  return v;
}
function structThreat(s, attackerSide) {
  const atk = s.players[attackerSide];
  const def = s.players[1 - attackerSide];
  const attackers = atk.front.concat(atk.back).filter((u) => u.atk > 0 && !cantAttackActive(s, u, attackerSide) && !u.token).map((u) => u.atk * maxAttacks(s, u) + (bothBasesDown(def) && isFinalShowdown(s) ? maxAttacks(s, u) : 0)).sort((a, b) => b - a);
  if (!attackers.length)
    return 0;
  const guardCount = def.front.filter((u) => !u.token && !cantGuardActive(s, u, 1 - attackerSide)).length;
  let effective = 0;
  attackers.forEach((a, i) => {
    effective += i < guardCount ? a * 0.15 : a;
  });
  if (bothBasesDown(def)) {
    if (effective >= def.hq)
      return 240 + (effective - def.hq) * 10;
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
function castleValue(hq) {
  return hq * 11 + (hq <= 4 ? (5 - hq) * 9 : 0);
}
function baseValue(pl) {
  let v = 0;
  for (const hp of pl.bases)
    if (hp > 0)
      v += 26 + hp * 6.5;
  if (bothBasesDown(pl))
    v -= 30;
  return v;
}
export function evaluateState(s, cpu) {
  if (s.phase === "over") {
    if (s.winner === cpu)
      return 1e5;
    if (s.winner === 1 - cpu)
      return -1e5;
    return 0;
  }
  const me = s.players[cpu];
  const op = s.players[1 - cpu];
  const style = styleOf(me.deckType);
  const structW = style === "aggro" ? 1.18 : style === "control" || style === "ramp" ? 0.94 : 1;
  const resourceW = style === "control" || style === "ramp" ? 1.12 : style === "aggro" ? 0.9 : 1;
  let score = 0;
  score += (castleValue(me.hq) - castleValue(op.hq)) * structW;
  score += (baseValue(me) - baseValue(op)) * structW;
  for (const u of me.front)
    score += unitBoardValue(s, u, cpu, "front");
  for (const u of me.back)
    score += unitBoardValue(s, u, cpu, "back");
  for (const u of op.front)
    score -= unitBoardValue(s, u, 1 - cpu, "front");
  for (const u of op.back)
    score -= unitBoardValue(s, u, 1 - cpu, "back");
  const myHand = me.hand.map((c) => handCardValue(s, c.id)).sort((a, b) => b - a);
  myHand.forEach((v, i) => {
    score += v * Math.pow(0.86, i) * resourceW;
  });
  const opHandCount = op.hand.length;
  const opStyle = styleOf(op.deckType);
  const opHandAvg = opStyle === "aggro" ? 10.8 : opStyle === "ramp" ? 12.9 : opStyle === "control" ? 13.4 : 11.8;
  score -= (opHandCount <= 6 ? opHandCount * opHandAvg : 6 * opHandAvg + (opHandCount - 6) * opHandAvg * 0.64) * resourceW;
  const manaValue = (energy) => energy * 4.1 - Math.max(0, energy - 7) * 1.6;
  score += manaValue(me.energy) - manaValue(op.energy) * 0.92;
  if (!me.converted && me.hand.length >= 2)
    score += 2;
  const deckValue = (n) => n * 0.3 - (n < 8 ? (8 - n) * (8 - n) * 1.1 : 0);
  score += deckValue(me.deck.length) - deckValue(op.deck.length);
  if (isAccelerated(s)) {
    const bigInHand = me.hand.filter((c) => (defOf(s, c.id)?.cost ?? 0) >= 6).length;
    score += bigInHand * 4.5 - 5;
    if (isFinalShowdown(s))
      score += (me.hq - op.hq) * 2.5;
  }
  score += structThreat(s, cpu) * 0.85 * structW;
  score -= structThreat(s, 1 - cpu) * 0.9;
  const cur = s.players[s.current];
  if ((cur.baseDeclared > 0 || cur.counterGuaranteed) && cur.front.length > 0) {
    const dmg = cur.baseDeclared >= 3 || cur.counterBoosted ? 3 : 1;
    score += (s.current === cpu ? -1 : 1) * dmg * 6;
  }
  return score;
}
function distinctById(cards) {
  const seen = new Set;
  return cards.filter((c) => seen.has(c.id) ? false : (seen.add(c.id), true));
}
function legalActions(s, p) {
  const pl = s.players[p];
  const op = s.players[1 - p];
  const actions = [];
  if (s.pending) {
    const pend = s.pending;
    switch (pend.kind) {
      case "guard": {
        actions.push({ type: "guard", uid: null });
        const seen = new Set;
        for (const g of eligibleGuards(s, p, pend.target.kind === "unit" ? pend.target.uid : null)) {
          const key = `${g.id}.${g.atk}.${g.hp}`;
          if (seen.has(key))
            continue;
          seen.add(key);
          actions.push({ type: "guard", uid: g.uid });
        }
        return actions;
      }
      case "counterGuard": {
        actions.push({ type: "guard", uid: null });
        const seen = new Set;
        for (const g of eligibleGuards(s, p, pend.targetUid)) {
          const key = `${g.id}.${g.atk}.${g.hp}`;
          if (seen.has(key))
            continue;
          seen.add(key);
          actions.push({ type: "guard", uid: g.uid });
        }
        return actions;
      }
      case "bonus": {
        const choices = pend.which === 1 ? ["e1", "d1"] : ["e2", "d2", "e1d1"];
        return choices.map((choice) => ({ type: "bonus", choice }));
      }
      case "selfDamage": {
        return [{ type: "selfDamage", idx: frontBaseIndex(pl) ?? 2 }];
      }
      case "counterTarget": {
        const seen = new Set;
        for (const u of op.front) {
          const key = `${u.id}.${u.atk}.${u.hp}.${u.attacksUsed}`;
          if (seen.has(key))
            continue;
          seen.add(key);
          actions.push({ type: "counterTarget", uid: u.uid });
        }
        return actions;
      }
    }
  }
  const forced = forcedSecondAttackOf(s);
  const attackers = pl.front.filter((u) => u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, p) && (!forced || u.uid === forced.unit.uid));
  const structTarget = bothBasesDown(op) ? { kind: "hq" } : { kind: "base", idx: op.bases[0] > 0 ? 0 : 1 };
  const attackActions = [];
  for (const a of attackers) {
    if (!a.token)
      attackActions.push({ type: "attack", uid: a.uid, target: structTarget });
    for (const t of op.front) {
      attackActions.push({ type: "attack", uid: a.uid, target: { kind: "unit", uid: t.uid } });
    }
  }
  if (forced)
    return attackActions;
  if (!pl.attackStarted) {
    for (const card of distinctById(pl.hand)) {
      const def = defOf(s, card.id);
      if (def?.type === "unit" && !canPlayReason(s, p, card)) {
        actions.push({ type: "summon", uid: card.uid });
      }
    }
    const canConvert = !pl.converted && pl.hand.length >= 2 && !(s.firstPlayer === p && pl.turnCount === 1);
    if (canConvert) {
      for (const card of distinctById(pl.hand)) {
        actions.push({ type: "convert", uid: card.uid });
      }
    }
  }
  for (const card of distinctById(pl.hand)) {
    const def = defOf(s, card.id);
    if (def?.type !== "spell" || canPlayReason(s, p, card))
      continue;
    const eff = spellEffectId(s, card.id);
    const t = spellTargetUids(s, p, card.id);
    if (!t.needsTarget) {
      actions.push({ type: "cast", uid: card.uid, targets: [] });
    } else if (t.multi === 1) {
      for (const uid of t.uids) {
        if (eff === "raigeki" && findUnit(s, uid)?.owner === p)
          continue;
        actions.push({ type: "cast", uid: card.uid, targets: [uid] });
      }
    } else {
      const units = t.uids.map((uid) => findUnit(s, uid)?.unit).filter((u) => !!u);
      for (const u of units)
        actions.push({ type: "cast", uid: card.uid, targets: [u.uid] });
      const damaged = eff === "sou-soukan-no-arashi" || eff === "seijaku-no-kane" ? units.slice().sort((a, b) => unitValue(b) - unitValue(a)).slice(0, 5) : units.filter((u) => u.hp < u.maxHp);
      for (let i = 0;i < damaged.length; i++) {
        for (let j = i + 1;j < damaged.length; j++) {
          const a = damaged[i];
          const b = damaged[j];
          actions.push({ type: "cast", uid: card.uid, targets: [a.uid, b.uid] });
        }
      }
    }
  }
  actions.push(...attackActions);
  actions.push({ type: "endTurn" });
  return actions;
}
function holdAttackPenalty(s, cpu, level, action) {
  if (action.type !== "attack")
    return 0;
  if (!cpuHoldsAttacksUntilDecisive(s, cpu, level))
    return 0;
  const attacker = findUnit(s, action.uid)?.unit;
  if (!attacker)
    return 0;
  if (attacker.token)
    return 2.2;
  const op = s.players[1 - cpu];
  if (action.target.kind === "unit") {
    const target = findUnit(s, action.target.uid)?.unit;
    if (target && attacker.atk >= target.hp && attacker.hp > target.atk)
      return 3.2;
    if (target && attacker.atk >= target.hp && target.atk >= 4)
      return 5.4;
    return 10;
  }
  if (action.target.kind === "base" && attacker.atk * (maxAttacks(s, attacker) - attacker.attacksUsed) >= (op.bases[action.target.idx] ?? 0) && eligibleGuards(s, 1 - cpu, null).length === 0)
    return 1.8;
  return 12;
}
function attackOrderAdj(s, cpu, action) {
  if (action.type !== "attack") return 0;
  const me = s.players[cpu];
  const op = s.players[1 - cpu];
  const attacker = findUnit(s, action.uid)?.unit;
  if (!attacker) return 0;
  if (action.target.kind === "unit") {
    const target = findUnit(s, action.target.uid)?.unit;
    if (!target) return 0;
    const guardCapable = eligibleGuards(s, 1 - cpu, null).some((g) => g.uid === target.uid);
    if (guardCapable && attacker.atk >= target.hp) return 0.35;
    return 0;
  }
  const remaining = me.front.filter((u) => u.atk > 0 && u.attacksUsed < maxAttacks(s, u) && !cantAttackActive(s, u, cpu));
  const smallest = remaining.length ? Math.min(...remaining.map((u) => u.atk)) : attacker.atk;
  const guards = eligibleGuards(s, 1 - cpu, null).length;
  const structHp = action.target.kind === "hq" ? op.hq : (op.bases[action.target.idx] ?? 0);
  if (attacker.atk >= structHp && guards === 0) return 0.1;
  if (guards > 0 && attacker.atk === smallest) return 0.18;
  if (guards > 0 && attacker.atk > smallest && attacker.atk < structHp) return -0.12;
  return 0;
}
function pruneGuardActions(s, p, actions, limit) {
  const guardActions = actions.filter((a) => a.type === "guard" && a.uid !== null);
  if (guardActions.length <= limit)
    return actions;
  const pend = s.pending;
  const attacker = pend?.kind === "guard" ? findUnit(s, pend.attackerUid)?.unit : undefined;
  const units = guardActions.map((a) => ({ action: a, unit: findUnit(s, a.uid)?.unit })).filter((x) => !!x.unit);
  const picked = new Map;
  const add = (x) => {
    if (x)
      picked.set(x.unit.uid, x.action);
  };
  const byValue = units.slice().sort((a, b) => unitValue(a.unit) - unitValue(b.unit));
  add(byValue[0]);
  add(units.slice().sort((a, b) => b.unit.hp - a.unit.hp)[0]);
  add(units.filter((x) => x.unit.atk === 0).sort((a, b) => b.unit.hp - a.unit.hp)[0]);
  if (attacker) {
    add(units.filter((x) => x.unit.atk >= attacker.hp && x.unit.hp > attacker.atk).sort((a, b) => unitValue(a.unit) - unitValue(b.unit))[0]);
  }
  add(units.slice().sort((a, b) => b.unit.atk - a.unit.atk)[0]);
  if (attacker) {
    add(units.filter((x) => x.unit.atk >= attacker.hp).sort((a, b) => unitValue(a.unit) - unitValue(b.unit))[0]);
  }
  for (const x of byValue) {
    if (picked.size >= limit)
      break;
    add(x);
  }
  return actions.filter((a) => a.type !== "guard" || a.uid === null || picked.has(a.uid));
}
function pruneLegalActions(s, p, actions, opts, guardLimit) {
  if (s.pending) {
    if (s.pending.kind === "guard" || s.pending.kind === "counterGuard") {
      return pruneGuardActions(s, p, actions, guardLimit);
    }
    return actions;
  }
  if (actions.length <= 48)
    return actions;
  const pl = s.players[p];
  const op = s.players[1 - p];
  const prio = (a) => {
    switch (a.type) {
      case "cast": {
        const card = pl.hand.find((c) => c.uid === a.uid);
        const eff = card ? spellEffectId(s, card.id) : "";
        return 10 + (card ? effectiveCost(s, p, card.id) : 0) + (eff === "shuen" || eff === "dragon-breath" || eff === "kaen-hosha" || eff === "sou-soukan-no-arashi" ? 4 : 0);
      }
      case "summon": {
        const card = pl.hand.find((c) => c.uid === a.uid);
        const def = card ? defOf(s, card.id) : undefined;
        return 8 + (def?.atk ?? 0) + (def?.hp ?? 0);
      }
      case "convert":
        return 2;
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
        let v = 9 + atk + (target && atk >= target.hp ? unitValue(target) : 0);
        if (opts?.candidateA && target && atk >= target.hp
          && eligibleGuards(s, 1 - p, null).some((g) => g.uid === target.uid)) v += 6;
        return v;
      }
      default:
        return 0;
    }
  };
  const caps = [["cast", 12], ["summon", 12], ["attack", 26], ["convert", 6]];
  const out = [];
  for (const [type, cap] of caps) {
    out.push(...actions.filter((a) => a.type === type).sort((a, b) => prio(b) - prio(a)).slice(0, cap));
  }
  out.push(...actions.filter((a) => a.type === "endTurn"));
  return out;
}
function applyOnClone(s, p, action) {
  const next = cloneState(s);
  const err = applyAction(next, p, action, searchRnd);
  return err ? null : next;
}
function segmentEnded(s, segActor) {
  return s.phase === "over" || s.current !== segActor && !s.pending;
}
function* beamSegment(root, segActor, cpu, opts, candidateCount, deadline, segIdx) {
  const preferHigh = segActor === cpu;
  const beamWidth = opts.beamWidths[segIdx] ?? 16;
  const pool = [];
  let beam = [root];
  for (let depth = 0;depth < opts.maxDepthPerSegment && beam.length; depth++) {
    const children = [];
    let timedOut = false;
    for (const node of beam) {
      yield;
      if (segmentEnded(node.state, segActor)) {
        pool.push(node);
        continue;
      }
      if (Date.now() > deadline && (pool.length || children.length)) {
        timedOut = true;
        pool.push(node);
        continue;
      }
      const actor = decisionPlayer(node.state);
      if (actor === null) {
        pool.push(node);
        continue;
      }
      const sig = actor === cpu ? publicSig(node.state, cpu) : "";
      const guardLimit = node === root && actor === cpu ? 99 : 10;
      const legal = pruneLegalActions(node.state, actor, legalActions(node.state, actor), opts, guardLimit);
      const expanded = [];
      for (const action of legal) {
        const next = applyOnClone(node.state, actor, action);
        if (!next)
          continue;
        searchStats.nodes++;
        const adj = node.adj - (actor === cpu ? holdAttackPenalty(node.state, cpu, opts.level, action) : 0)
          + (actor === cpu && opts.candidateA ? attackOrderAdj(node.state, cpu, action) : 0);
        expanded.push({
          state: next,
          path: [...node.path, { player: actor, action, sig }],
          score: evaluateState(next, cpu) + adj,
          adj
        });
      }
      if (!expanded.length) {
        pool.push(node);
        continue;
      }
      if (actor !== segActor) {
        expanded.sort((a, b) => actor === cpu ? b.score - a.score : a.score - b.score);
        const best = expanded[0];
        if (segmentEnded(best.state, segActor))
          pool.push(best);
        else
          children.push(best);
      } else {
        for (const child of expanded) {
          if (segmentEnded(child.state, segActor))
            pool.push(child);
          else
            children.push(child);
        }
      }
    }
    if (timedOut || !children.length) {
      beam = [];
      break;
    }
    const bySig = new Map;
    for (const child of children) {
      const key = stateSig(child.state);
      const prev = bySig.get(key);
      if (!prev || child.path.length < prev.path.length)
        bySig.set(key, child);
    }
    const uniq = [...bySig.values()];
    uniq.sort((a, b) => {
      const jitter = (searchRnd() - 0.5) * 0.25;
      return preferHigh ? b.score - a.score + jitter : a.score - b.score + jitter;
    });
    beam = uniq.slice(0, beamWidth);
    if (Date.now() > deadline)
      break;
  }
  for (const node of beam)
    pool.push(node);
  const bySig = new Map;
  for (const node of pool) {
    const key = stateSig(node.state);
    const prev = bySig.get(key);
    if (!prev || node.path.length < prev.path.length)
      bySig.set(key, node);
  }
  const all = [...bySig.values()];
  all.sort((a, b) => preferHigh ? b.score - a.score : a.score - b.score);
  if (segActor !== cpu || all.length <= candidateCount) {
    return all.slice(0, candidateCount);
  }
  const countInPath = (node, type) => node.path.filter((step) => step.player === cpu && step.action.type === type).length;
  const structLeft = (node) => {
    const op = node.state.players[1 - cpu];
    return Math.max(op.bases[0], 0) + Math.max(op.bases[1], 0) + Math.max(op.hq, 0);
  };
  const picked = [];
  const seen = new Set;
  const pick = (node) => {
    if (node && !seen.has(node) && picked.length < candidateCount) {
      seen.add(node);
      picked.push(node);
    }
  };
  all.slice(0, Math.max(4, Math.floor(candidateCount * 0.5))).forEach(pick);
  all.filter((n) => countInPath(n, "attack") === 0).slice(0, 4).forEach(pick);
  all.slice().sort((a, b) => countInPath(b, "summon") - countInPath(a, "summon") || b.score - a.score).slice(0, 4).forEach(pick);
  all.slice().sort((a, b) => structLeft(a) - structLeft(b) || b.score - a.score).slice(0, 4).forEach(pick);
  for (const node of all) {
    if (picked.length >= candidateCount)
      break;
    pick(node);
  }
  return picked;
}
function* solveSegments(node, segments, segIdx, cpu, opts, deadline) {
  if (segIdx >= segments.length || node.state.phase === "over") {
    return { value: node.score, path: node.path };
  }
  const segActor = segments[segIdx];
  const candidateCount = opts.candidateCounts[segIdx] ?? 3;
  const isLast = segIdx === segments.length - 1;
  const segDeadline = isLast ? deadline : Math.min(deadline, Date.now() + Math.max(50, (deadline - Date.now()) * 0.5));
  const candidates = yield* beamSegment(node, segActor, cpu, opts, candidateCount, segDeadline, segIdx);
  if (!candidates.length) {
    return { value: node.score, path: node.path };
  }
  let best = null;
  for (let i = 0;i < candidates.length; i++) {
    const cand = candidates[i];
    const remaining = deadline - Date.now();
    if (!isLast && remaining <= 0 && best)
      break;
    const subDeadline = Date.now() + Math.max(30, remaining / (candidates.length - i));
    const sub = isLast ? { value: cand.score, path: cand.path } : yield* solveSegments(cand, segments, segIdx + 1, cpu, opts, subDeadline);
    if (!best || (segActor === cpu ? sub.value > best.value : sub.value < best.value)) {
      best = sub;
    }
    if (segActor === cpu && best.value >= 1e5)
      break;
    if (segActor !== cpu && best.value <= -1e5)
      break;
  }
  return best;
}
function* findLethal(root, cpu, level, deadline, gated = false) {
  const op = root.players[1 - cpu];
  if (root.phase === "over" || op.hq <= 0)
    return null;
  if (root.current !== cpu && !root.pending)
    return null;
  const structRemaining = Math.max(op.bases[0], 0) + Math.max(op.bases[1], 0) + Math.max(op.hq, 0);
  const me = root.players[cpu];
  const castleBonus = isFinalShowdown(root) ? 1 : 0;
  let potential = 0;
  for (const u of me.front) {
    if (u.token || u.atk <= 0 || cantAttackActive(root, u, cpu))
      continue;
    potential += (u.atk + castleBonus) * Math.max(0, maxAttacks(root, u) - u.attacksUsed);
  }
  if (!me.attackStarted) {
    const energy = me.energy + (!me.converted && me.hand.length >= 2 && !(root.firstPlayer === cpu && me.turnCount === 1) ? 1 : 0);
    for (const card of me.hand) {
      const def = defOf(root, card.id);
      if (def?.type === "unit" && def.haste && effectiveCost(root, cpu, card.id) <= energy) {
        potential += (def.atk ?? 0) + castleBonus;
      }
    }
  }
  if (potential < structRemaining) {
    if (!gated || potential <= 0)
      return null;
    // Candidate A: ガード除去・ドロー・奮起で届く可能性がある場合は探索する。
    const effs = me.hand.map((c) => spellEffectId(root, c.id));
    const enablers = ["soukan-no-kaze", "sou-soukan-no-arashi", "seijaku-no-kane",
      "reito-ice", "goyoku-na-shukuen", "udon", "chiisaki-monotachi-no-funki",
      "hono-no-ya", "funsai-no-ichigeki", "raigeki", "kaen-hosha", "dragon-breath", "shuen"];
    if (potential < structRemaining - 3 || !effs.some((e) => enablers.includes(e)))
      return null;
  }
  const failed = new Set;
  let nodes = 0;
  const maxNodes = gated ? 60000 : 20000;
  const maxDepth = gated ? 24 : 20;
  function* dfs(state, path, depth) {
    if (state.phase === "over")
      return state.winner === cpu ? path : null;
    if (depth > maxDepth || nodes > maxNodes)
      return null;
    if ((nodes & 63) === 0 && Date.now() > deadline)
      return null;
    if ((nodes & 255) === 0)
      yield;
    const actor = decisionPlayer(state);
    if (actor === null)
      return null;
    if (state.current !== cpu && !state.pending)
      return null;
    const key = `${stateSig(state)}#${maxDepth - depth}`;
    if (failed.has(key))
      return null;
    nodes++;
    let actions = legalActions(state, actor);
    if (actor === cpu && !state.pending) {
      actions = actions.filter((a) => {
        if (a.type === "endTurn")
          return false;
        if (a.type === "summon") {
          const card = state.players[cpu].hand.find((c) => c.uid === a.uid);
          const def = card ? defOf(state, card.id) : undefined;
          return !!def?.haste;
        }
        if (a.type === "attack" && a.target.kind === "unit") {
          const target = findUnit(state, a.target.uid)?.unit;
          if (!target) return false;
          if (gated) {
            const attacker = findUnit(state, a.uid)?.unit;
            const guardCapable = eligibleGuards(state, 1 - cpu, null).some((g) => g.uid === target.uid);
            return guardCapable || (!!attacker && attacker.atk >= target.hp)
              || (!target.token && target.attacksUsed === 0 && !target.guarded);
          }
          return !target.token && target.attacksUsed === 0 && !target.guarded;
        }
        if (a.type === "cast") {
          const card = state.players[cpu].hand.find((c) => c.uid === a.uid);
          const eff = card ? spellEffectId(state, card.id) : "";
          return [
            "hono-no-ya",
            "funsai-no-ichigeki",
            "raigeki",
            "kaen-hosha",
            "dragon-breath",
            "shuen",
            "soukan-no-kaze",
            "sou-soukan-no-arashi",
            "seijaku-no-kane",
            "chiisaki-monotachi-no-funki",
            "koyosei-no-mure",
            ...(gated ? ["reito-ice", "goyoku-na-shukuen", "udon"] : [])
          ].includes(eff);
        }
        return true;
      });
      actions.sort((a, b) => {
        const rank = (x) => {
          if (x.type === "attack" && x.target.kind === "hq") return 0;
          if (x.type === "attack" && x.target.kind === "base") return 1;
          if (gated && x.type === "cast") {
            const card = state.players[cpu].hand.find((c) => c.uid === x.uid);
            const eff = card ? spellEffectId(state, card.id) : "";
            if (["soukan-no-kaze", "sou-soukan-no-arashi", "seijaku-no-kane", "reito-ice"].includes(eff)) return 2;
            if (["goyoku-na-shukuen", "udon"].includes(eff)) return 6;
            return 3;
          }
          if (x.type === "cast") return 2;
          if (x.type === "attack") return 3;
          if (x.type === "summon") return 4;
          return 5;
        };
        return rank(a) - rank(b);
      });
    }
    const sig = actor === cpu ? publicSig(state, cpu) : "";
    if (actor !== cpu) {
      let firstPath = null;
      for (const action of actions) {
        const next = applyOnClone(state, actor, action);
        if (!next)
          continue;
        const sub = yield* dfs(next, [...path, { player: actor, action, sig }], depth + 1);
        if (!sub) {
          failed.add(key);
          return null;
        }
        firstPath = firstPath ?? sub;
      }
      return firstPath;
    }
    for (const action of actions) {
      const next = applyOnClone(state, actor, action);
      if (!next)
        continue;
      const sub = yield* dfs(next, [...path, { player: actor, action, sig }], depth + 1);
      if (sub)
        return sub;
      if (nodes > maxNodes || Date.now() > deadline)
        return null;
    }
    failed.add(key);
    return null;
  }
  return yield* dfs(root, [], 0);
}
const planCache = new Map;
function cachePlan(cpu, level, path) {
  const entries = new Map;
  for (const step of path) {
    if (step.player === cpu && step.sig)
      entries.set(step.sig, step.action);
  }
  planCache.set(`${cpu}:${level}`, entries);
}
function actionKey(a) {
  return JSON.stringify(a);
}
function isLegalNow(s, cpu, action) {
  const clone = cloneState(s);
  setLogQuiet(true);
  try {
    return applyAction(clone, cpu, action, searchRnd) === null;
  } finally {
    setLogQuiet(false);
  }
}
function* cpuSearchActionGen(s, cpu, level) {
  const started = Date.now();
  const budgetMs = searchBudgetMs(s, cpu, level);
  const opts = searchOpts(s, cpu, level, budgetMs);
  const gated = isCandidateAGateActive(s, cpu, level);
  opts.candidateA = gated;
  const deadline = started + budgetMs;
  searchStats.lastBudgetMs = budgetMs;
  if (budgetMs > searchStats.maxBudgetMs)
    searchStats.maxBudgetMs = budgetMs;
  setLogQuiet(true);
  try {
    if (s.current === cpu || s.pending) {
      const lethalMs = Math.floor(budgetMs * (gated ? 0.6 : 0.5));
      const lethal = yield* findLethal(determinize(s, cpu), cpu, level, Math.min(deadline, started + lethalMs), gated);
      if (lethal && lethal.length) {
        searchStats.lethalFound++;
        cachePlan(cpu, level, lethal);
        const first = lethal.find((step) => step.player === cpu);
        if (first && isLegalNow(s, cpu, first.action)) {
          lastRootCandidates = { candidates: [{ action: first.action, avgScore: 1e5, count: 1 }], lethal: true, cached: false, chosen: first.action };
          return first.action;
        }
      }
      yield;
    }
    const segments = s.current === cpu ? [cpu, 1 - cpu, cpu, 1 - cpu] : [1 - cpu, cpu, 1 - cpu];
    const rootScores = new Map;
    for (let d = 0;d < opts.determinizations; d++) {
      const det = determinize(s, cpu);
      const root = {
        state: det,
        path: [],
        score: evaluateState(det, cpu),
        adj: 0
      };
      const perDetDeadline = started + Math.floor(budgetMs * (d + 1) / opts.determinizations);
      const solved = yield* solveSegments(root, segments, 0, cpu, opts, perDetDeadline);
      const first = solved.path.find((step) => step.player === cpu);
      if (!first)
        continue;
      const key = actionKey(first.action);
      const entry = rootScores.get(key) ?? { total: 0, count: 0, path: solved.path };
      entry.total += solved.value;
      entry.count++;
      rootScores.set(key, entry);
      if (Date.now() > deadline)
        break;
      yield;
    }
    let best = null;
    for (const entry of rootScores.values()) {
      const avg = entry.total / entry.count;
      if (!best || avg > best.avg)
        best = { avg, path: entry.path };
    }
    lastRootCandidates = {
      lethal: false, cached: false, chosen: null,
      candidates: [...rootScores.values()]
        .map((entry) => {
          const first = entry.path.find((step) => step.player === cpu);
          return first ? { action: first.action, avgScore: +(entry.total / entry.count).toFixed(3), count: entry.count } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.avgScore - a.avgScore),
    };
    if (best) {
      cachePlan(cpu, level, best.path);
      const first = best.path.find((step) => step.player === cpu);
      if (first && isLegalNow(s, cpu, first.action)) {
        lastRootCandidates.chosen = first.action;
        return first.action;
      }
    }
    return null;
  } finally {
    setLogQuiet(false);
    const ms = Date.now() - started;
    searchStats.plans++;
    searchStats.totalMs += ms;
    if (ms > searchStats.maxMs)
      searchStats.maxMs = ms;
  }
}
function cpuSearchAction(s, cpu, level) {
  const gen = cpuSearchActionGen(s, cpu, level);
  let step = gen.next();
  while (!step.done)
    step = gen.next();
  return step.value;
}
function cpuSearchMulligan(s, p, level) {
  const pl = s.players[p];
  if (!pl)
    return [];
  const style = styleOf(pl.deckType);
  const cardKeepValue = (id) => {
    const def = defOf(s, id);
    if (!def)
      return 4;
    const byCost = [10, 10, 9.5, 8.5, 6.5, 5, 3.6, 2.6, 1.8];
    let v = byCost[Math.min(def.cost, 8)] ?? 1.8;
    if (def.type === "spell") {
      const eff = spellEffectId(s, id);
      v -= eff === "koyosei-no-mure" || eff === "goyoku-na-shukuen" || eff === "chiisaki-monotachi-no-funki" ? 0.5 : 2;
      if (def.cost >= 6)
        v -= 2;
    }
    if (def.doubleAttackDecisiveOnly)
      v = style === "aggro" ? 1 : 3.4;
    if ((style === "ramp" || style === "control") && def.type === "unit" && def.cost >= 6)
      v += 1.6;
    if (style === "aggro" && def.cost >= 5)
      v -= 1.5;
    return v;
  };
  const handScore = (ids) => {
    const values = ids.map(cardKeepValue).sort((a, b) => b - a);
    let score = 0;
    values.forEach((v, i) => {
      score += v * Math.pow(0.9, i);
    });
    const costs = ids.map((id) => defOf(s, id)?.cost ?? 9);
    if (costs.some((c) => c <= 2))
      score += 3;
    if (costs.some((c) => c === 3 || c === 4))
      score += 1.6;
    return score;
  };
  const expectedDraw = 6.4;
  let bestUids = [];
  let bestScore = -1 / 0;
  const hand = pl.hand;
  for (let mask = 0;mask < 1 << hand.length; mask++) {
    const kept = [];
    const returned = [];
    hand.forEach((card, i) => {
      if (mask & 1 << i)
        returned.push(card.uid);
      else
        kept.push(card.id);
    });
    const score = handScore(kept) + returned.length * expectedDraw - returned.length * 0.35;
    if (score > bestScore) {
      bestScore = score;
      bestUids = returned;
    }
  }
  return bestUids;
}
export function cpuNextAction(s, cpu, level) {
  if (s.phase === "over")
    return null;
  const pl = s.players[cpu];
  if (!pl)
    return null;
  if (level !== "master")
    return cpuNextActionLegacy(s, cpu, level);
  if (s.phase === "mulligan") {
    return pl.mulliganDone ? null : { type: "mulligan", uids: cpuSearchMulligan(s, cpu, level) };
  }
  if (decisionPlayer(s) !== cpu)
    return null;
  const cached = planCache.get(`${cpu}:${level}`)?.get(publicSig(s, cpu));
  if (cached && isLegalNow(s, cpu, cached)) {
    searchStats.cacheHits++;
    lastRootCandidates = { candidates: [], lethal: false, cached: true, chosen: cached };
    return cached;
  }
  const action = cpuSearchAction(s, cpu, level);
  if (action)
    return action;
  return cpuNextActionLegacy(s, cpu, level);
}
export async function cpuNextActionAsync(s, cpu, level) {
  if (level !== "master" || s.phase === "over" || s.phase === "mulligan" || decisionPlayer(s) !== cpu) {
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
    if (Date.now() - lastYieldAt >= 40) {
      setLogQuiet(false);
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      setLogQuiet(true);
      lastYieldAt = Date.now();
    }
    step = gen.next();
  }
  if (step.value)
    return step.value;
  return cpuNextActionLegacy(s, cpu, level);
}
