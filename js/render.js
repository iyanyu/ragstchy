/* ===== render.js : 所有渲染函数 ===== */

function renderBoard() {
  const board = $("#board");
  board.innerHTML = "";

  for(let r=0;r<4;r++) {
    const row = document.createElement("div");
    row.className = "board-row" + (r % 2 ? " offset" : "");

    for(let c=0;c<7;c++) {
      const index = r * 7 + c;
      const u = state.board[index];

      const cell = document.createElement("div");
      cell.className = "board-cell";

      const hex = document.createElement("div");
      hex.className = "hex";
      if(u && u.cost) hex.classList.add(`cost-${u.cost}`);
      if(u && u.role && roles[u.role]) hex.classList.add(roles[u.role].className);
      if(u && u.isFlex) hex.classList.add("is-flex-unit");
      hex.title = u
        ? `${u.name}${u.role ? " · " + roles[u.role].label : ""}${u.isFlex ? " · Flex(可变)" : ""}`
        : "空位置";

      if(u) {
        hex.innerHTML = `<img src="${u.img}" alt="${esc(u.name)}">`;
        hex.draggable = true;

        hex.addEventListener("dragstart",e=>{
          activeUnitDragId = u.id;
          unitDropHandled = false;
          payload(e,{type:"unit",id:u.id});
        });

        hex.addEventListener("dragend",e=>{
          handleUnitDragEnd(u.id,e);
        });

        hex.addEventListener("dblclick",e=>{
          e.preventDefault();
          e.stopPropagation();
          showRolePicker(u,hex);
        });

        hex.addEventListener("contextmenu",e=>{
          e.preventDefault();
          e.stopPropagation();
          if(!confirm(`确定移除棋子「${u.name}」吗？`)) return;
          if(deleteUnitById(u.id)) {
            renderAll();
            toast("棋子已移除");
          }
        });
      } else {
        hex.innerHTML = `<span class="plus">+</span>`;
      }

      bindDrop(cell,{type:"board",index});
      cell.appendChild(hex);

      if(u && u.role && roles[u.role]) {
        const roleBadge = document.createElement("img");
        roleBadge.className = "role-icon-small";
        roleBadge.src = roles[u.role].icon;
        roleBadge.alt = roles[u.role].label;
        cell.appendChild(roleBadge);
      }

      if(u && u.isFlex) {
        const flexBadge = document.createElement("span");
        flexBadge.className = "flex-badge-small";
        flexBadge.textContent = "FLEX";
        cell.appendChild(flexBadge);
      }

      if(u && u.items && u.items.length > 0) {
        const itemBar = document.createElement("div");
        itemBar.className = "board-unit-items";

        for(let i=0;i<3;i++) {
          const slot = document.createElement("div");
          slot.className = "board-unit-item";
          const item = u.items[i];

          if(item) {
            const img = document.createElement("img");
            img.src = item.img;
            img.alt = item.name;
            img.title = "点击移除：" + item.name;
            slot.appendChild(img);

            slot.addEventListener("click",e=>{
              e.preventDefault();
              e.stopPropagation();
              const currentUnit = findUnit(u.id);
              if(!currentUnit) return;
              const removed = currentUnit.items.splice(i,1);
              if(removed.length) toast("已移除装备：" + removed[0].name);
              renderAll();
            });
          } else {
            slot.classList.add("empty-slot");
            slot.title = "空装备格";
          }

          itemBar.appendChild(slot);
        }

        cell.appendChild(itemBar);
      }

      row.appendChild(cell);
    }

    board.appendChild(row);
  }
}

/* Flex区域 */
function renderFlex() {
  const wrap = $("#flexGroups");
  wrap.innerHTML = "";

  state.flexes.forEach((f,fi)=>{
    const group = document.createElement("div");
    group.className = "flex-group";

    const head = document.createElement("div");
    head.className = "flex-head";
    head.innerHTML = `
      <span>${esc(f.name)}</span>
      <div class="flex-head-actions">
        <button class="flex-apply ${state.activeFlexIndex === fi ? "active" : ""}"
                data-apply-flex="${fi}"
                type="button">替换上阵</button>
        <button class="flex-delete"
                data-remove="${fi}"
                type="button"
                title="删除 ${esc(f.name)}">删除</button>
      </div>
    `;

    const slots = document.createElement("div");
    slots.className = "flex-slots";

    f.slots.forEach((u,si)=>{
      const el = document.createElement("div");
      el.className = "flex-slot";
      el.innerHTML = u
        ? `<img src="${u.img}" alt="${esc(u.name)}">`
        : `<span style="color:#52647e">+</span>`;

      bindDrop(el,{type:"flex",fi,si});

      if(u) {
        el.draggable = true;
        el.addEventListener("dragstart",e=>{
          activeUnitDragId = u.id;
          unitDropHandled = false;
          payload(e,{type:"unit",id:u.id});
        });
        el.addEventListener("dragend",e=>{
          handleUnitDragEnd(u.id,e);
        });
        el.addEventListener("contextmenu",e=>{
          e.preventDefault();
          e.stopPropagation();
          if(!confirm(`确定移除棋子「${u.name}」吗？`)) return;
          if(deleteUnitById(u.id)) {
            renderAll();
            toast("棋子已移除");
          }
        });
      }
      slots.appendChild(el);
    });

    const add = document.createElement("button");
    add.className = "add-slot";
    add.textContent = `＋ 增加格子 (${f.slots.length}/5)`;
    add.disabled = f.slots.length>=5;
    add.onclick = ()=>{
      if(f.slots.length<5) {
        f.slots.push(null);
        renderFlex();
      }
    };

    group.append(head,slots,add);
    wrap.appendChild(group);
  });

  wrap.querySelectorAll("[data-apply-flex]").forEach(btn => {
    btn.onclick = () => {
      swapFlexToBoard(Number(btn.dataset.applyFlex));
    };
  });

  wrap.querySelectorAll("[data-remove]").forEach(b=>{
    b.onclick = ()=>{
      const i = Number(b.dataset.remove);
      if(state.flexes.length<=1) {
        toast("至少保留 Flex1");
        return;
      }
      const occupied = state.flexes[i].slots.filter(Boolean).length;
      const message = occupied
        ? `确定删除 ${state.flexes[i].name} 吗？其中 ${occupied} 个棋子及其装备也会从阵容中移除。`
        : `确定删除 ${state.flexes[i].name} 吗？`;
      if(!confirm(message)) return;

      const removedIds = state.flexes[i].slots.filter(Boolean).map(u=>u.id);
      removedIds.forEach(id=>{
        delete state.recommendations[id+":best"];
        delete state.recommendations[id+":alt"];
      });

      state.flexes.splice(i,1);
      reindexFlexNames();
      if(state.activeFlexIndex === i) state.activeFlexIndex = null;
      else if(state.activeFlexIndex > i) state.activeFlexIndex -= 1;
      renderAll();
    };
  });
}

/* 右侧棋子名称 */
function nameTickerHTML(name) {
  const value = String(name || "");
  const hasChinese = /[\u3400-\u9fff]/.test(value);
  const limit = hasChinese ? 5 : 8;
  const chars = [...value];

  if(chars.length<=limit) {
    return `<div class="champ-name" title="${esc(value)}">${esc(value)}</div>`;
  }

  const width = hasChinese ? "5em" : "8ch";
  return `
    <div class="champ-name"
         title="${esc(value)}"
         style="width:${width};max-width:100%">
      <div class="name-marquee moving">
        <span>${esc(value)}</span>
        <span aria-hidden="true">${esc(value)}</span>
      </div>
    </div>
  `;
}

/* 推荐装备槽 */
function recommendHTML(unitId,kind) {
  const key = unitId+":"+kind;
  const arr = state.recommendations[key] || [];

  return [0,1,2].map(i=>{
    const item = arr[i];
    return `
      <div class="recommend-slot"
           data-rec-unit="${unitId}"
           data-rec-kind="${kind}"
           data-rec-index="${i}">
        ${item ? `<img src="${item.img}" alt="${esc(item.name)}">` : "+"}
        ${item ? '<button type="button" title="移除">×</button>' : ""}
      </div>
    `;
  }).join("");
}

/* 右侧已装备棋子 */
/* 右侧已装备棋子（当棋盘有可变主C/副C/主坦时，同步展示 Flex1/Flex2 棋子进行独立配置） */
function renderEquipped() {
  const list = $("#equippedList");

  // 判断棋盘上是否有“主C / 副C / 主坦”被标记为 Flex 可变
  const hasFlexCarryOrTank = state.board.some(
    u => u && u.isFlex && (u.role === "main" || u.role === "sub" || u.role === "tank")
  );

  // 收集要展示的单位（去重）：
  // 1) 所有已装备物品的单位（棋盘 + Flex）
  // 2) 若棋盘存在可变主C/副C/主坦，则把 Flex1、Flex2... 里的所有非空棋子也纳入展示
  const unitMap = new Map();

  allUnits().forEach(u => {
    if (u && u.items && u.items.length > 0) {
      unitMap.set(u.id, u);
    }
  });

  if (hasFlexCarryOrTank) {
    state.flexes.forEach(f => {
      (f.slots || []).forEach(u => {
        if (u && !unitMap.has(u.id)) {
          unitMap.set(u.id, u);
        }
      });
    });
  }

  const units = [...unitMap.values()];
  $("#equippedCount").textContent = units.length;

  if (!units.length) {
    list.innerHTML = `<div class="empty">给棋子装备物品后，这里会显示对应卡片</div>`;
    return;
  }

  list.innerHTML = units.map(u => {
    const loc = findLocation(u.id);
    const sourceLabel = loc?.type === "flex"
      ? (state.flexes[loc.fi]?.name || "Flex")
      : "棋盘";
    const isFromFlex = loc?.type === "flex";

    const role = u.role ? roles[u.role] : null;
    const roleStatusText = [
      sourceLabel,
      role ? role.label : "未设置定位",
      (!isFromFlex && u.isFlex) ? "可变位" : ""
    ].filter(Boolean).join(" · ");

    return `
      <article class="champ-card ${role ? role.className : ""} ${(u.isFlex || isFromFlex) ? "is-flex-card" : ""}" data-card="${u.id}">
        <div class="card-top">
          <img class="champ-icon" src="${u.img}" alt="${esc(u.name)}">
          <div class="champ-info">
            <div class="champ-name-wrap">
              ${nameTickerHTML(u.name)}
              ${role
                ? `<img class="role-icon" src="${role.icon}" alt="${role.label}" title="${role.label}" onerror="this.style.display='none'">`
                : ""}
              <span class="card-source-tag ${isFromFlex ? "from-flex" : "from-board"}">${esc(sourceLabel)}</span>
              ${(!isFromFlex && u.isFlex) ? `<span class="card-flex-tag">FLEX</span>` : ""}
            </div>
            <div class="role-text">${esc(roleStatusText)}</div>
          </div>
          <div>
            <div class="best-items">
              ${(u.items || []).map((it, i) => `
                <img class="item-icon"
                     draggable="true"
                     data-unit="${u.id}"
                     data-index="${i}"
                     src="${it.img}"
                     title="${esc(it.name)}">
              `).join("")}
            </div>
            <div class="sub" style="text-align:center">${(u.items && u.items.length) ? "已装备" : "可拖入装备"}</div>
          </div>
        </div>

        <div class="role-buttons">
          <button data-role="main" class="${u.role === "main" ? "active main" : ""}">主C</button>
          <button data-role="sub" class="${u.role === "sub" ? "active sub" : ""}">副C</button>
          <button data-role="tank" class="${u.role === "tank" ? "active tank" : ""}">主坦</button>
          ${!isFromFlex ? `<button data-flex-toggle class="${u.isFlex ? "active flex" : ""}">Flex</button>` : ""}
          <button data-role="" class="${!u.role && (isFromFlex || !u.isFlex) ? "active" : ""}">清除</button>
        </div>

        <div class="recommend-row">
          <div class="recommend-box">
            <div class="recommend-title">推荐神器（手动）</div>
            <div class="recommend-items">${recommendHTML(u.id, "best")}</div>
          </div>
          <div class="recommend-box">
            <div class="recommend-title">备选（手动）</div>
            <div class="recommend-items">${recommendHTML(u.id, "alt")}</div>
          </div>
        </div>
      </article>
    `;
  }).join("");

  list.querySelectorAll("[data-card]").forEach(card => {
    const id = card.dataset.card;

    card.querySelectorAll("[data-role]").forEach(btn => {
      btn.onclick = () => {
        const u = findUnit(id);
        if (!u) return;
        u.role = btn.dataset.role;
        if (btn.dataset.role === "") {
          const loc = findLocation(id);
          if (loc?.type !== "flex") u.isFlex = false;
        }
        renderAll();
      };
    });

    const flexBtn = card.querySelector("[data-flex-toggle]");
    if (flexBtn) {
      flexBtn.onclick = () => {
        const u = findUnit(id);
        if (!u) return;
        u.isFlex = !u.isFlex;
        renderAll();
      };
    }

    card.querySelectorAll(".item-icon").forEach(img => {
      img.addEventListener("dragstart", e => {
        payload(e, {
          type: "equippedItem",
          unitId: id,
          index: Number(img.dataset.index)
        });
      });

      img.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        const u = findUnit(id);
        if (!u) return;
        const index = Number(img.dataset.index);
        const removed = u.items.splice(index, 1);
        if (removed.length) toast("已移除装备：" + removed[0].name);
        renderAll();
      });
    });

    card.addEventListener("dragover", e => e.preventDefault());
    card.addEventListener("drop", e => {
      e.preventDefault();
      const p = getPayload(e);
      if (!p) return;
      const target = findUnit(id);

      if (p.type === "item") {
        const item = state.items.find(i => i.id === p.id);
        addItemToUnit(target, item);
        renderAll();
      }

      if (p.type === "equippedItem") {
        const from = findUnit(p.unitId);
        if (!from || !target || from.id === target.id) return;
        if (target.items.length >= 3) {
          toast("目标棋子装备已满");
          return;
        }
        const [item] = from.items.splice(p.index, 1);
        target.items.push(item);
        renderAll();
      }
    });

    card.querySelectorAll(".recommend-slot").forEach(slot => {
      const kind = slot.dataset.recKind;
      const index = Number(slot.dataset.recIndex);
      const key = id + ":" + kind;

      slot.addEventListener("dragover", e => e.preventDefault());
      slot.addEventListener("drop", e => {
        e.preventDefault();
        e.stopPropagation();
        const p = getPayload(e);
        if (p?.type !== "item") return;
        const item = state.items.find(i => i.id === p.id);
        if (!item) return;
        const arr = state.recommendations[key] || (state.recommendations[key] = []);
        arr[index] = { ...item };
        renderAll();
      });

      const remove = slot.querySelector("button");
      if (remove) {
        remove.onclick = () => {
          const arr = state.recommendations[key] || [];
          arr[index] = null;
          renderAll();
        };
      }
    });
  });
}

/* 点击棋子库：自动放入棋盘第一个空位 */
function placeChampionOnBoard(champId) {
  const champ = state.champions.find(c=>c.id===champId);
  if(!champ) return;
  const index = state.board.findIndex(u=>u===null);
  if(index===-1) {
    toast("棋盘已经满了");
    return;
  }
  state.board[index] = makeUnit(champ);
  renderAll();
  const row = Math.floor(index/7) + 1;
  const col = index%7 + 1;
  toast(`${champ.name} 已放入第 ${row} 行第 ${col} 格`);
}

/* 提取单个棋子的种族与职业（兼容 traits.js / origins / classes / traits） */
function extractChampionTraitPair(c) {
  if(typeof window.getChampionTraits === "function") {
    let res = window.getChampionTraits(c.name);
    const hasAny = res && ((res.origins && res.origins.length) || (res.classes && res.classes.length));
    if(!hasAny && c.name) {
      const baseName = String(c.name).replace(/[（(].*?[）)]/g, "").trim();
      if(baseName && baseName !== c.name) {
        res = window.getChampionTraits(baseName);
      }
    }
    if(res) {
      return {
        origins: Array.isArray(res.origins) ? res.origins : (c.origins || []),
        classes: Array.isArray(res.classes) ? res.classes : (c.classes || [])
      };
    }
  }
  const origins = Array.isArray(c.origins)
    ? c.origins
    : (Array.isArray(c.traits) ? c.traits.filter(t => t.kind === "种族" || t.type === "origin").map(t => t.name || t) : []);
  const classes = Array.isArray(c.classes)
    ? c.classes
    : (Array.isArray(c.traits) ? c.traits.filter(t => t.kind === "职业" || t.type === "class").map(t => t.name || t) : []);
  return { origins, classes };
}
/* 填充种族/职业下拉选项 */
function populateTraitFilters() {
  const originSelect = $("#originFilter");
  const classSelect = $("#classFilter");
  if(!originSelect || !classSelect) return;

  const prevOrigin = originSelect.value || "all";
  const prevClass = classSelect.value || "all";

  const origins = new Set();
  const classes = new Set();

  state.champions.forEach(c=>{
    const pair = extractChampionTraitPair(c);
    c.origins = pair.origins;
    c.classes = pair.classes;
    pair.origins.forEach(o=> o && origins.add(o));
    pair.classes.forEach(cl=> cl && classes.add(cl));
  });

  originSelect.innerHTML =
    `<option value="all">全部种族</option>` +
    [...origins].map(o=>`<option value="${esc(o)}">${esc(o)}</option>`).join("");

  classSelect.innerHTML =
    `<option value="all">全部职业</option>` +
    [...classes].map(cl=>`<option value="${esc(cl)}">${esc(cl)}</option>`).join("");

  originSelect.value = origins.has(prevOrigin) ? prevOrigin : "all";
  classSelect.value = classes.has(prevClass) ? prevClass : "all";
}

/* 棋子库和装备库 */
function renderLibraries() {
  const cost = $("#costFilter").value;
  const origin = $("#originFilter") ? $("#originFilter").value : "all";
  const clazz = $("#classFilter") ? $("#classFilter").value : "all";
  const q = $("#champSearch").value.trim().toLowerCase();

  const champs = state.champions.filter(c=>{
    const pair = extractChampionTraitPair(c);
    const origins = pair.origins;
    const classes = pair.classes;
    const costMatch = cost==="all" || String(c.cost)===cost;
    const originMatch = origin==="all" || origins.includes(origin);
    const classMatch = clazz==="all" || classes.includes(clazz);
    const nameMatch = c.name.toLowerCase().includes(q);
    return costMatch && originMatch && classMatch && nameMatch;
  });

  $("#champCount").textContent = champs.length;

  $("#championLibrary").innerHTML = champs.length
    ? champs.map(c=>{
        const pair = extractChampionTraitPair(c);
        const tip = [...pair.origins,...pair.classes].join(" / ");
        return `
          <div class="tile"
               draggable="true"
               data-champ="${c.id}"
               title="${esc(c.name)}${tip ? "（" + esc(tip) + "）" : ""}">
            <img src="${c.img}" alt="${esc(c.name)}">
            <i class="cost">${c.cost}费</i>
          </div>
        `;
      }).join("")
    : '<div class="empty">没有匹配的棋子</div>';

  $("#championLibrary").querySelectorAll("[data-champ]").forEach(el=>{
    el.addEventListener("dragstart",e=>{
      payload(e,{type:"champion",id:el.dataset.champ});
    });
    el.addEventListener("click",()=>{
      placeChampionOnBoard(el.dataset.champ);
    });
  });

  const category = $("#itemCategory").value;
  const iq = $("#itemSearch").value.trim().toLowerCase();

  const items = state.items.filter(i=>
    (category==="全部" || i.category===category) &&
    i.name.toLowerCase().includes(iq)
  );

  $("#itemCount").textContent = items.length;

  $("#itemLibrary").innerHTML = items.length
    ? items.map(i=>`
        <div class="tile"
             draggable="true"
             data-item="${i.id}"
             title="${esc(i.name)}">
          <img src="${i.img}" alt="${esc(i.name)}">
          <span>${esc(i.name)}</span>
        </div>
      `).join("")
    : '<div class="empty">没有匹配的装备</div>';

  $("#itemLibrary").querySelectorAll("[data-item]").forEach(el=>{
    el.addEventListener("dragstart",e=>{
      payload(e,{type:"item",id:el.dataset.item});
    });
  });
}

/* 实时计算并渲染棋盘羁绊详情 */
function renderSynergies() {
  const listEl = $("#synergyList");
  const countEl = $("#synergyCount");
  const boardUnits = state.board.filter(Boolean);

  if (countEl) {
    countEl.textContent = `上阵 ${boardUnits.length} 人`;
  }
  if (!listEl) return;

  if (!boardUnits.length) {
    listEl.innerHTML = `<div class="side-hint">将棋子放入棋盘后<br>自动统计激活羁绊</div>`;
    return;
  }

  const uniqueUnits = new Map();
  boardUnits.forEach(u => {
    if (!uniqueUnits.has(u.name)) {
      uniqueUnits.set(u.name, u);
    }
  });

  const traitGetter = typeof window.getChampionTraits === "function"
    ? window.getChampionTraits
    : () => ({ origins: [], classes: [] });
  const tierMap = window.S19_TRAIT_TIERS || {};

  const traitCounts = new Map();
  uniqueUnits.forEach(u => {
    const info = traitGetter(u.name);
    const allTraits = [
      ...(info.origins || []).map(name => ({ name, kind: "种族" })),
      ...(info.classes || []).map(name => ({ name, kind: "职业" }))
    ];

    allTraits.forEach(t => {
      if (!traitCounts.has(t.name)) {
        traitCounts.set(t.name, { name: t.name, kind: t.kind, count: 0, units: [] });
      }
      const entry = traitCounts.get(t.name);
      entry.count += 1;
      entry.units.push(u.name);
    });
  });

  const entries = [...traitCounts.values()].map(entry => {
    const tiers = tierMap[entry.name] || [2, 4, 6];
    const isUnique = tiers.length === 1 && tiers[0] === 1;
    const active = entry.count >= tiers[0];

    let progressText = `${entry.count} / ${tiers[0]}`;
    if (active) {
      const nextTier = tiers.find(t => t > entry.count);
      progressText = nextTier ? `${entry.count} / ${nextTier}` : `${entry.count}`;
    }

    return {
      ...entry,
      tiers,
      isUnique,
      active,
      progressText
    };
  });

  entries.sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (a.isUnique !== b.isUnique) return a.isUnique ? -1 : 1;
    if (b.count !== a.count) return b.count - a.count;
    return a.name.localeCompare(b.name, "zh-CN");
  });

  listEl.innerHTML = entries.map(e => {
    const badge = [...e.name][0] || "·";
    const encodedName = encodeURIComponent(e.name);
    const svgUrl = `/assets/icon/${encodedName}.svg`;
    const pngUrl = `/assets/icon/${encodedName}.png`;
    const tip = `${e.name}（${e.kind}）\n档位：${e.tiers.join(" / ")}\n已上阵：${e.units.join("、")}`;

    return `
      <div class="synergy-test-item ${e.active ? "active" : ""} ${e.isUnique ? "unique" : ""}"
           title="${esc(tip)}">
        <span class="synergy-test-icon">
          <img src="${esc(svgUrl)}"
               alt="${esc(e.name)}"
               data-png="${esc(pngUrl)}"
               data-badge="${esc(badge)}"
               onerror="if (!this.dataset.triedPng) { this.dataset.triedPng = '1'; this.src = this.dataset.png; } else { const b = this.dataset.badge; const p = this.parentElement; this.remove(); if (p) p.textContent = b; }">
        </span>
        <span>${esc(e.name)}</span>
        <b>${esc(e.progressText)}</b>
      </div>
    `;
  }).join("");
}

function renderAll() {
  renderBoard();
  renderFlex();
  renderEquipped();
  renderLibraries();
  renderSynergies();
  const nameInput = $("#lineupNameInput");
  if(nameInput && document.activeElement !== nameInput && state.lineupName) {
    nameInput.value = state.lineupName;
  }
}