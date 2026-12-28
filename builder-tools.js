// サティスファクションバトル デッキ編成の改善（Ver1.3.166）
// 確認用で確認したデッキ編成だけの改善を公開版へ反映したもの。
(() => {
  "use strict";
  // ---------- デッキ編成の使いやすさ修正 ----------
  // 本体バンドルは変えず、この層だけで直す。
  const uxStyle = document.createElement("style");
  uxStyle.textContent = `
    /* デッキ編成の説明文と「＋ 新しいデッキ」は出さない。
       「画像からレシピをコピー」は保存済みデッキの下へ表示順だけで移す
       （本体の再描画で条件付きの行が出入りしても崩れないため）。 */
    .builder-panel{display:flex;flex-direction:column}
    .builder-panel > .builder-intro{display:none!important}
    .builder-new-deck{display:none!important}
    .builder-rows .btn{width:48px;height:48px;min-width:48px;min-height:48px;padding:0;border-radius:12px;font-size:20px;flex:none}
    .builder-tools{position:sticky;top:8px;z-index:20;margin-top:10px;
      background:linear-gradient(#241a3ef5,#171130f5);border:1px solid var(--border);
      border-radius:12px;padding:8px;box-shadow:0 10px 24px rgba(0,0,0,.5)}
    .builder-tools input{width:100%;min-height:44px;border-radius:9px;
      border:1px solid var(--border);background:#120d22;color:var(--text);
      padding:8px 10px;font-size:16px}
    .builder-search-row{display:flex;gap:8px;align-items:stretch}
    .builder-search-row input{flex:1;min-width:0}
    #builder-large-toggle{flex:none;min-width:112px;min-height:44px;
      padding:8px 12px;white-space:nowrap;font-weight:900}
    .builder-cost-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
    .builder-cost-chips button{min-width:44px;min-height:40px;padding:6px 10px}
    /* 呪文一覧（decklist-grid: minmax(148px,1fr)）くらいの大きさで見る形。
       スマホでは2列にし、カード名・効果・＋/−がはみ出さないようにする。
       絞り込みを切り替えると本体がカード行を作り直すため、行ごとの印
       （builder-row等）が付くまでの間、小さい行が一瞬見えていた。
       大きい表示の状態はbodyにも持ち、行の入れ物と行の形だけで効く
       書き方にして、新しく出た行も最初から大きい形で描かれるようにする。
       入れ物のクラス（flex flex-col gap-1.5 mt-3）は本体でデッキ編成の
       カード行の入れ物だけに使われている。 */
    :is(.builder-rows.builder-large,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3){
      display:grid!important;
      grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start}
    @media (min-width:760px){
      :is(.builder-rows.builder-large,
        body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3){
        grid-template-columns:repeat(auto-fill,minmax(148px,1fr))}
    }
    :is(.builder-large .builder-row,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div){
      display:flex;flex-direction:column;
      align-items:stretch!important;gap:8px;min-width:0;
      padding:8px!important;overflow:hidden}
    :is(.builder-large .builder-detail,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div > button){
      width:100%;min-width:0;
      flex-direction:column!important;align-items:stretch!important;
      gap:8px!important;padding:0!important;text-align:left}
    :is(.builder-large .builder-art,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div > button img){
      width:100%!important;
      height:auto!important;aspect-ratio:4/3;object-fit:cover;border-radius:10px}
    :is(.builder-large .builder-text,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div > button > span){
      min-width:0;padding:0 2px}
    :is(.builder-large .builder-name,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div > button > span > span:first-child){
      font-size:16px!important;
      line-height:1.35!important;overflow-wrap:anywhere;word-break:keep-all}
    :is(.builder-large .builder-meta,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div > button > span > span:last-child){
      font-size:13px!important;
      line-height:1.55!important;overflow-wrap:anywhere;white-space:normal}
    :is(.builder-large .builder-controls,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div > span){
      width:100%;margin-top:auto;
      justify-content:space-between}
    :is(.builder-large .builder-count,
      body.builder-large-on div.flex.flex-col.gap-1\\.5.mt-3 > div > span > span){
      flex:1;min-width:0;text-align:center}
    /* コスト・検索で絞っている間に種類を切り替えた時は、絞り込みが
       掛かり直すまで入れ物を隠し、対象外のカードが一瞬見えないようにする。
       高さは保つので画面は跳ねない。 */
    .builder-rows.builder-switching{visibility:hidden}
    #builder-bar{position:fixed;left:10px;right:10px;
      bottom:calc(env(safe-area-inset-bottom,0px) + 10px);z-index:9997;
      max-width:860px;margin:0 auto;display:flex;align-items:center;gap:8px;
      background:linear-gradient(#2b2148f8,#171130f8);border:1.5px solid var(--accent);
      border-radius:14px;padding:8px;box-shadow:0 14px 34px rgba(0,0,0,.65)}
    #builder-bar[hidden]{display:none}
    #builder-count{font-weight:900;white-space:nowrap;font-size:15px}
    #builder-save{flex:1;min-width:0;min-height:50px;font-size:16px;white-space:nowrap}
    #builder-name{min-height:50px;white-space:nowrap}
  `;
  document.head.append(uxStyle);

  const uxText = (el) => (el?.textContent || "").trim().replace(/\s+/g, " ");
  let builderQuery = "";
  let builderCost = 0;
  let builderLarge = false;
  // 大きい表示の状態はbodyにも持つ。絞り込み切り替えで本体がカード行を
  // 作り直しても、新しい行が最初から大きい形で描かれる（小さい行の
  // 一瞬の表示を防ぐ）。行ごとの印付けを待たないためのもの。
  function syncBuilderLargeClass() {
    document.body.classList.toggle("builder-large-on", builderLarge);
  }
  // コスト・検索で絞っている間に種類（すべて／ユニット／呪文）を
  // 切り替えた時は、絞り込みが掛かり直すまで入れ物を隠す。
  // 本体が切り替える前に捕まえるため、captureで聞く。
  document.addEventListener("click", (event) => {
    if (!builderLarge || (!builderCost && !builderQuery)) return;
    const button = event.target?.closest?.("button");
    if (!button || !["すべて", "ユニット", "呪文", "呪文だけ"].includes(uxText(button))) return;
    const rows = document.querySelector(".builder-rows");
    if (!rows) return;
    rows.classList.add("builder-switching");
    const reveal = () => rows.classList.remove("builder-switching");
    requestAnimationFrame(() => requestAnimationFrame(reveal));
    window.setTimeout(reveal, 400);
  }, true);
  const builderBar = document.createElement("div");
  builderBar.id = "builder-bar";
  builderBar.hidden = true;
  builderBar.innerHTML = `
    <span id="builder-count" role="status"></span>
    <button type="button" class="btn" id="builder-name">名前</button>
    <button type="button" class="btn primary" id="builder-save">保存</button>`;
  document.body.append(builderBar);
  builderBar.querySelector("#builder-save").addEventListener("click", () => {
    const save = [...document.querySelectorAll("button")]
      .find((b) => /デッキを(上書き)?保存/.test(uxText(b)));
    if (save && !save.disabled) save.click();
  });
  builderBar.querySelector("#builder-name").addEventListener("click", () => {
    const input = document.querySelector('input[placeholder="デッキ名を入力"]');
    if (input) {
      input.scrollIntoView({ block: "center", behavior: "smooth" });
      window.setTimeout(() => input.focus({ preventScroll: true }), 350);
    }
  });

  // デッキ編成の上部を整える。説明文（.builder-intro）と
  // 「＋ 新しいデッキ」ボタンは隠し、「画像からレシピをコピー」の一式は
  // flexの表示順だけで保存済みデッキの下へ移す。DOM自体は動かさないので、
  // 本体が読み取り結果などの条件付きの行を出し入れしても崩れない。
  function arrangeBuilderPanel(panel) {
    const children = [...panel.children];
    const headingIndex = (text) => children.findIndex(
      (el) => el.tagName === "H3" && uxText(el) === text,
    );
    const imageIndex = headingIndex("画像からレシピをコピー");
    const savedIndex = children.findIndex(
      (el) => el.tagName === "H3" && uxText(el).startsWith("保存済み"),
    );
    const newIndex = children.findIndex(
      (el) => el.tagName === "BUTTON" && uxText(el).includes("新しいデッキ"),
    );
    const nameIndex = headingIndex("デッキ名");
    if (imageIndex < 0 || savedIndex <= imageIndex
        || newIndex < savedIndex || nameIndex <= newIndex) return;
    panel.classList.add("builder-panel");
    children[newIndex].classList.add("builder-new-deck");
    children[newIndex].hidden = true;
    const setOrder = (el, order) => {
      const value = String(order);
      if (el.style.order !== value) el.style.order = value;
    };
    children.forEach((el, index) => {
      if (index >= imageIndex && index < savedIndex) {
        // 画像まわりの一式は、保存済みデッキの下へ。
        setOrder(el, newIndex * 10 + (index - imageIndex));
      } else if (index === newIndex) {
        // 「＋ 新しいデッキ」は表示しない。
        setOrder(el, imageIndex * 10);
      } else {
        setOrder(el, index * 10);
      }
    });
  }

  function uxBuilder() {
    const save = [...document.querySelectorAll("button")]
      .find((b) => /デッキを(上書き)?保存/.test(uxText(b)));
    if (!save) {
      builderLarge = false;
      syncBuilderLargeClass();
      if (!builderBar.hidden) builderBar.hidden = true;
      return;
    }
    syncBuilderLargeClass();
    const panel = save.closest(".panel") || document.body;
    panel.style.paddingBottom = "120px";
    // 本体が再描画して戻しても、「＋ 新しいデッキ」は出さない。
    [...panel.querySelectorAll("button")]
      .filter((b) => uxText(b) === "＋ 新しいデッキ")
      .forEach((b) => {
        b.classList.add("builder-new-deck");
        b.hidden = true;
      });
    arrangeBuilderPanel(panel);
    // 種類の絞り込み「呪文だけ」を「呪文」にする。
    // 本体が再描画して戻しても、refreshのたびに付け替える。
    const spellFilter = [...panel.querySelectorAll("button")]
      .find((b) => uxText(b) === "呪文だけ");
    if (spellFilter) spellFilter.textContent = "呪文";
    // カード行の入れ物（＋ボタンを持つ行が並ぶ場所）
    let rowsBox = null;
    document.querySelectorAll("div").forEach((div) => {
      const rows = [...div.children].filter((child) =>
        [...child.querySelectorAll("button")].some((b) => uxText(b) === "＋"));
      if (rows.length >= 10 && (!rowsBox || rows.length > rowsBox.rows.length)) {
        rowsBox = { box: div, rows };
      }
    });
    if (rowsBox) {
      rowsBox.box.classList.add("builder-rows");
      rowsBox.box.classList.toggle("builder-large", builderLarge);
      // 検索とコスト絞り込みを、種類の絞り込みの下に足す
      if (!panel.querySelector(".builder-tools")) {
        const filterGroup = [...panel.querySelectorAll("button")]
          .find((b) => ["呪文だけ", "呪文"].includes(uxText(b)))?.parentElement;
        const tools = document.createElement("div");
        tools.className = "builder-tools";
        tools.innerHTML = `
          <div class="builder-search-row">
            <input type="search" placeholder="名前・効果で検索" aria-label="カードを検索">
            <button type="button" class="btn" id="builder-large-toggle"
              aria-pressed="false">大きく表示</button>
          </div>
          <div class="builder-cost-chips" role="group" aria-label="コストで絞り込む"></div>`;
        tools.querySelector("#builder-large-toggle")
          .addEventListener("click", () => {
            // 切り替えても、今見ているカードの近くに留まる。
            const toolsRect = tools.getBoundingClientRect();
            const currentRows = panel.querySelector(".builder-rows");
            const anchor = [...(currentRows?.children || [])].find((row) => {
              const rect = row.getBoundingClientRect();
              return row.style.display !== "none" && rect.bottom > toolsRect.bottom;
            });
            builderLarge = !builderLarge;
            syncBuilderLargeClass();
            refreshUx();
            if (anchor) {
              requestAnimationFrame(() => {
                anchor.scrollIntoView({ block: "center" });
              });
            }
          });
        const chips = tools.querySelector(".builder-cost-chips");
        [[0, "全コスト"], [1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"], [7, "7以上"]]
          .forEach(([cost, label]) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "btn text-sm" + (cost === builderCost ? " sel" : "");
            chip.textContent = label;
            chip.setAttribute("aria-pressed", String(cost === builderCost));
            chip.addEventListener("click", () => {
              builderCost = cost;
              chips.querySelectorAll("button").forEach((c) => {
                const on = c === chip;
                c.classList.toggle("sel", on);
                c.setAttribute("aria-pressed", String(on));
              });
              refreshUx();
            });
            chips.append(chip);
          });
        tools.querySelector("input").value = builderQuery;
        tools.querySelector("input").addEventListener("input", (event) => {
          builderQuery = event.target.value.trim();
          refreshUx();
        });
        if (filterGroup?.parentElement) filterGroup.after(tools);
        else rowsBox.box.before(tools);
      }
      const largeToggle = panel.querySelector("#builder-large-toggle");
      if (largeToggle) {
        const label = builderLarge ? "小さく表示" : "大きく表示";
        if (largeToggle.textContent !== label) largeToggle.textContent = label;
        largeToggle.classList.toggle("sel", builderLarge);
        largeToggle.setAttribute("aria-pressed", String(builderLarge));
        largeToggle.setAttribute(
          "aria-label",
          builderLarge ? "カードを小さく表示する" : "カードを大きく表示する",
        );
      }
      rowsBox.rows.forEach((row) => {
        row.classList.add("builder-row");
        const detail = row.querySelector(":scope > button");
        const controls = row.querySelector(":scope > span");
        if (detail) {
          detail.classList.add("builder-detail");
          detail.querySelector("img")?.classList.add("builder-art");
          const textBox = detail.querySelector(":scope > span");
          if (textBox) {
            textBox.classList.add("builder-text");
            const [name, meta] = textBox.querySelectorAll(":scope > span");
            name?.classList.add("builder-name");
            meta?.classList.add("builder-meta");
          }
        }
        if (controls) {
          controls.classList.add("builder-controls");
          controls.querySelector(":scope > span")
            ?.classList.add("builder-count");
        }
        const text = uxText(row);
        const cost = Number((text.match(/コスト(\d+)/) || [])[1] || 0);
        const costOk = builderCost === 0
          || (builderCost === 7 ? cost >= 7 : cost === builderCost);
        const queryOk = !builderQuery || text.includes(builderQuery);
        const show = costOk && queryOk;
        if (row.style.display !== (show ? "" : "none")) {
          row.style.display = show ? "" : "none";
        }
      });
    }
    // 下部固定バー: 枚数と保存をいつでも押せる場所に
    const countMatch = document.body.innerText.match(/(\d+)\s*\/\s*40枚/);
    const count = countMatch ? Number(countMatch[1]) : 0;
    const countLabel = `${count}/40`;
    const countEl = builderBar.querySelector("#builder-count");
    if (countEl.textContent !== countLabel) countEl.textContent = countLabel;
    const saveProxy = builderBar.querySelector("#builder-save");
    const saveLabel = uxText(save).includes("上書き") ? "上書き保存" : "保存";
    if (saveProxy.textContent !== saveLabel) saveProxy.textContent = saveLabel;
    if (saveProxy.disabled !== save.disabled) saveProxy.disabled = save.disabled;
    if (builderBar.hidden) builderBar.hidden = false;
  }

  function refreshUx() {
    uxBuilder();
  }
  new MutationObserver(refreshUx).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  window.setInterval(refreshUx, 300);
  refreshUx();
})();
