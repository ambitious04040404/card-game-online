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
    "kawabe-no-tatemochi": {
        "name": "川辺の盾持ち",
        "type": "unit",
        "cost": 3,
        "atk": 1,
        "hp": 3
    },
    "nonbiri-hitsujikai": {
        "name": "のんびり羊飼い",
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
        "effect": "連撃を持つ。（連撃：1ターンに2回までアタックできる。召喚は通常通り後衛で、次の自分のターンに前衛へ進んでからアタックする。各アタックは個別にガードされる）",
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
        "effect": "味方の前衛・後衛を問わず、ユニット最大2体まで選ぶ。選んだユニットのLPを合計2回復する（1体だけ選んだ場合はそのユニットを2回復、2体選んだ場合はそれぞれ1回復）。1枚ドローする"
    },
    "soukan-no-kaze": {
        "name": "送還の風",
        "type": "spell",
        "cost": 2,
        "effect": "相手の前衛・後衛を問わず、ユニット1体を手札に戻す。そのユニットが6コスト以上なら、相手のマナを3回復する（上限10）"
    },
    "reito-ice": {
        "name": "冷凍アイス",
        "type": "spell",
        "cost": 2,
        "effect": "相手の前衛・後衛を問わず、ユニット1体を選ぶ。そのユニットは次の相手ターンにアタックできない。迎撃保証。1枚ドローする。（迎撃保証：相手の迎撃フェイズに、アタックの有無に関わらず迎撃が1回発生する。通常の迎撃と合わせて合計1回）"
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
exports.NORMAL_DECK = ["hoshikuzu-miko", "mori-koyosei", "jomon-eihei", "kage-okami", "totsugekihei", "mori-shugohei", "sekiheki-golem", "tate-minarai", "kawabe-no-tatemochi", "kogen-yagyu", "iyashi-miko", "minarai-kenshi", "ono-senshi", "jomon-shugozo", "otaate-kishi", "ryu-kihei", "shugo-kishi", "sokenshi", "kyosenshi", "teppeki", "treant", "jujin-senshi", "hono-majutsushi", "daichi-kyojin", "ogon", "kaminari-madoushi", "hakugin", "seiryu", "eiyu-o", "kodai-kyoryu", "hono-no-ya", "hono-no-ya", "raigeki", "raigeki", "kaen-hosha", "kaen-hosha", "dragon-breath", "shuen", "udon", "udon"];
exports.DECK_RECIPES = {
    "aggro": {
        "hoshikuzu-miko": 3,
        "mori-koyosei": 3,
        "totsugekihei": 3,
        "kage-okami": 2,
        "koyosei-no-mure": 2,
        "goyoku-na-shukuen": 2,
        "hono-no-ya": 3,
        "soukan-no-kaze": 3,
        "ono-senshi": 3,
        "minarai-kenshi": 1,
        "kogen-yagyu": 1,
        "kyosenshi": 3,
        "sokenshi": 2,
        "ryu-kihei": 2,
        "jujin-senshi": 1,
        "hono-majutsushi": 3,
        "kaminari-madoushi": 1,
        "ogon": 1,
        "raigeki": 1,
    },
    "midrange": {
        "hoshikuzu-miko": 2,
        "mori-koyosei": 2,
        "jomon-eihei": 2,
        "mori-shugohei": 1,
        "koyosei-no-mure": 1,
        "goyoku-na-shukuen": 2,
        "reito-ice": 2,
        "hono-no-ya": 2,
        "udon": 1,
        "soukan-no-kaze": 2,
        "kawabe-no-tatemochi": 2,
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
        "shuen": 2,
    },
    "control": {
        "mori-shugohei": 1,
        "jomon-eihei": 2,
        "koyosei-no-mure": 1,
        "reito-ice": 2,
        "hono-no-ya": 3,
        "soukan-no-kaze": 2,
        "sekiheki-golem": 2,
        "tate-minarai": 2,
        "kawabe-no-tatemochi": 2,
        "kaen-hosha": 1,
        "jomon-shugozo": 2,
        "otaate-kishi": 2,
        "shugo-kishi": 3,
        "ryu-kihei": 2,
        "raigeki": 1,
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
        "hoshikuzu-miko": 1,
        "mori-koyosei": 1,
        "jomon-eihei": 2,
        "mori-shugohei": 2,
        "udon": 3,
        "sekiheki-golem": 3,
        "tate-minarai": 2,
        "kawabe-no-tatemochi": 2,
        "jomon-shugozo": 2,
        "otaate-kishi": 2,
        "raigeki": 1,
        "kekkai-kyoseki": 1,
        "teppeki": 2,
        "treant": 1,
        "dragon-breath": 2,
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
        "shuen": 2,
        "soukan-no-kaze": 1,
    },
    "rampcontrol": {
        "mori-shugohei": 3,
        "kawabe-no-tatemochi": 3,
        "kaen-hosha": 2,
        "iyashi-miko": 3,
        "tate-minarai": 1,
        "otaate-kishi": 2,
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
        "shuen": 3,
        "sekiheki-golem": 2,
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
        "kogen-yagyu": 3,
        "kaen-hosha": 2,
        "kyosenshi": 3,
        "sokenshi": 2,
        "ryu-kihei": 3,
        "hono-majutsushi": 3,
        "kaminari-madoushi": 1,
    },
    "mofumofu": {
        "yume-no-koju": 3,
        "mori-koyosei": 1,
        "nonbiri-hitsujikai": 3,
        "yami-mofu": 3,
        "mori-shugohei": 2,
        "udon": 3,
        "hono-no-ya": 1,
        "soukan-no-kaze": 1,
        "kawabe-no-tatemochi": 3,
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
        "desc": "ユニット30枚＋呪文10枚",
        "note": "攻守のバランスが取れた標準デッキ。大型の「古代の巨竜」が切り札です。初めての対戦におすすめです。"
    },
    {
        "id": "aggro",
        "label": "アグロ",
        "desc": "低コスト・高APで速攻",
        "note": "壁を置かず、低コストで攻撃力の高いユニットを次々に出して、砦を最速で壊しにいく速攻デッキ。「小妖精の群れ」や「送還の風」で盤面を押し切り、決戦状態で余るマナは「黄金騎士団長」につなげます。"
    },
    {
        "id": "midrange",
        "label": "ミッドレンジ",
        "desc": "1〜8コストのバランス型",
        "note": "序盤から終盤までまんべんなく戦えるバランス型。相手の大型は「送還の風」で手札に戻し、盤面が広がったら「ドラゴンブレス」で返します。最後は「煉獄の大剣士」などの大型で締めます。攻めと守りを切り替えて戦うデッキです。"
    },
    {
        "id": "control",
        "label": "コントロール",
        "desc": "壁と呪文で受け切る",
        "note": "体力の高い壁と除去呪文で相手の攻めを受け切り、「終焉の光」で盤面を一掃してから大型で反撃する守備型デッキ。「翠玉の守護巨像」と、連撃を持つ「黎明の覇竜」が切り札です。"
    },
    {
        "id": "ramp",
        "label": "ランプ",
        "desc": "錬成で大型につなぐ",
        "note": "壁で耐えながら錬成でマナを貯め、6コスト以上の大型ユニットと「終焉の光」につなげるデッキ。「うどん」で回復とドローをしながら、終盤の圧倒的な盤面を目指します。"
    },
    {
        "id": "rampcontrol",
        "label": "ランプコントロール",
        "desc": "全体破壊と大型で受け切る",
        "note": "壁と、相手のユニットすべてを破壊する呪文で受け切り、大型ユニットで締める自作デッキ。「火炎放射」「雷撃」「ドラゴンブレス」「終焉の光」を厚く入れています。"
    },
    {
        "id": "strongest",
        "label": "最強デッキ",
        "desc": "アグロ改・火炎放射2枚",
        "note": "コスト5以下でそろえ、攻撃力の合計を最大化した速攻寄りの最強デッキ。「火炎放射」2枚で相手の前衛を焼き払いながら押し切ります。"
    },
    {
        "id": "mofumofu",
        "label": "もふもふデッキ",
        "desc": "可愛さ優先・うどん3枚",
        "note": "のんびり羊飼い・川辺の盾持ち・もふもふ系が中心の可愛さ優先デッキ。「うどん」で回復とドローをしながら中盤を制する、中速の戦い方が得意です。"
    },
    {
        "id": "gachimuchi",
        "label": "ガチムチデッキ",
        "desc": "体力の高いユニットでガード",
        "note": "LP4以上のガチムチなユニットが中心。ガードでしっかり受けながら、大型の圧力で押し切ります。呪文は「炎の矢」「火炎放射」「ドラゴンブレス」「終焉の光」の6枚です。"
    }
];
