"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DECK_TYPES = exports.SHUEN_MANA_RECOVERY_MAX = exports.NORMAL_DECK = exports.FLAVOR_TEXTS = exports.DECK_RECIPES = exports.CARDS = void 0;
exports.defOf = defOf;
exports.cardName = cardName;
exports.spellEffectId = spellEffectId;
exports.bothBasesDown = bothBasesDown;
exports.isAccelerated = isAccelerated;
exports.isFinalShowdown = isFinalShowdown;
exports.battleStateKind = battleStateKind;
exports.battleStateLabel = battleStateLabel;
exports.castleAttackDamage = castleAttackDamage;
exports.energyIncome = energyIncome;
exports.effectiveCost = effectiveCost;
exports.findUnit = findUnit;
exports.eligibleGuards = eligibleGuards;
exports.frontBaseIndex = frontBaseIndex;
exports.cantAttackActive = cantAttackActive;
exports.maxAttacks = maxAttacks;
exports.hasDecisiveOnlyDoubleAttack = hasDecisiveOnlyDoubleAttack;
exports.forcedSecondAttackOf = forcedSecondAttackOf;
exports.decisionPlayer = decisionPlayer;
exports.setLogQuiet = setLogQuiet;
exports.deckIdsFor = deckIdsFor;
exports.validateDeckIds = validateDeckIds;
exports.validateDraftDeckIds = validateDraftDeckIds;
exports.createGame = createGame;
exports.spellTargetUids = spellTargetUids;
exports.canPlayReason = canPlayReason;
exports.applyDisconnectWin = applyDisconnectWin;
exports.applyAction = applyAction;
exports.viewFor = viewFor;
// 共有ゲームエンジン：CPU戦（クライアント）とオンライン対戦（サーバー）の両方で使う。
// ルールは既存「カードゲーム テストプレイ」から引き継ぎ、判断待ち（ガード・迎撃・
// 戦利品）を pending として明示することで、判断権を相手端末へ渡せる形にした。
const cards_1 = require("./cards");
Object.defineProperty(exports, "CARDS", { enumerable: true, get: function () { return cards_1.CARDS; } });
Object.defineProperty(exports, "DECK_RECIPES", { enumerable: true, get: function () { return cards_1.DECK_RECIPES; } });
Object.defineProperty(exports, "FLAVOR_TEXTS", { enumerable: true, get: function () { return cards_1.FLAVOR_TEXTS; } });
Object.defineProperty(exports, "NORMAL_DECK", { enumerable: true, get: function () { return cards_1.NORMAL_DECK; } });
Object.defineProperty(exports, "SHUEN_MANA_RECOVERY_MAX", { enumerable: true, get: function () { return cards_1.SHUEN_MANA_RECOVERY_MAX; } });
var cards_2 = require("./cards");
Object.defineProperty(exports, "DECK_TYPES", { enumerable: true, get: function () { return cards_2.DECK_TYPES; } });
function defOf(s, id) {
    return s?.customCards?.[id] ?? cards_1.CARDS[id];
}
function cardName(id, s) {
    return defOf(s, id)?.name ?? id;
}
/** 呪文の実際の効果id（カスタム呪文は spellEffectId、通常は自身のid） */
function spellEffectId(s, id) {
    return defOf(s, id)?.spellEffectId ?? id;
}
function bothBasesDown(pl) { return pl.bases[0] <= 0 && pl.bases[1] <= 0; }
/** 決戦状態：どちらか一方でも両砦が破壊されている（両者ともマナ収入+4） */
function isAccelerated(s) {
    return bothBasesDown(s.players[0]) || bothBasesDown(s.players[1]);
}
/** 最終決戦状態：両者とも両砦が破壊されている（城へのアタックダメージ+1） */
function isFinalShowdown(s) {
    return bothBasesDown(s.players[0]) && bothBasesDown(s.players[1]);
}
function battleStateKind(s) {
    if (isFinalShowdown(s))
        return "final";
    if (isAccelerated(s))
        return "decisive";
    return "normal";
}
function battleStateLabel(s) {
    const kind = battleStateKind(s);
    return kind === "final" ? "最終決戦状態" : kind === "decisive" ? "決戦状態" : "通常状態";
}
/**
 * 城へアタックが通った時のダメージ。最終決戦状態の間だけAP+1。
 * ガードされた場合はこの+1はガードユニットへ乗らず、通常のAP分だけになる。
 */
function castleAttackDamage(s, attacker) {
    return attacker.atk + (isFinalShowdown(s) ? 1 : 0);
}
function energyIncome(s) { return isAccelerated(s) ? 4 : 2; }
/**
 * 実際に払うコスト。「軽減」を持つドラゴンブレスは
 * 相手のユニット（前衛・後衛とも）1体につき1軽減される（最低1）。
 */
function effectiveCost(s, p, cardId) {
    const c = defOf(s, cardId);
    if (!c)
        return 99;
    if (spellEffectId(s, cardId) !== "dragon-breath")
        return c.cost;
    const op = s.players[1 - p];
    if (!op)
        return c.cost;
    return Math.max(1, c.cost - (op.front.length + op.back.length));
}
function findUnit(s, uid) {
    for (let p = 0; p < 2; p++) {
        const pl = s.players[p];
        if (!pl)
            continue;
        for (const row of ["front", "back"]) {
            const u = pl[row].find((x) => x.uid === uid);
            if (u)
                return { unit: u, owner: p, row };
        }
    }
    return null;
}
function eligibleGuards(s, p, excludeUid) {
    const pl = s.players[p];
    if (!pl)
        return [];
    // attacksUsed は自分のターン開始時にだけ戻るため、アタックしたユニットは
    // そのターンの迎撃ガードも、次の相手ターンのガードもできない。
    // 決戦の覇竜も例外ではなく、連撃でアタックした後はガードできない。
    return pl.front.filter((u) => !u.token && u.attacksUsed === 0 && !u.guarded && u.uid !== excludeUid);
}
/** 前方の（手前から順に残っている）砦の番号。両方壊れていれば null */
function frontBaseIndex(pl) {
    if (pl.bases[0] > 0)
        return 0;
    if (pl.bases[1] > 0)
        return 1;
    return null;
}
function cantAttackActive(s, u, owner) {
    if (!u.cantAttackTurn)
        return false;
    const pl = s.players[owner];
    if (!pl)
        return false;
    return u.cantAttackTurn > pl.turnCount || (u.cantAttackTurn === pl.turnCount && s.current === owner);
}
/**
 * そのユニットがこのターンにアタックできる回数。
 * 決戦の覇竜の連撃は決戦状態（最終決戦状態を含む）のときだけ有効で、
 * 通常状態では1回だけ。1回目のアタックで決戦状態に入った場合も、
 * アタック後にもう一度アタックする（2回目は任意ではなく強制）。
 */
function maxAttacks(s, u) {
    const def = defOf(s, u.id);
    if (def?.doubleAttackDecisiveOnly)
        return isAccelerated(s) ? 2 : 1;
    return u.doubleAttack || def?.doubleAttack ? 2 : 1;
}
/** 決戦状態のときだけ連撃するユニットか（表示・案内用） */
function hasDecisiveOnlyDoubleAttack(s, u) {
    return !!defOf(s, u.id)?.doubleAttackDecisiveOnly;
}
/** 連撃の2回目アタック待ちが今も有効なら、そのプレイヤーとユニットを返す */
function forcedSecondAttackOf(s) {
    const forced = s.forcedSecondAttack;
    if (!forced || s.phase === "over")
        return null;
    const unit = s.players[forced.player]?.front.find((u) => u.uid === forced.uid);
    if (!unit || unit.hp <= 0 || unit.attacksUsed !== 1)
        return null;
    return { player: forced.player, unit };
}
function decisionPlayer(s) {
    if (s.phase === "over")
        return null;
    if (s.pending) {
        switch (s.pending.kind) {
            case "guard": return s.pending.defender;
            case "bonus": return s.pending.player;
            case "selfDamage": return s.pending.player;
            case "counterTarget": return s.pending.chooser;
            case "counterGuard": return s.pending.player;
        }
    }
    if (s.phase === "mulligan")
        return null;
    return forcedSecondAttackOf(s)?.player ?? s.current;
}
/**
 * CPUの探索シミュレーション用：ログ文字列の生成を止める。
 * 探索では盤面を何万回も複製して applyAction するため、ログ生成が
 * 大きなコストになる。探索の前後で必ず戻すこと（try/finally）。
 */
let logQuiet = false;
function setLogQuiet(quiet) { logQuiet = quiet; }
function log(s, text, kind = "system", fx) {
    if (logQuiet)
        return;
    s.log.push(fx ? { text, kind, fx } : { text, kind });
    if (s.log.length > 300)
        s.log.splice(0, s.log.length - 300);
    s.logSeq = (s.logSeq ?? s.log.length - 1) + 1;
    s.lastEvent = text;
}
function gainEnergy(pl, n) { pl.energy = Math.min(10, pl.energy + n); }
function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
    return a;
}
function deckIdsFor(kind) {
    const recipe = cards_1.DECK_RECIPES[kind];
    if (!recipe)
        return cards_1.NORMAL_DECK.slice();
    const list = [];
    for (const [id, n] of Object.entries(recipe))
        for (let i = 0; i < n; i++)
            list.push(id);
    return list;
}
function validateDeckIds(ids, customCards) {
    if (ids.length !== 40)
        return "デッキは40枚ちょうどにしてください";
    const custom = Array.isArray(customCards)
        ? Object.fromEntries(customCards.map((c) => [c.id, c]))
        : customCards ?? {};
    const counts = new Map();
    for (const id of ids) {
        const c = custom[id] ?? cards_1.CARDS[id];
        if (!c || c.token)
            return "使えないカードが含まれています";
        counts.set(id, (counts.get(id) ?? 0) + 1);
        if ((counts.get(id) ?? 0) > 3)
            return "同じカードは最大3枚までです";
    }
    return null;
}
/**
 * ドラフト（2ピック）で組んだデッキの検証。
 * CPU連戦と同じ30枚ちょうど・同名最大3枚で、トークン・カスタム・
 * 未知カードは不可。オンラインでも両者が同じ条件で組んだデッキ同士になる。
 */
function validateDraftDeckIds(ids) {
    if (ids.length !== 30)
        return "2ピックデッキは30枚ちょうどにしてください";
    const counts = new Map();
    for (const id of ids) {
        const c = cards_1.CARDS[id];
        if (!c || c.token || c.custom)
            return "使えないカードが含まれています";
        counts.set(id, (counts.get(id) ?? 0) + 1);
        if ((counts.get(id) ?? 0) > 3)
            return "同じカードは最大3枚までです";
    }
    return null;
}
function newPlayer(name, deckType, deckLabel) {
    return {
        name, deckType, deckLabel, deck: [], hand: [], front: [], back: [], discard: [],
        energy: 1, bases: [3, 3], hq: 10, turnCount: 0, converted: false,
        attackStarted: false, baseDeclared: 0, counterSourceIdx: null,
        counterGuaranteed: false, mulliganDone: false, counterBoosted: false,
    };
}
function createGame(names, deckTypes, deckLabels, deckIds, rng = Math.random, customCards) {
    const s = {
        players: [newPlayer(names[0], deckTypes[0], deckLabels[0]), newPlayer(names[1], deckTypes[1], deckLabels[1])],
        firstPlayer: rng() < 0.5 ? 0 : 1, current: 0, turnNumber: 1,
        phase: "mulligan", pending: null, forcedSecondAttack: null,
        winner: null, winReason: null,
        log: [], uidCounter: 0, lastEvent: "", logSeq: 0,
        customCards: customCards?.length
            ? Object.fromEntries(customCards.map((c) => [c.id, c]))
            : undefined,
    };
    s.current = s.firstPlayer;
    for (let p = 0; p < 2; p++) {
        const pl = s.players[p];
        pl.deck = shuffle((deckIds[p] ?? []).map((id) => ({ uid: ++s.uidCounter, id })), rng);
        drawCards(s, p, 3);
    }
    log(s, `バトル開始。先攻は${s.players[s.firstPlayer]?.name}。手札の引き直し（マリガン）をしてください`, "turn");
    log(s, `${names[0]}：${deckLabels[0]}（${deckIds[0]?.length ?? 0}枚）／${names[1]}：${deckLabels[1]}（${deckIds[1]?.length ?? 0}枚）`);
    return s;
}
function drawCards(s, p, n) {
    const pl = s.players[p];
    let drawn = 0;
    for (let i = 0; i < n; i++) {
        const card = pl.deck.pop();
        if (!card) {
            if (s.phase !== "over") {
                s.phase = "over";
                s.winner = 1 - p;
                s.winReason = "deck";
                s.pending = null;
                s.forcedSecondAttack = null;
                log(s, `${pl.name}はデッキを引けなかったため敗北。${s.players[1 - p]?.name}の勝利！`, "struct");
            }
            break;
        }
        pl.hand.push(card);
        drawn++;
    }
    return drawn;
}
function cleanupDead(s, causes) {
    for (let p = 0; p < 2; p++) {
        const pl = s.players[p];
        for (const row of ["front", "back"]) {
            pl[row] = pl[row].filter((u) => {
                if (u.hp <= 0) {
                    if (!u.token)
                        pl.discard.push({ uid: u.uid, id: u.id });
                    const cause = causes.get(u.uid);
                    log(s, `「${cardName(u.id, s)}」（${pl.name}）は${cause ? `${cause}で` : ""}破壊された${u.token ? "（トークンは消滅）" : ""}`, cause?.startsWith("呪文") ? "spelldeath" : "death", { toUids: [u.uid], cardId: u.id });
                    return false;
                }
                return true;
            });
        }
    }
}
function startTurn(s, p) {
    const pl = s.players[p];
    s.current = p;
    s.forcedSecondAttack = null;
    pl.turnCount++;
    pl.converted = false;
    pl.attackStarted = false;
    pl.baseDeclared = 0;
    pl.counterSourceIdx = null;
    // 決戦状態の迎撃3は、相手の砦2つがターン開始時点で壊れている場合のみ。
    // このターン中に砦を壊した場合は迎撃1のままで、次のターンから3になる。
    pl.counterBoosted = bothBasesDown(s.players[1 - p]);
    if (pl.back.length) {
        log(s, `${pl.name}：進軍――後衛のユニット（${pl.back.map((u) => `「${cardName(u.id, s)}」`).join("、")}）が前衛へ移動した`, "turn", { toUids: pl.back.map((u) => u.uid) });
        pl.front = pl.front.concat(pl.back);
        pl.back = [];
    }
    for (const u of pl.front)
        u.attacksUsed = 0;
    for (const u of pl.front.concat(pl.back)) {
        if (u.cantAttackTurn && u.cantAttackTurn < pl.turnCount)
            u.cantAttackTurn = 0;
    }
    for (const q of [0, 1])
        for (const u of s.players[q].front)
            u.guarded = false;
    const gain = energyIncome(s);
    gainEnergy(pl, gain);
    const isFirstTurn = s.firstPlayer === p && pl.turnCount === 1;
    if (!isFirstTurn)
        drawCards(s, p, 1);
    if (s.phase === "over")
        return;
    log(s, `${pl.name}のターン（${pl.turnCount}ターン目）― 進軍フェイズ（マナ収入+${gain}${gain === 4 ? `・${battleStateLabel(s)}` : ""} → ${pl.energy}${isFirstTurn ? "／先攻1ターン目はドローなし" : "／1枚ドロー"}）→ メインフェイズ`, "turn");
}
function nextTurn(s) {
    const next = 1 - s.current;
    if (next === s.firstPlayer)
        s.turnNumber++;
    startTurn(s, next);
}
function spellTargetUids(s, p, spellId) {
    const me = s.players[p];
    const op = s.players[1 - p];
    const all = (pl) => pl.front.concat(pl.back).map((u) => u.uid);
    switch (spellEffectId(s, spellId)) {
        case "hono-no-ya": return { needsTarget: true, multi: 1, uids: op.front.map((u) => u.uid) };
        case "raigeki": return { needsTarget: true, multi: 1, uids: all(me).concat(all(op)) };
        case "udon": return { needsTarget: true, multi: 2, uids: all(me) };
        case "soukan-no-kaze": return { needsTarget: true, multi: 1, uids: all(op) };
        case "reito-ice": return { needsTarget: true, multi: 1, uids: all(op) };
        default: return { needsTarget: false, multi: 0, uids: [] };
    }
}
function canPlayReason(s, p, card) {
    const pl = s.players[p];
    const op = s.players[1 - p];
    const c = defOf(s, card.id);
    if (!c)
        return "不明なカードです";
    if (s.phase === "over")
        return "バトルは終了しています";
    if (forcedSecondAttackOf(s)?.player === p) {
        return "【連撃】でもう一度アタックしてください";
    }
    if (c.type === "unit") {
        if (pl.attackStarted)
            return "アタックフェイズ中は召喚できません";
        if (pl.energy < c.cost)
            return `マナが足りません（必要${c.cost}／現在${pl.energy}）`;
        return null;
    }
    const eff = effectiveCost(s, p, card.id);
    if (pl.energy < eff)
        return `マナが足りません（必要${eff}${eff < c.cost ? `・基本${c.cost}から軽減` : ""}／現在${pl.energy}）`;
    if (spellEffectId(s, card.id) === "goyoku-na-shukuen" && op.bases.every((b) => b > 0))
        return "相手の砦がまだ1つも破壊されていません";
    if ((spellEffectId(s, card.id) === "hono-no-ya" || spellEffectId(s, card.id) === "dragon-breath") && op.front.length === 0)
        return "相手の前衛にユニットがいません";
    if (spellEffectId(s, card.id) === "kaen-hosha" && op.front.length === 0 && !op.back.some((u) => u.hp <= 1))
        return "相手の前衛にユニットがおらず、後衛にもLP1以下のユニットがいません";
    const t = spellTargetUids(s, p, card.id);
    if (t.needsTarget && t.uids.length === 0)
        return "対象にできるユニットがいません";
    if (spellEffectId(s, card.id) === "shuen" && op.front.length + op.back.length === 0)
        return "相手にユニットがいません";
    return null;
}
function castSpell(s, p, card, targetUids) {
    const pl = s.players[p];
    const op = s.players[1 - p];
    const c = defOf(s, card.id);
    const reason = canPlayReason(s, p, card);
    if (reason)
        return reason;
    const t = spellTargetUids(s, p, card.id);
    if (t.needsTarget) {
        if (targetUids.length === 0 || targetUids.length > t.multi)
            return "対象を選んでください";
        if (new Set(targetUids).size !== targetUids.length)
            return "対象が重複しています";
        for (const uid of targetUids)
            if (!t.uids.includes(uid))
                return "そのユニットは対象にできません";
    }
    const targets = targetUids.map((uid) => findUnit(s, uid)?.unit).filter((u) => !!u);
    const target = targets[0];
    const paid = effectiveCost(s, p, card.id);
    pl.energy -= paid;
    pl.hand = pl.hand.filter((x) => x.uid !== card.uid);
    pl.discard.push(card);
    const targetDesc = targets.length ? targets.map((u) => `「${cardName(u.id, s)}」`).join("、") : "";
    log(s, `${pl.name}：呪文「${c.name}」を発動${targetDesc ? ` → ${targetDesc}` : ""}（マナ-${paid}${paid < c.cost ? `・基本${c.cost}から軽減` : ""}）`, "spell", { toUids: targets.map((u) => u.uid), cardId: card.id });
    const causes = new Map();
    const cause = `呪文「${c.name}」`;
    switch (spellEffectId(s, card.id)) {
        case "hono-no-ya":
            if (target) {
                target.hp -= 1;
                causes.set(target.uid, cause);
            }
            drawCards(s, p, 1);
            log(s, `「${target ? cardName(target.id, s) : ""}」に1ダメージ（残りLP${Math.max(target?.hp ?? 0, 0)}）を与え、1枚ドロー`, "spell", { toUids: target ? [target.uid] : [] });
            break;
        case "goyoku-na-shukuen": {
            const drawn = drawCards(s, p, 2);
            log(s, `${drawn}枚ドローした（手札${pl.hand.length}枚）`, "spell");
            break;
        }
        case "raigeki":
            if (target) {
                target.hp -= 3;
                causes.set(target.uid, cause);
            }
            log(s, `「${target ? cardName(target.id, s) : ""}」に3ダメージ（残りLP${Math.max(target?.hp ?? 0, 0)}）`, "spell", { toUids: target ? [target.uid] : [] });
            break;
        case "kaen-hosha": {
            const backVictims = op.back.filter((u) => u.hp <= 1);
            for (const u of op.front) {
                u.hp -= 1;
                causes.set(u.uid, cause);
            }
            for (const u of backVictims) {
                u.hp = 0;
                causes.set(u.uid, cause);
            }
            log(s, `相手の前衛すべてに1ダメージ${backVictims.length ? `／後衛のLP1以下（${backVictims.map((u) => `「${cardName(u.id, s)}」`).join("、")}）を破壊` : ""}`, "spell", { toUids: op.front.concat(backVictims).map((u) => u.uid) });
            break;
        }
        case "dragon-breath":
            for (const u of op.front) {
                u.hp -= 3;
                causes.set(u.uid, cause);
            }
            log(s, `相手の前衛すべてに3ダメージ（後衛には当たらない）`, "spell", { toUids: op.front.map((u) => u.uid) });
            break;
        case "soukan-no-kaze": {
            if (!target)
                break;
            const row = op.front.some((u) => u.uid === target.uid) ? "前衛" : "後衛";
            op.front = op.front.filter((u) => u.uid !== target.uid);
            op.back = op.back.filter((u) => u.uid !== target.uid);
            if (target.token) {
                log(s, `相手の${row}「${cardName(target.id, s)}」（トークン）を手札に戻そうとしたが、トークンは消滅した`, "spell");
            }
            else {
                op.hand.push({ uid: target.uid, id: target.id });
                const cost = defOf(s, target.id)?.cost ?? 0;
                if (cost >= 6) {
                    const before = op.energy;
                    gainEnergy(op, 3);
                    log(s, `相手の${row}「${cardName(target.id, s)}」（コスト${cost}）を手札に戻し、補償として${op.name}はマナ+${op.energy - before}（現在${op.energy}）`, "spell");
                }
                else {
                    log(s, `相手の${row}「${cardName(target.id, s)}」（コスト${cost}）を手札に戻した（5コスト以下のため補償なし）`, "spell");
                }
            }
            break;
        }
        case "reito-ice":
            for (const u of targets)
                u.cantAttackTurn = op.turnCount + 1;
            op.counterGuaranteed = true;
            drawCards(s, p, 1);
            log(s, `${targetDesc}は次の相手ターンにアタックできない（ガードは可能）。迎撃保証：${op.name}の迎撃フェイズに、アタックの有無に関わらず迎撃が1回発生する。1枚ドロー`, "spell");
            break;
        case "udon": {
            if (!targets.length)
                break;
            const each = targets.length === 1 ? 2 : 1;
            const parts = [];
            for (const u of targets) {
                const heal = Math.min(each, u.maxHp - u.hp);
                u.hp += heal;
                parts.push(`「${cardName(u.id, s)}」を${heal}回復（LP${u.hp}）`);
            }
            drawCards(s, p, 1);
            log(s, `${parts.join("／")}。1枚ドロー`, "heal", { toUids: targets.map((u) => u.uid) });
            break;
        }
        case "koyosei-no-mure":
            const tokenUids = [];
            for (let i = 0; i < 4; i++) {
                const token = { uid: ++s.uidCounter, id: "koyosei-token", atk: 1, hp: 1, maxHp: 1, attacksUsed: 0, guarded: false, token: true };
                tokenUids.push(token.uid);
                pl.front.push(token);
            }
            log(s, `AP1/LP1の小妖精トークン4体を前衛に出した（奇襲：そのターンからユニットにのみアタックでき、砦・城にはアタックできない。ガードはできない）`, "spell", { toUids: tokenUids });
            break;
        case "shuen": {
            const victims = op.front.concat(op.back);
            for (const u of victims) {
                u.hp = 0;
                causes.set(u.uid, cause);
            }
            const before = pl.energy;
            gainEnergy(pl, Math.min(cards_1.SHUEN_MANA_RECOVERY_MAX, victims.length));
            log(s, `相手のユニット${victims.length}体をすべて破壊し、マナを${pl.energy - before}回復（現在${pl.energy}）`, "spell", { toUids: victims.map((u) => u.uid) });
            break;
        }
        default:
            log(s, `「${c.name}」の効果は発動しなかった`, "spell");
    }
    cleanupDead(s, causes);
    return null;
}
function resolveAttackDamage(s, p, attacker, target, guard) {
    const pl = s.players[p];
    const op = s.players[1 - p];
    const causes = new Map();
    if (guard) {
        guard.guarded = true;
        log(s, `${op.name}：「${cardName(guard.id, s)}」がガードして割り込んだ（本来の対象は無傷${target.kind === "hq" && isFinalShowdown(s) ? "。最終決戦状態の城ダメージ+1はガードしたユニットには乗りません" : ""}）`, "guard", { fromUid: attacker.uid, toUids: [guard.uid] });
        guard.hp -= attacker.atk;
        attacker.hp -= guard.atk;
        causes.set(guard.uid, `「${cardName(attacker.id, s)}」のアタック（ガード）`);
        causes.set(attacker.uid, `「${cardName(guard.id, s)}」のガードによるダメージ`);
        log(s, `「${cardName(guard.id, s)}」に${attacker.atk}ダメージ（残りLP${Math.max(guard.hp, 0)}）／「${cardName(attacker.id, s)}」にガードしたユニットから${guard.atk}ダメージ（残りLP${Math.max(attacker.hp, 0)}）`, "guard", { toUids: [guard.uid, attacker.uid] });
        cleanupDead(s, causes);
        return;
    }
    if (target.kind === "unit") {
        const found = findUnit(s, target.uid);
        if (!found)
            return;
        const u = found.unit;
        u.hp -= attacker.atk;
        attacker.hp -= u.atk;
        causes.set(u.uid, `「${cardName(attacker.id, s)}」のアタック`);
        causes.set(attacker.uid, `「${cardName(u.id, s)}」からのダメージ`);
        log(s, `「${cardName(u.id, s)}」に${attacker.atk}ダメージ（残りLP${Math.max(u.hp, 0)}）／「${cardName(attacker.id, s)}」にアタック対象のユニットから${u.atk}ダメージ（残りLP${Math.max(attacker.hp, 0)}）`, "attack", { toUids: [u.uid, attacker.uid] });
        cleanupDead(s, causes);
    }
    else if (target.kind === "base") {
        const wasAccelerated = isAccelerated(s);
        const wasFinalShowdown = isFinalShowdown(s);
        const idx = target.idx;
        op.bases[idx] = (op.bases[idx] ?? 0) - attacker.atk;
        log(s, `「${cardName(attacker.id, s)}」が${op.name}の砦${idx + 1}に${attacker.atk}ダメージ（残り耐久${Math.max(op.bases[idx] ?? 0, 0)}）`, "struct", { fromUid: attacker.uid, toStruct: `${1 - p}-${idx}` });
        if ((op.bases[idx] ?? 0) <= 0) {
            log(s, `${op.name}の砦${idx + 1}が破壊された！（「${cardName(attacker.id, s)}」のアタック）`, "struct");
            if (!wasFinalShowdown && isFinalShowdown(s)) {
                log(s, `最終決戦状態！両者とも砦が2つとも破壊されたため、以降は城へのアタックのダメージが+1されます（AP+1。ガードされた場合はガードしたユニットへのダメージに+1は乗りません）。マナ収入は決戦状態のまま両者+4です`, "struct");
            }
            else if (!wasAccelerated && isAccelerated(s)) {
                log(s, `決戦状態！砦が2つとも破壊されたため、以降は両プレイヤーとも毎ターンのマナ収入が+4になります。砦を失った側の迎撃は、次のターンから対象を問わず3ダメージになります（このターンは城へのアタック宣言がなければ1ダメージ）`, "struct");
            }
            s.pending = { kind: "bonus", player: p, which: idx + 1 };
            log(s, `${pl.name}は戦利品を選んでください`, "struct");
        }
    }
    else {
        const finalShowdown = isFinalShowdown(s);
        const dmg = castleAttackDamage(s, attacker);
        op.hq -= dmg;
        log(s, `「${cardName(attacker.id, s)}」が${op.name}の城に${dmg}ダメージ（残り耐久${Math.max(op.hq, 0)}）${finalShowdown ? `（最終決戦状態のためAP${attacker.atk}+1）` : ""}`, "struct", { fromUid: attacker.uid, toStruct: `${1 - p}-2` });
        if (op.hq <= 0) {
            s.phase = "over";
            s.winner = p;
            s.winReason = "castle";
            s.pending = null;
            s.forcedSecondAttack = null;
            log(s, `${op.name}の城が破壊された！${pl.name}の勝利！`, "struct");
        }
    }
}
/**
 * 【連撃】の2回目を予約する。決戦状態・最終決戦状態で決戦の覇竜が
 * 1回目アタックを終え、まだ前衛に生き残っている場合だけ。
 * 1回目のアタックで砦が壊れて決戦状態に入った場合も対象になる。
 * 砦破壊の戦利品（pending bonus）が割り込む場合は、予約だけして
 * 戦利品の選択が終わってから案内を出す。
 */
function queueForcedSecondAttack(s, p, attacker) {
    if (s.phase === "over") {
        s.forcedSecondAttack = null;
        return;
    }
    if (attacker.attacksUsed !== 1)
        return;
    if (!hasDecisiveOnlyDoubleAttack(s, attacker))
        return;
    if (!isAccelerated(s))
        return;
    const alive = s.players[p]?.front.some((u) => u.uid === attacker.uid && u.hp > 0);
    if (!alive)
        return;
    s.forcedSecondAttack = { player: p, uid: attacker.uid };
    if (!s.pending) {
        log(s, `【連撃】「${cardName(attacker.id, s)}」はもう一度アタックする。対象を選んでください`, "attack", { fromUid: attacker.uid });
    }
}
/**
 * 決戦の覇竜の召喚時効果：自分の前方の砦か城に自傷ダメージを与える。
 * 砦の耐久を超えた分のダメージは後ろの砦・城へは入らず消滅する。
 * 自分の砦が壊れた場合は、通常の砦破壊と同じく相手が戦利品を得る
 * （pending bonus を相手へ渡す）。城が落ちたら敗北。
 */
function resolveSelfDamage(s, p, uid, idx, dmg) {
    const pl = s.players[p];
    const op = s.players[1 - p];
    const unit = findUnit(s, uid)?.unit;
    const name = unit ? cardName(unit.id, s) : "決戦の覇竜";
    if (idx === 2) {
        pl.hq -= dmg;
        log(s, `「${name}」が${pl.name}の城に${dmg}ダメージ（残り耐久${Math.max(pl.hq, 0)}）（召喚時効果・自傷）`, "struct", { fromUid: uid, toStruct: `${p}-2` });
        if (pl.hq <= 0) {
            s.phase = "over";
            s.winner = 1 - p;
            s.winReason = "selfCastle";
            s.pending = null;
            s.forcedSecondAttack = null;
            log(s, `${pl.name}の城が破壊された！（「${name}」の召喚時効果）${op.name}の勝利！`, "struct");
        }
        return null;
    }
    if (idx !== frontBaseIndex(pl))
        return "自傷先は自分の前方の砦か城から選んでください";
    const wasAccelerated = isAccelerated(s);
    const wasFinalShowdown = isFinalShowdown(s);
    pl.bases[idx] = (pl.bases[idx] ?? 0) - dmg;
    log(s, `「${name}」が${pl.name}の砦${idx + 1}に${dmg}ダメージ（残り耐久${Math.max(pl.bases[idx] ?? 0, 0)}）（召喚時効果・自傷。余ったダメージは後ろへ入らず消滅します）`, "struct", { fromUid: uid, toStruct: `${p}-${idx}` });
    if ((pl.bases[idx] ?? 0) <= 0) {
        log(s, `${pl.name}の砦${idx + 1}が破壊された！（「${name}」の召喚時効果。相手は戦利品を得ます）`, "struct");
        if (!wasFinalShowdown && isFinalShowdown(s)) {
            log(s, `最終決戦状態！両者とも砦が2つとも破壊されたため、以降は城へのアタックのダメージが+1されます（AP+1。ガードされた場合はガードしたユニットへのダメージに+1は乗りません）。マナ収入は決戦状態のまま両者+4です`, "struct");
        }
        else if (!wasAccelerated && isAccelerated(s)) {
            log(s, `決戦状態！砦が2つとも破壊されたため、以降は両プレイヤーとも毎ターンのマナ収入が+4になります。砦を失った側の迎撃は、次のターンから対象を問わず3ダメージになります（このターンは城へのアタック宣言がなければ1ダメージ）`, "struct");
        }
        s.pending = { kind: "bonus", player: 1 - p, which: idx + 1 };
        log(s, `${op.name}は戦利品を選んでください`, "struct");
    }
    return null;
}
function beginCounter(s) {
    const p = s.current;
    const pl = s.players[p];
    const op = s.players[1 - p];
    const guaranteed = pl.counterGuaranteed;
    pl.counterGuaranteed = false;
    if (pl.baseDeclared === 0 && !guaranteed) {
        nextTurn(s);
        return;
    }
    // 迎撃3になるのは、城へのアタック宣言があったターンか、
    // 決戦状態で迎えるターン（ターン開始時点で守る側の砦2つが破壊済み）。
    // ユニットへのアタックだけのターンでも3になる。
    const dmg = pl.baseDeclared >= 3 || pl.counterBoosted ? 3 : 1;
    const sourceIdx = dmg === 3 ? 2 : (pl.counterSourceIdx ?? (op.bases[0] > 0 ? 0 : 1));
    const sourceName = sourceIdx === 2 ? "城" : `砦${sourceIdx + 1}`;
    if (pl.front.length === 0) {
        log(s, `迎撃：アタック側の前衛がいないため発生しない`, "counter");
        nextTurn(s);
        return;
    }
    log(s, `${op.name}の${sourceName}から迎撃が発生（${dmg}ダメージ）${guaranteed && pl.baseDeclared === 0 ? "（迎撃保証）" : ""}。対象を選んでください`, "counter");
    s.pending = { kind: "counterTarget", chooser: 1 - p, dmg, sourceIdx };
}
function applyCounterDamage(s, victim, dmg, sourceIdx, guarded) {
    const sourceName = sourceIdx === 2 ? "城" : `砦${sourceIdx + 1}`;
    victim.hp -= dmg;
    log(s, `「${cardName(victim.id, s)}」に${sourceName}の迎撃${dmg}ダメージ（残りLP${Math.max(victim.hp, 0)}）`, "counter", { toUids: [victim.uid], fromStruct: `${1 - s.current}-${sourceIdx}` });
    const causes = new Map();
    causes.set(victim.uid, `${sourceName}の迎撃${guarded ? "（ガード）" : ""}`);
    cleanupDead(s, causes);
    s.pending = null;
    if (s.phase !== "over")
        nextTurn(s);
}
/**
 * 相手の離脱による不戦勝を確定する（オンライン対戦のみ）。
 * 離脱していた側ではなく、請求した側（claimant）の勝利として記録する。
 */
function applyDisconnectWin(s, claimant) {
    if (s.phase === "over")
        return "バトルは終了しています";
    const loser = s.players[1 - claimant];
    const winner = s.players[claimant];
    s.phase = "over";
    s.winner = claimant;
    s.winReason = "disconnect";
    s.pending = null;
    s.forcedSecondAttack = null;
    log(s, `${loser.name}の接続が確認できないため、${winner.name}の不戦勝！${winner.name}の勝利！`, "struct");
    return null;
}
/** アクションを適用する。成功なら null、失敗なら理由文字列（状態は変更しない想定で検証を先に行う） */
function applyAction(s, p, action, rng = Math.random) {
    if (s.phase === "over")
        return "バトルは終了しています";
    const pl = s.players[p];
    const op = s.players[1 - p];
    if (action.type === "forfeit") {
        s.phase = "over";
        s.winner = 1 - p;
        s.winReason = "forfeit";
        s.pending = null;
        s.forcedSecondAttack = null;
        log(s, `${pl.name}が投了した。${op.name}の勝利！`, "struct");
        return null;
    }
    if (s.phase === "mulligan") {
        if (action.type !== "mulligan")
            return "マリガンを先に済ませてください";
        if (pl.mulliganDone)
            return "マリガンは済んでいます";
        const returned = pl.hand.filter((c) => action.uids.includes(c.uid));
        if (returned.length !== action.uids.length)
            return "手札にないカードが選ばれています";
        pl.hand = pl.hand.filter((c) => !action.uids.includes(c.uid));
        drawCards(s, p, returned.length);
        pl.deck = shuffle(pl.deck.concat(returned), rng);
        pl.mulliganDone = true;
        log(s, returned.length ? `${pl.name}：マリガンで${returned.length}枚引き直した` : `${pl.name}：手札を引き直さなかった`);
        if (s.players[0].mulliganDone && s.players[1].mulliganDone && s.phase !== "over") {
            s.phase = "main";
            startTurn(s, s.firstPlayer);
        }
        return null;
    }
    // pending の解決
    if (s.pending) {
        const pend = s.pending;
        if (pend.kind === "guard") {
            if (action.type !== "guard" || p !== pend.defender)
                return "相手のガード判断を待っています";
            const attacker = findUnit(s, pend.attackerUid)?.unit;
            if (!attacker) {
                s.pending = null;
                return null;
            }
            let guard = null;
            if (action.uid !== null) {
                guard = eligibleGuards(s, p, pend.target.kind === "unit" ? pend.target.uid : null)
                    .find((u) => u.uid === action.uid) ?? null;
                if (!guard)
                    return "そのユニットではガードできません";
            }
            else {
                log(s, `${pl.name}：ガードしなかった`, "guard");
            }
            s.pending = null;
            resolveAttackDamage(s, 1 - p, attacker, pend.target, guard);
            queueForcedSecondAttack(s, 1 - p, attacker);
            return null;
        }
        if (pend.kind === "bonus") {
            if (action.type !== "bonus" || p !== pend.player)
                return "戦利品の選択を待っています";
            const valid = pend.which === 1 ? ["e1", "d1"] : ["e2", "d2", "e1d1"];
            if (!valid.includes(action.choice))
                return "戦利品の選択肢が不正です";
            s.pending = null;
            let text = "";
            if (action.choice === "e1") {
                gainEnergy(pl, 1);
                text = `マナ+1（現在${pl.energy}）`;
            }
            else if (action.choice === "d1") {
                drawCards(s, p, 1);
                text = "1枚ドロー";
            }
            else if (action.choice === "e2") {
                gainEnergy(pl, 2);
                text = `マナ+2（現在${pl.energy}）`;
            }
            else if (action.choice === "d2") {
                drawCards(s, p, 2);
                text = "2枚ドロー";
            }
            else {
                gainEnergy(pl, 1);
                drawCards(s, p, 1);
                text = `マナ+1と1枚ドロー（現在マナ${pl.energy}）`;
            }
            log(s, `${pl.name}：砦${pend.which}の戦利品で${text}`, "struct");
            const forced = forcedSecondAttackOf(s);
            if (forced) {
                log(s, `【連撃】「${cardName(forced.unit.id, s)}」はもう一度アタックする。対象を選んでください`, "attack", { fromUid: forced.unit.uid });
            }
            return null;
        }
        if (pend.kind === "selfDamage") {
            if (action.type !== "selfDamage" || p !== pend.player)
                return "自傷先の選択を待っています";
            const err = resolveSelfDamage(s, p, pend.uid, action.idx, pend.dmg);
            if (err)
                return err;
            // 自傷で砦が壊れた場合は resolveSelfDamage が相手への戦利品
            // （pending bonus）をセットするので、それを消さない。
            if (s.pending?.kind === "selfDamage")
                s.pending = null;
            return null;
        }
        if (pend.kind === "counterTarget") {
            if (action.type !== "counterTarget" || p !== pend.chooser)
                return "迎撃の対象選択を待っています";
            const attackerSide = 1 - p;
            const target = s.players[attackerSide].front.find((u) => u.uid === action.uid);
            if (!target)
                return "迎撃の対象はアタック側の前衛から選んでください";
            const sourceName = pend.sourceIdx === 2 ? "城" : `砦${pend.sourceIdx + 1}`;
            log(s, `${pl.name}：${sourceName}の迎撃で「${cardName(target.id, s)}」を狙う（${pend.dmg}ダメージ）`, "counter", { toUids: [target.uid], fromStruct: `${p}-${pend.sourceIdx}` });
            if (eligibleGuards(s, attackerSide, target.uid).length > 0) {
                s.pending = { kind: "counterGuard", player: attackerSide, targetUid: target.uid, dmg: pend.dmg, sourceIdx: pend.sourceIdx };
            }
            else {
                applyCounterDamage(s, target, pend.dmg, pend.sourceIdx, false);
            }
            return null;
        }
        if (pend.kind === "counterGuard") {
            if (action.type !== "guard" || p !== pend.player)
                return "迎撃のガード判断を待っています";
            const target = findUnit(s, pend.targetUid)?.unit;
            if (!target) {
                s.pending = null;
                nextTurn(s);
                return null;
            }
            let guard = null;
            if (action.uid !== null) {
                guard = eligibleGuards(s, p, pend.targetUid).find((u) => u.uid === action.uid) ?? null;
                if (!guard)
                    return "そのユニットではガードできません";
                guard.guarded = true;
                log(s, `${pl.name}：「${cardName(guard.id, s)}」が迎撃をガードした（本来の対象「${cardName(target.id, s)}」は無傷）`, "guard", { toUids: [guard.uid], fromStruct: `${1 - p}-${pend.sourceIdx}` });
            }
            else {
                log(s, `${pl.name}：迎撃をガードしなかった`, "guard");
            }
            applyCounterDamage(s, guard ?? target, pend.dmg, pend.sourceIdx, !!guard);
            return null;
        }
    }
    // 【連撃】の2回目待ちでは、同じユニットのアタック以外はできない
    // （呪文・他のユニットのアタック・ターン終了も不可。投了は上で許可）。
    const forced = forcedSecondAttackOf(s);
    if (s.forcedSecondAttack && !forced)
        s.forcedSecondAttack = null;
    if (forced) {
        if (p !== forced.player)
            return "相手の【連撃】の2回目アタックを待っています";
        if (action.type !== "attack" || action.uid !== forced.unit.uid) {
            return `【連撃】「${cardName(forced.unit.id, s)}」でもう一度アタックしてください`;
        }
    }
    if (p !== s.current)
        return "相手のターンです";
    switch (action.type) {
        case "summon": {
            const card = pl.hand.find((c) => c.uid === action.uid);
            if (!card)
                return "手札にそのカードがありません";
            const c = defOf(s, card.id);
            if (!c || c.type !== "unit")
                return "ユニットではありません";
            const reason = canPlayReason(s, p, card);
            if (reason)
                return reason;
            pl.energy -= c.cost;
            pl.hand = pl.hand.filter((x) => x.uid !== card.uid);
            const unit = {
                uid: card.uid, id: card.id, atk: c.atk ?? 0, hp: c.hp ?? 1, maxHp: c.hp ?? 1,
                attacksUsed: 0, guarded: false, doubleAttack: !!c.doubleAttack,
            };
            if (c.haste)
                pl.front.push(unit);
            else
                pl.back.push(unit);
            log(s, `${pl.name}：「${c.name}」を${c.haste ? "前衛に召喚（速攻：そのターンからアタックできる）" : "後衛に召喚"}（AP${c.atk}/LP${c.hp}${c.doubleAttackDecisiveOnly ? "・連撃（決戦状態・最終決戦状態のとき）" : c.doubleAttack ? "・連撃" : ""}）`, "summon", { toUids: [card.uid], cardId: card.id });
            if (c.summonSelfDamage) {
                s.pending = { kind: "selfDamage", player: p, uid: card.uid, dmg: c.summonSelfDamage };
                log(s, `「${c.name}」の召喚時効果：${pl.name}は自分の前方の砦か城を選んで${c.summonSelfDamage}ダメージを与えてください（砦が壊れた場合、相手は戦利品を得ます）`, "struct");
            }
            return null;
        }
        case "cast": {
            const card = pl.hand.find((c) => c.uid === action.uid);
            if (!card)
                return "手札にそのカードがありません";
            if (defOf(s, card.id)?.type !== "spell")
                return "呪文ではありません";
            return castSpell(s, p, card, action.targets);
        }
        case "convert": {
            const card = pl.hand.find((c) => c.uid === action.uid);
            if (!card)
                return "手札にそのカードがありません";
            if (pl.converted)
                return "錬成は1ターンに1回までです";
            if (pl.attackStarted)
                return "アタックフェイズ中は錬成できません";
            if (s.firstPlayer === p && pl.turnCount === 1)
                return "先攻1ターン目は錬成できません";
            pl.hand = pl.hand.filter((x) => x.uid !== card.uid);
            pl.discard.push(card);
            pl.converted = true;
            gainEnergy(pl, 1);
            log(s, `${pl.name}：「${cardName(card.id, s)}」を錬成してマナ+1（現在${pl.energy}）`);
            return null;
        }
        case "attack": {
            const attacker = pl.front.find((u) => u.uid === action.uid);
            if (!attacker)
                return "前衛のユニットを選んでください";
            if (attacker.atk <= 0)
                return "AP0のユニットはアタックできません";
            if (attacker.attacksUsed >= maxAttacks(s, attacker)) {
                return hasDecisiveOnlyDoubleAttack(s, attacker) && !isAccelerated(s)
                    ? "このユニットはアタック済みです（連撃は決戦状態・最終決戦状態のときだけ有効です）"
                    : "このユニットはアタック済みです";
            }
            if (cantAttackActive(s, attacker, p))
                return "冷凍アイスにより、このターンはアタックできません";
            const target = action.target;
            if (attacker.token && target.kind !== "unit")
                return "トークンは砦・城をアタックできません";
            if (target.kind === "unit") {
                if (!op.front.some((u) => u.uid === target.uid))
                    return "アタック対象は相手の前衛のユニットです";
            }
            else if (target.kind === "base") {
                if (target.idx !== 0 && target.idx !== 1)
                    return "砦の指定が不正です";
                if ((op.bases[target.idx] ?? 0) <= 0)
                    return "その砦はすでに破壊されています";
                if (target.idx === 1 && op.bases[0] > 0)
                    return "砦は手前から順にしかアタックできません";
            }
            else {
                if (!bothBasesDown(op))
                    return "城は両方の砦を破壊した後でないとアタックできません";
            }
            if (s.forcedSecondAttack?.player === p && s.forcedSecondAttack.uid === attacker.uid) {
                s.forcedSecondAttack = null;
            }
            if (!pl.attackStarted)
                log(s, `―― アタックフェイズ ――（ここからは召喚・錬成はできず、アタックと呪文だけです）`, "turn");
            pl.attackStarted = true;
            attacker.attacksUsed++;
            pl.baseDeclared = Math.max(pl.baseDeclared, 1);
            if (target.kind === "base" && pl.baseDeclared < 3)
                pl.counterSourceIdx = target.idx;
            if (target.kind === "hq") {
                pl.baseDeclared = 3;
                pl.counterSourceIdx = 2;
            }
            const targetDesc = target.kind === "unit"
                ? `「${cardName(findUnit(s, target.uid)?.unit.id ?? "", s)}」`
                : target.kind === "base" ? `砦${target.idx + 1}` : "城";
            log(s, `${pl.name}：「${cardName(attacker.id, s)}」（AP${attacker.atk}${attacker.attacksUsed >= 2 ? "・連撃2回目" : ""}）が${op.name}の${targetDesc}へアタック宣言${target.kind === "hq" && isFinalShowdown(s) ? `（最終決戦状態：通れば城に${castleAttackDamage(s, attacker)}ダメージ。ガードされれば+1は乗りません）` : ""}`, "attack", target.kind === "unit"
                ? { fromUid: attacker.uid, toUids: [target.uid] }
                : { fromUid: attacker.uid, toStruct: `${1 - p}-${target.kind === "base" ? target.idx : 2}` });
            const guards = eligibleGuards(s, 1 - p, target.kind === "unit" ? target.uid : null);
            if (guards.length > 0) {
                s.pending = { kind: "guard", defender: 1 - p, attackerUid: attacker.uid, target };
                log(s, `${op.name}はガードするかどうか選んでください`, "guard");
            }
            else {
                resolveAttackDamage(s, p, attacker, target, null);
                queueForcedSecondAttack(s, p, attacker);
            }
            return null;
        }
        case "endTurn": {
            log(s, `${pl.name}：ターン終了`, "turn");
            if (pl.baseDeclared > 0 || pl.counterGuaranteed) {
                log(s, `―― 迎撃フェイズ ――`, "counter");
            }
            beginCounter(s);
            return null;
        }
        default:
            return "今はその操作はできません";
    }
}
function viewFor(s, seat) {
    // 相手のデッキ名は見せない（開始演出・盤面・メニュー・バトルログの
    // どこにも出さない）。デッキ種別も名前が推測できるため一緒に伏せ、
    // 開始時のログ行「相手名：デッキ名（40枚）」からも名前を消す。
    const opp = s.players[1 - seat];
    const hideOppDeck = (text) => opp && opp.deckLabel
        ? text.split(`${opp.name}：${opp.deckLabel}`).join(opp.name)
        : text;
    const players = s.players.map((pl, i) => {
        const { deck, hand, ...rest } = pl;
        return {
            ...rest,
            ...(i === seat ? {} : { deckType: "", deckLabel: "" }),
            front: pl.front.map((u) => ({ ...u })),
            back: pl.back.map((u) => ({ ...u })),
            discard: pl.discard.map((c) => ({ ...c })),
            bases: [...pl.bases],
            hand: i === seat ? hand.map((c) => ({ ...c })) : [],
            handCount: hand.length,
            deckCount: deck.length,
        };
    });
    return {
        ...s, players,
        // 通信・描画を軽くするため、返すログは直近160行まで
        // （状態内のログ自体は従来どおり上限300行で保持する）
        log: s.log.slice(-160).map((line) => ({ ...line, text: hideOppDeck(line.text) })),
        lastEvent: hideOppDeck(s.lastEvent),
        logSeq: s.logSeq ?? s.log.length,
        pending: s.pending ? { ...s.pending } : null,
    };
}
