"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DECK_TYPES = exports.DECK_RECIPES = exports.NORMAL_DECK = exports.CARDS = void 0;
exports.CARDS = {
    "mori-koyosei": {
        "name": "森の小妖精",
        "type": "unit",
        "cost": 1,
        "atk": 1,
        "hp": 1
    },
    "mori-shugohei": {
        "name": "森の守護兵",
        "type": "unit",
        "cost": 2,
        "atk": 1,
        "hp": 2
    },
    "naegi-seirei": {
        "name": "苗木の精霊",
        "type": "unit",
        "cost": 2,
        "atk": 0,
        "hp": 3
    },
    "totsugekihei": {
        "name": "突撃兵",
        "type": "unit",
        "cost": 2,
        "atk": 2,
        "hp": 1
    },
    "sekiheki-golem": {
        "name": "石壁ゴーレム",
        "type": "unit",
        "cost": 3,
        "atk": 0,
        "hp": 4
    },
    "tate-minarai": {
        "name": "盾の見習い騎士",
        "type": "unit",
        "cost": 3,
        "atk": 1,
        "hp": 3
    },
    "minarai-kenshi": {
        "name": "見習い剣士",
        "type": "unit",
        "cost": 3,
        "atk": 2,
        "hp": 2
    },
    "ono-senshi": {
        "name": "斧戦士",
        "type": "unit",
        "cost": 3,
        "atk": 3,
        "hp": 1
    },
    "jomon-shugozo": {
        "name": "城門の守護像",
        "type": "unit",
        "cost": 4,
        "atk": 0,
        "hp": 5
    },
    "otaate-kishi": {
        "name": "大盾騎士",
        "type": "unit",
        "cost": 4,
        "atk": 1,
        "hp": 4
    },
    "shugo-kishi": {
        "name": "守護騎士",
        "type": "unit",
        "cost": 4,
        "atk": 2,
        "hp": 3
    },
    "sokenshi": {
        "name": "双剣士",
        "type": "unit",
        "cost": 4,
        "atk": 3,
        "hp": 2
    },
    "kyosenshi": {
        "name": "狂戦士",
        "type": "unit",
        "cost": 4,
        "atk": 4,
        "hp": 1
    },
    "kekkai-kyoseki": {
        "name": "結界の巨石",
        "type": "unit",
        "cost": 5,
        "atk": 0,
        "hp": 6
    },
    "teppeki": {
        "name": "鉄壁の聖騎士",
        "type": "unit",
        "cost": 5,
        "atk": 1,
        "hp": 5
    },
    "treant": {
        "name": "樹人トレント",
        "type": "unit",
        "cost": 5,
        "atk": 2,
        "hp": 4
    },
    "jujin-senshi": {
        "name": "獣人戦士",
        "type": "unit",
        "cost": 5,
        "atk": 3,
        "hp": 3
    },
    "hono-majutsushi": {
        "name": "炎の魔術師",
        "type": "unit",
        "cost": 5,
        "atk": 4,
        "hp": 2
    },
    "yosai-golem": {
        "name": "要塞ゴーレム",
        "type": "unit",
        "cost": 6,
        "atk": 0,
        "hp": 7
    },
    "hakugin": {
        "name": "白銀の守護竜",
        "type": "unit",
        "cost": 6,
        "atk": 1,
        "hp": 6
    },
    "daichi-kyojin": {
        "name": "大地の巨人",
        "type": "unit",
        "cost": 6,
        "atk": 2,
        "hp": 5
    },
    "ogon": {
        "name": "黄金騎士団長",
        "type": "unit",
        "cost": 6,
        "atk": 3,
        "hp": 4
    },
    "kaminari-madoushi": {
        "name": "雷の魔導士",
        "type": "unit",
        "cost": 6,
        "atk": 4,
        "hp": 3
    },
    "sekaiju": {
        "name": "世界樹の守護者",
        "type": "unit",
        "cost": 7,
        "atk": 0,
        "hp": 8
    },
    "kodai-kame": {
        "name": "古代亀の守護神",
        "type": "unit",
        "cost": 7,
        "atk": 1,
        "hp": 7
    },
    "sangaku": {
        "name": "山岳巨人王",
        "type": "unit",
        "cost": 7,
        "atk": 2,
        "hp": 6
    },
    "seiryu": {
        "name": "聖竜",
        "type": "unit",
        "cost": 7,
        "atk": 3,
        "hp": 5
    },
    "eiyu-o": {
        "name": "英雄王",
        "type": "unit",
        "cost": 7,
        "atk": 4,
        "hp": 4
    },
    "enryu": {
        "name": "炎竜",
        "type": "unit",
        "cost": 7,
        "atk": 5,
        "hp": 3
    },
    "koduck": {
        "name": "コダック",
        "type": "unit",
        "cost": 3,
        "atk": 1,
        "hp": 3,
        "effect": "「頭が、いたい……」"
    },
    "yadon": {
        "name": "ヤドン",
        "type": "unit",
        "cost": 2,
        "atk": 1,
        "hp": 2
    },
    "mofumofu": {
        "name": "もふもふ獣",
        "type": "unit",
        "cost": 3,
        "atk": 2,
        "hp": 2
    },
    "yume-no-koju": {
        "name": "夢の子獣",
        "type": "unit",
        "cost": 1,
        "atk": 1,
        "hp": 1
    },
    "yami-mofu": {
        "name": "闇のもふもふ",
        "type": "unit",
        "cost": 2,
        "atk": 2,
        "hp": 1
    },
    "sora-kojudan": {
        "name": "空の子獣団",
        "type": "unit",
        "cost": 4,
        "atk": 3,
        "hp": 2
    },
    "nuigurumi": {
        "name": "ぬいぐるみ獣",
        "type": "unit",
        "cost": 3,
        "atk": 1,
        "hp": 3
    },
    "hoshikuzu-miko": {
        "name": "星屑の巫女",
        "type": "unit",
        "cost": 1,
        "atk": 1,
        "hp": 1
    },
    "kage-okami": {
        "name": "影狼",
        "type": "unit",
        "cost": 2,
        "atk": 2,
        "hp": 1
    },
    "jomon-eihei": {
        "name": "城門の衛兵",
        "type": "unit",
        "cost": 2,
        "atk": 1,
        "hp": 2
    },
    "kogen-yagyu": {
        "name": "高原の野牛",
        "type": "unit",
        "cost": 3,
        "atk": 2,
        "hp": 2
    },
    "iyashi-miko": {
        "name": "癒しの巫女",
        "type": "unit",
        "cost": 3,
        "atk": 1,
        "hp": 3
    },
    "ryu-kihei": {
        "name": "竜騎兵",
        "type": "unit",
        "cost": 4,
        "atk": 3,
        "hp": 2
    },
    "kodai-kyoryu": {
        "name": "古代の巨竜",
        "type": "unit",
        "cost": 8,
        "atk": 4,
        "hp": 5
    },
    "rengoku-daikenshi": {
        "name": "煉獄の大剣士",
        "type": "unit",
        "cost": 8,
        "atk": 6,
        "hp": 3
    },
    "seiso-ryukishicho": {
        "name": "星霜の竜騎士長",
        "type": "unit",
        "cost": 8,
        "atk": 5,
        "hp": 4
    },
    "suigyoku-kyozo": {
        "name": "翠玉の守護巨像",
        "type": "unit",
        "cost": 8,
        "atk": 3,
        "hp": 6
    },
    "reimei-no-tenshou-kishi": {
        "name": "黎明の覇竜",
        "type": "unit",
        "cost": 10,
        "atk": 5,
        "hp": 4,
        "effect": "連撃を持つ。（連撃：1ターンに2回までアタックできる。召喚は通常通り後衛で、次の自分のターンに前衛へ進んでからアタックする。ガードは通常通りされる）",
        "doubleAttack": true
    },
    "koyosei-token": {
        "name": "小妖精",
        "type": "unit",
        "cost": 0,
        "atk": 1,
        "hp": 1,
        "token": true,
        "effect": "奇襲を持つトークン。（奇襲：直接前衛に出て、そのターンからユニットにのみアタックできる。砦・城にはアタックできない。ガードはできない）"
    },
    "koyosei-no-mure": {
        "name": "小妖精の群れ",
        "type": "spell",
        "cost": 1,
        "effect": "AP1/LP1の「小妖精」トークン4体を前衛に出す。そのトークンは奇襲を持つ。（奇襲：直接前衛に出て、そのターンからユニットにのみアタックできる。砦・城にはアタックできない。ガードはできない）"
    },
    "goyoku-na-shukuen": {
        "name": "強欲な祝宴",
        "type": "spell",
        "cost": 1,
        "effect": "相手の砦が1つでも破壊されている場合にのみ発動できる。2枚ドローする"
    },
    "hono-no-ya": {
        "name": "炎の矢",
        "type": "spell",
        "cost": 2,
        "effect": "相手の前衛のユニット1体に1ダメージを与え、1枚ドローする"
    },
    "udon": {
        "name": "うどん",
        "type": "spell",
        "cost": 2,
        "effect": "味方ユニット1体のLPを2回復し、1枚ドローする"
    },
    "soukan-no-kaze": {
        "name": "送還の風",
        "type": "spell",
        "cost": 2,
        "effect": "相手の前衛・後衛を問わず、ユニット1体を手札に戻す。そのユニットが6コスト以上なら、相手のマナを3回復する（上限10）"
    },
    "geigeki-no-gorei": {
        "name": "迎撃の号令",
        "type": "spell",
        "cost": 2,
        "effect": "相手の前衛・後衛を問わず、ユニット最大2体を選ぶ。そのユニットは次の相手ターンにアタックできない。迎撃保証。（迎撃保証：相手の迎撃フェイズに、アタックの有無に関わらず迎撃が1回発生する。通常の迎撃と合わせて合計1回）"
    },
    "kaen-hosha": {
        "name": "火炎放射",
        "type": "spell",
        "cost": 4,
        "effect": "相手の前衛のユニットすべてに1ダメージ。相手の後衛のLP1以下のユニットすべてを破壊する"
    },
    "raigeki": {
        "name": "雷撃",
        "type": "spell",
        "cost": 4,
        "effect": "前衛・後衛を問わず、ユニット1体に3ダメージ"
    },
    "dragon-breath": {
        "name": "ドラゴンブレス",
        "type": "spell",
        "cost": 6,
        "effect": "相手の前衛のユニットすべてに3ダメージ。軽減：この呪文のコストは、相手の前衛・後衛を問わず、ユニット1体につき1軽減される。ただし最低1マナは払う"
    },
    "shuen": {
        "name": "終焉の光",
        "type": "spell",
        "cost": 9,
        "effect": "相手の前衛・後衛を問わず、すべてのユニットを破壊する。破壊したユニット1体につき、自分のマナを1回復する（上限10）"
    }
};
exports.NORMAL_DECK = ["hoshikuzu-miko", "mori-koyosei", "jomon-eihei", "kage-okami", "totsugekihei", "mori-shugohei", "sekiheki-golem", "tate-minarai", "koduck", "kogen-yagyu", "iyashi-miko", "minarai-kenshi", "ono-senshi", "jomon-shugozo", "otaate-kishi", "ryu-kihei", "shugo-kishi", "sokenshi", "kyosenshi", "teppeki", "treant", "jujin-senshi", "hono-majutsushi", "daichi-kyojin", "ogon", "kaminari-madoushi", "hakugin", "seiryu", "eiyu-o", "kodai-kyoryu", "hono-no-ya", "hono-no-ya", "raigeki", "raigeki", "kaen-hosha", "kaen-hosha", "dragon-breath", "shuen", "udon", "udon"];
exports.DECK_RECIPES = {
    "aggro": {
        "hoshikuzu-miko": 3,
        "mori-koyosei": 3,
        "totsugekihei": 3,
        "kage-okami": 3,
        "koyosei-no-mure": 2,
        "goyoku-na-shukuen": 2,
        "hono-no-ya": 3,
        "soukan-no-kaze": 2,
        "ono-senshi": 3,
        "minarai-kenshi": 1,
        "kogen-yagyu": 1,
        "kaen-hosha": 1,
        "kyosenshi": 3,
        "sokenshi": 2,
        "ryu-kihei": 2,
        "jujin-senshi": 1,
        "hono-majutsushi": 3,
        "kaminari-madoushi": 1,
        "ogon": 1
    },
    "midrange": {
        "hoshikuzu-miko": 2,
        "mori-koyosei": 2,
        "jomon-eihei": 2,
        "mori-shugohei": 1,
        "koyosei-no-mure": 1,
        "goyoku-na-shukuen": 2,
        "geigeki-no-gorei": 2,
        "hono-no-ya": 2,
        "udon": 1,
        "soukan-no-kaze": 2,
        "koduck": 2,
        "kogen-yagyu": 1,
        "kaen-hosha": 2,
        "sokenshi": 1,
        "ryu-kihei": 2,
        "shugo-kishi": 2,
        "otaate-kishi": 1,
        "raigeki": 2,
        "jujin-senshi": 3,
        "teppeki": 1,
        "ogon": 2,
        "dragon-breath": 1,
        "rengoku-daikenshi": 1,
        "kodai-kyoryu": 1,
        "shuen": 1
    },
    "control": {
        "mori-shugohei": 1,
        "jomon-eihei": 2,
        "koyosei-no-mure": 1,
        "geigeki-no-gorei": 2,
        "hono-no-ya": 3,
        "soukan-no-kaze": 2,
        "sekiheki-golem": 2,
        "tate-minarai": 2,
        "koduck": 2,
        "kaen-hosha": 2,
        "jomon-shugozo": 1,
        "otaate-kishi": 2,
        "shugo-kishi": 2,
        "ryu-kihei": 2,
        "raigeki": 2,
        "teppeki": 2,
        "treant": 1,
        "dragon-breath": 1,
        "daichi-kyojin": 1,
        "ogon": 1,
        "kaminari-madoushi": 1,
        "seiryu": 1,
        "eiyu-o": 1,
        "suigyoku-kyozo": 1,
        "reimei-no-tenshou-kishi": 1,
        "shuen": 1
    },
    "ramp": {
        "hoshikuzu-miko": 2,
        "mori-koyosei": 1,
        "jomon-eihei": 2,
        "mori-shugohei": 2,
        "udon": 3,
        "hono-no-ya": 1,
        "sekiheki-golem": 3,
        "tate-minarai": 2,
        "koduck": 2,
        "jomon-shugozo": 2,
        "otaate-kishi": 2,
        "raigeki": 1,
        "kekkai-kyoseki": 1,
        "teppeki": 2,
        "treant": 1,
        "dragon-breath": 1,
        "daichi-kyojin": 1,
        "ogon": 1,
        "kaminari-madoushi": 1,
        "hakugin": 1,
        "seiryu": 1,
        "eiyu-o": 1,
        "enryu": 1,
        "seiso-ryukishicho": 1,
        "kodai-kyoryu": 1,
        "reimei-no-tenshou-kishi": 1,
        "shuen": 2
    },
    "rampcontrol": {
        "mori-shugohei": 3,
        "koduck": 3,
        "kaen-hosha": 3,
        "iyashi-miko": 3,
        "tate-minarai": 1,
        "otaate-kishi": 3,
        "raigeki": 2,
        "dragon-breath": 3,
        "treant": 1,
        "kekkai-kyoseki": 1,
        "teppeki": 2,
        "daichi-kyojin": 2,
        "hakugin": 2,
        "sangaku": 2,
        "seiryu": 2,
        "eiyu-o": 1,
        "kodai-kyoryu": 3,
        "shuen": 3
    },
    "strongest": {
        "hoshikuzu-miko": 3,
        "mori-koyosei": 3,
        "totsugekihei": 3,
        "kage-okami": 3,
        "goyoku-na-shukuen": 2,
        "hono-no-ya": 2,
        "soukan-no-kaze": 1,
        "ono-senshi": 3,
        "minarai-kenshi": 3,
        "kogen-yagyu": 2,
        "kaen-hosha": 3,
        "kyosenshi": 3,
        "sokenshi": 3,
        "ryu-kihei": 3,
        "hono-majutsushi": 3
    },
    "mofumofu": {
        "yume-no-koju": 3,
        "mori-koyosei": 1,
        "yadon": 3,
        "yami-mofu": 3,
        "mori-shugohei": 2,
        "udon": 3,
        "hono-no-ya": 1,
        "soukan-no-kaze": 1,
        "koduck": 3,
        "mofumofu": 3,
        "nuigurumi": 3,
        "minarai-kenshi": 1,
        "tate-minarai": 2,
        "kaen-hosha": 1,
        "sora-kojudan": 3,
        "shugo-kishi": 2,
        "jujin-senshi": 2,
        "ogon": 1,
        "seiryu": 1,
        "kodai-kyoryu": 1
    },
    "gachimuchi": {
        "mori-shugohei": 3,
        "hono-no-ya": 2,
        "tate-minarai": 3,
        "kaen-hosha": 2,
        "otaate-kishi": 3,
        "shugo-kishi": 3,
        "teppeki": 3,
        "treant": 3,
        "jujin-senshi": 3,
        "dragon-breath": 1,
        "daichi-kyojin": 3,
        "ogon": 3,
        "kaminari-madoushi": 1,
        "seiryu": 2,
        "eiyu-o": 2,
        "kodai-kyoryu": 2,
        "shuen": 1
    }
};
exports.DECK_TYPES = [
    {
        "id": "normal",
        "label": "通常デッキ",
        "desc": "ユニット30＋呪文10",
        "note": "バランス型の仮構成。8コスト「古代の巨竜」を1枚入り。"
    },
    {
        "id": "aggro",
        "label": "アグロ",
        "desc": "低コスト・高APで速攻",
        "note": "壁なし・ユニットへのダメージは炎の矢中心。小妖精の群れ2枚・強欲な祝宴2枚（城門の衛兵1枚・見習い剣士1枚と差し替え）・送還の風2枚・火炎放射1枚入り（うどん2枚と迎撃の号令1枚は外し、高原の野牛・獣人戦士・雷の魔導士各1枚に戻し済み）。決戦状態（収入+4）で余るマナを活かす黄金騎士団長1枚を加え、砦を最速で割って押し切る。"
    },
    {
        "id": "midrange",
        "label": "ミッドレンジ",
        "desc": "1〜8コストのバランス型",
        "note": "ユニットを破壊する呪文・相手の前衛のユニットすべてにダメージを与える呪文・大型ユニットを中量ずつ。送還の風2枚（見習い剣士・高原の野牛各1枚と差し替え）で相手の大型を手札に戻し、強欲な祝宴2枚（森の守護兵1枚・盾の見習い騎士1枚と差し替え）・小妖精の群れ1枚（影狼1枚と差し替え）・迎撃の号令2枚（突撃兵・癒しの巫女各1枚と差し替え）・ドラゴンブレス（軽減版）1枚（雷の魔導士1枚と差し替え）・煉獄の大剣士1枚（聖竜1枚と差し替え）・高原の野牛1枚・双剣士1枚入り。攻守を切り替える。"
    },
    {
        "id": "control",
        "label": "コントロール",
        "desc": "壁と呪文14枚で受け切る",
        "note": "送還の風2枚（見習い剣士2枚と差し替え）で相手の大型を手札に戻し、小妖精の群れ1枚（高原の野牛1枚と差し替え）・迎撃の号令2枚（森の守護兵・高原の野牛各1枚と差し替え）入り。ドラゴンブレス・終焉の光で盤面を返し、翠玉の守護巨像1枚（獣人戦士1枚と差し替え）と連撃の黎明の覇竜1枚（古代の巨竜1枚と差し替え）で締める。"
    },
    {
        "id": "ramp",
        "label": "ランプ",
        "desc": "錬成で大型につなぐ",
        "note": "壁で耐えて錬成し、6コスト以上10枚（星霜の竜騎士長1枚を癒しの巫女1枚と差し替え、連撃の黎明の覇竜1枚を古代の巨竜1枚と差し替え）と終焉の光2枚へ。炎の矢1枚（迎撃の号令1枚を外して戻し済み）、うどん3枚（コスト2・LP2回復＋1ドロー）入り。"
    },
    {
        "id": "rampcontrol",
        "label": "ランプコントロール",
        "desc": "自作・相手のユニットすべてを破壊する呪文と大型ユニットで受け切る",
        "note": "ユーザーの自作デッキ（ユニット29＋呪文11：火炎放射3・雷撃2・ドラゴンブレス3・終焉の光3）。壁と、相手の前衛・後衛を問わず、すべてのユニットを破壊する呪文で受け切り、大型で締める。強いCPUが使う場合は、自分の砦が2つとも破壊されるまでガードもアタックもせず盤面とマナを貯める。"
    },
    {
        "id": "strongest",
        "label": "最強デッキ",
        "desc": "アグロ改・火炎放射3枚",
        "note": "コスト5以下でそろえ、APの合計を最大化。レシピ最適化で炎の矢1枚を竜騎兵に差し替え（炎の矢×2・竜騎兵×3）。送還の風1枚（獣人戦士1枚と差し替え）・強欲な祝宴2枚（城門の衛兵2枚と差し替え）入り。高原の野牛2枚。"
    },
    {
        "id": "mofumofu",
        "label": "もふもふデッキ",
        "desc": "可愛さ優先・うどん3枚",
        "note": "コダック・ヤドン・もふもふ系中心。うどんで回復・ドローしながら中盤を制する中速デッキ。送還の風1枚（見習い剣士1枚と差し替え）入り。"
    },
    {
        "id": "gachimuchi",
        "label": "ガチムチデッキ",
        "desc": "LP4以上中心・ガードで受ける",
        "note": "LP4以上のユニット21枚、AP0の壁なし。ガードで受けながら大型で押し切る。呪文は炎の矢・火炎放射・ドラゴンブレス・終焉の光の6枚。"
    }
];
