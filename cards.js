"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DECK_TYPES = exports.DECK_RECIPES = exports.NORMAL_DECK = exports.FLAVOR_TEXTS = exports.CARDS = void 0;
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
/* フレーバーテキスト（全カード分。カード詳細の効果欄の下に表示する。
   テストプレイ版から移植。ヤドン／コダックの差し替え先（のんびり羊飼い／
   川辺の盾持ち）には新しい文を付けた。カスタムカードは flavor を使う） */
exports.FLAVOR_TEXTS = {
    "mori-koyosei": "森の入口で迷子を見つけると、笑って道を教えてくれる。小さな案内人。",
    "mori-shugohei": "森の境に立つ見張り。鳥のさえずりの変化で、敵の近づく気配を知る。",
    "naegi-seirei": "まだ小さな苗木。けれど根は深く、どんな風にも倒れない。",
    "totsugekihei": "合図を待たずに駆け出すのが仕事。帰り道は、いつも後で考える。",
    "sekiheki-golem": "城壁の石を積み上げて造られた守り手。眠ることも、退くこともない。",
    "tate-minarai": "盾の持ち方を毎日百回。師匠の「まだまだ」が、何よりの勲章だ。",
    "minarai-kenshi": "剣の型はまだ未熟でも、城を守る気持ちだけは誰にも負けない。",
    "ono-senshi": "大きな斧を振るうたび、兜の中で笑い声が響く。",
    "jomon-shugozo": "何百年も門を見守ってきた石像。通る者は、皆一度頭を下げる。",
    "otaate-kishi": "その盾の後ろは、城の中でいちばん安全な場所だと言われている。",
    "shugo-kishi": "守るべきものがある限り、騎士の剣は折れない。",
    "sokenshi": "二本の剣が描く弧は、まるで踊りのようだ。",
    "kyosenshi": "傷を負うほど笑う。味方でさえ、少し距離を置いて見守る。",
    "kekkai-kyoseki": "古い文字が刻まれた巨石。近づく者は、なぜか足を止めてしまう。",
    "teppeki": "祈りと鉄で身を固めた騎士。その背中を越えた敵は、まだいない。",
    "treant": "森の長老。ゆっくり歩くが、一歩がとても大きい。",
    "jujin-senshi": "獣の耳は遠くの足音を聞き分け、人の心は仲間を思う。",
    "hono-majutsushi": "火の扱いは一流だが、料理だけは毎回焦がしてしまう。",
    "yosai-golem": "歩く要塞。その足跡は、そのまま新しい道になる。",
    "hakugin": "白銀の鱗は月の光を集める。城の上を回る姿は、平和の印。",
    "daichi-kyojin": "大地の鼓動を聞いて育った巨人。怒ることは滅多にない。",
    "ogon": "黄金の鎧は飾りではない。最前線で皆を率いるための目印だ。",
    "kaminari-madoushi": "嵐の夜にだけ、彼の杖は青白く光る。",
    "sekaiju": "世界樹の根元で眠る守護者。その寝息が、森に春を運ぶ。",
    "kodai-kame": "甲羅の模様は、千年前の星空そのままだと言われている。",
    "sangaku": "山の王の声は谷に響き渡り、雪崩さえ道を譲る。",
    "seiryu": "聖なる竜が翼を広げると、戦場にも静かな風が吹く。",
    "eiyu-o": "王冠より先に剣を取った王。その背中を、兵たちは信じている。",
    "enryu": "炎竜の吐息は岩をも溶かす。近づくなら、覚悟を決めてから。",
    "kawabe-no-tatemochi": "川辺に立つ盾持ち。渡し船が通るまで、誰もここを越えられない。",
    "nonbiri-hitsujikai": "羊たちとのんびり歩く羊飼い。気づいたら戦場の真ん中にいたが、誰もどかせない。",
    "mofumofu": "もふもふの毛並みは、触ると幸せになれると評判。",
    "yume-no-koju": "夢の中で出会った子獣。目覚めても、そばにいてくれた。",
    "yami-mofu": "暗闇でもふもふしている。怖いのか可愛いのか、意見が分かれる。",
    "sora-kojudan": "空を駆ける子獣たち。雲の上では、誰も彼らに追いつけない。",
    "nuigurumi": "誰かが大切にしていたぬいぐるみ。今も誰かを守りたくて、立ち上がる。",
    "hoshikuzu-miko": "星屑を集めて占う巫女。今日の運勢は、たぶん大吉。",
    "kage-okami": "影から影へ。気づいた時には、もう後ろにいる。",
    "jomon-eihei": "門番の仕事は退屈だが、城の朝は彼の一声から始まる。",
    "kogen-yagyu": "高原を駆ける野牛の群れ。地響きだけで、敵は身構える。",
    "iyashi-miko": "巫女の淹れるお茶と穏やかな声が、兵たちの疲れをほぐす。",
    "ryu-kihei": "竜と心を通わせた騎兵。空からの眺めは、誰にも譲らない。",
    "kodai-kyoryu": "古代から生きる巨竜。その瞳は、幾つもの城の興亡を見てきた。",
    "rengoku-daikenshi": "大剣を振るうたび、火花が舞う。煉獄の名は伊達ではない。",
    "seiso-ryukishicho": "星の巡りと共に戦ってきた騎士長。竜との絆は、歳月より深い。",
    "suigyoku-kyozo": "翠玉の巨像は静かに佇む。その瞳が開く時、城は守られる。",
    "reimei-no-tenshou-kishi": "夜明けと共に現れる覇竜。翼の音が、新しい一日の始まりを告げる。",
    "koyosei-token": "小さな羽で飛び回る妖精。いたずら好きだが、味方には優しい。",
    "koyosei-no-mure": "鈴の音と共に、小妖精たちが一斉に飛び出してくる。",
    "goyoku-na-shukuen": "砦を落とした夜の祝宴は、つい食べ過ぎてしまう。",
    "hono-no-ya": "火矢が夜空を裂く。その一筋が、合図になる。",
    "udon": "温かいうどん一杯で、疲れた兵もほっと一息。",
    "soukan-no-kaze": "優しい風が、戦場の喧騒を遠くへ運んでいく。",
    "reito-ice": "冷たくて甘い誘惑。食べ過ぎると頭がキーンとする。",
    "kaen-hosha": "炎の壁が迫る。退くなら、今のうちだ。",
    "raigeki": "雷鳴と共に、空から一筋の光が落ちる。",
    "dragon-breath": "竜の吐息の前では、どんな陣形も意味をなさない。",
    "shuen": "終焉の光が戦場を包む。静寂だけが、後に残る。",
};
exports.NORMAL_DECK = ["hoshikuzu-miko", "mori-koyosei", "jomon-eihei", "kage-okami", "totsugekihei", "mori-shugohei", "sekiheki-golem", "tate-minarai", "kawabe-no-tatemochi", "kogen-yagyu", "iyashi-miko", "minarai-kenshi", "ono-senshi", "jomon-shugozo", "otaate-kishi", "ryu-kihei", "shugo-kishi", "sokenshi", "kyosenshi", "teppeki", "treant", "jujin-senshi", "hono-majutsushi", "daichi-kyojin", "ogon", "kaminari-madoushi", "hakugin", "seiryu", "eiyu-o", "kodai-kyoryu", "hono-no-ya", "hono-no-ya", "raigeki", "raigeki", "kaen-hosha", "kaen-hosha", "dragon-breath", "shuen", "udon", "udon"];
exports.DECK_RECIPES = {
    "aggro": {
        "hoshikuzu-miko": 3,
        "mori-koyosei": 3,
        "totsugekihei": 2,
        "kage-okami": 2,
        "koyosei-no-mure": 2,
        "goyoku-na-shukuen": 3,
        "hono-no-ya": 3,
        "soukan-no-kaze": 3,
        "ono-senshi": 3,
        "minarai-kenshi": 2,
        "kogen-yagyu": 1,
        "kyosenshi": 3,
        "sokenshi": 2,
        "ryu-kihei": 2,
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
        "goyoku-na-shukuen": 3,
        "reito-ice": 2,
        "hono-no-ya": 2,
        "udon": 1,
        "soukan-no-kaze": 3,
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
        "jomon-eihei": 3,
        "koyosei-no-mure": 1,
        "reito-ice": 2,
        "hono-no-ya": 3,
        "soukan-no-kaze": 3,
        "sekiheki-golem": 2,
        "tate-minarai": 2,
        "kawabe-no-tatemochi": 2,
        "jomon-shugozo": 2,
        "otaate-kishi": 1,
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
        "kodai-kyoryu": 1,
        "reimei-no-tenshou-kishi": 1,
        "shuen": 3,
        "soukan-no-kaze": 1,
    },
    "rampcontrol": {
        "mori-shugohei": 3,
        "kawabe-no-tatemochi": 3,
        "kaen-hosha": 2,
        "iyashi-miko": 3,
        "tate-minarai": 1,
        "otaate-kishi": 2,
        "raigeki": 3,
        "dragon-breath": 3,
        "treant": 1,
        "kekkai-kyoseki": 1,
        "teppeki": 2,
        "daichi-kyojin": 1,
        "hakugin": 2,
        "sangaku": 1,
        "seiryu": 3,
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
        "hono-no-ya": 1,
        "soukan-no-kaze": 1,
        "ono-senshi": 3,
        "minarai-kenshi": 3,
        "kogen-yagyu": 3,
        "kaen-hosha": 1,
        "kyosenshi": 3,
        "sokenshi": 2,
        "ryu-kihei": 3,
        "hono-majutsushi": 3,
        "kaminari-madoushi": 1,
        "koyosei-no-mure": 2,
    },
    "second-strongest": {
        "hoshikuzu-miko": 3,
        "mori-koyosei": 2,
        "jomon-eihei": 1,
        "kage-okami": 2,
        "koyosei-no-mure": 2,
        "goyoku-na-shukuen": 3,
        "hono-no-ya": 3,
        "soukan-no-kaze": 3,
        "reito-ice": 2,
        "ono-senshi": 1,
        "sokenshi": 3,
        "ryu-kihei": 3,
        "shugo-kishi": 2,
        "jujin-senshi": 2,
        "raigeki": 2,
        "ogon": 2,
        "udon": 1,
        "dragon-breath": 1,
        "shuen": 1,
        "reimei-no-tenshou-kishi": 1,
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
        "desc": "アグロ改・小妖精の群れ2枚",
        "note": "コスト5以下でそろえ、攻撃力の合計を最大化した速攻寄りの最強デッキ。「小妖精の群れ」の頭数と「火炎放射」で相手の前衛を押し切ります。"
    },
    {
        "id": "second-strongest",
        "label": "第二の最強デッキ",
        "desc": "中速テンポ・呪文厚め",
        "note": "アグロでも受けでもない中速テンポ型。「炎の矢」「送還の風」「冷凍アイス」などの呪文で盤面をずらしながら攻め、「強欲な祝宴」で手札を補充します。終盤は「黄金騎士団長」と連撃の「黎明の覇竜」で締めます。受け側のデッキに強いのが特長です。"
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
