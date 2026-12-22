/* ===== data.js : 资源加载 / 存档 / 导入导出 ===== */

function resolveSavedImages() {
  const champByName = new Map(state.champions.map(c=>[c.name,c]));
  const itemByName = new Map(state.items.map(i=>[i.name,i]));

  allUnits().forEach(u=>{
    u.isFlex = Boolean(u.isFlex);
    const match = champByName.get(u.name);
    if(match) u.img = match.img;
    u.items = (u.items||[]).map(oldItem=>{
      const item = itemByName.get(oldItem.name);
      return item ? {...oldItem,...item} : oldItem;
    });
  });

  Object.keys(state.recommendations).forEach(key=>{
    const arr = state.recommendations[key] || [];
    arr.forEach((item,index)=>{
      if(!item) return;
      const match = itemByName.get(item.name);
      if(match) {
        arr[index] = {
          ...item,
          img:match.img,
          assetKey:match.assetKey
        };
      }
    });
  });
}

function exportLineupWithNameCheck() {
  const inputEl = document.querySelector("#lineupNameInput");
  const lineupName = (inputEl ? inputEl.value : state.lineupName || "").trim();
  if(!lineupName) {
    if(typeof toast === "function") toast("请先填写阵容名称后再导出");
    if(inputEl) inputEl.focus();
    return;
  }
  state.lineupName = lineupName;

  const sortedUnits = typeof getSortedBoardUnits === "function"
    ? getSortedBoardUnits()
    : state.board.filter(Boolean);

  const boardExport = state.board.map((u, idx) => u ? ({
    id: u.id,
    champId: u.champId,
    name: u.name,
    img: u.img,
    cost: u.cost,
    role: u.role || "",
    isFlex: Boolean(u.isFlex),
    slotIndex: idx,
    items: (u.items || []).map(it => ({ id: it.id, name: it.name, category: it.category || "" }))
  }) : null);

  const flexExport = state.flexes.map((f, fi) => ({
    name: f.name,
    slots: (f.slots || []).map((u, si) => u ? ({
      id: u.id,
      champId: u.champId,
      name: u.name,
      img: u.img,
      cost: u.cost,
      role: u.role || "",
      isFlex: Boolean(u.isFlex),
      flexGroup: f.name,
      flexIndex: fi,
      slotIndex: si,
      items: (u.items || []).map(it => ({ id: it.id, name: it.name, category: it.category || "" }))
    }) : null)
  }));

  const flexTargets = boardExport.filter(u => u && u.isFlex).map(u => ({
    id: u.id,
    name: u.name,
    role: u.role,
    slotIndex: u.slotIndex,
    isFlex: true
  }));

  const out = {
    version: 1,
    lineupName,
    sortedBoardNames: sortedUnits.map(u => u.name),
    board: boardExport,
    flexes: flexExport,
    flexTargets,
    recommendations: state.recommendations
  };

  const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${lineupName}.json`;
  a.click();
  URL.revokeObjectURL(url);
  if(typeof toast === "function") toast(`已导出「${lineupName}.json」`);
}

async function loadAssetsFromPython() {
  try {
    const response = await fetch("./manifest.json?t=" + Date.now());

    if (!response.ok) {
      throw new Error("manifest.json 加载失败");
    }

    const data = await response.json();

    const costMap = {
      "1费": 1, "2费": 2, "3费": 3,
      "4费": 4, "5费": 5, "7费": 7
    };

    state.champions = Object.entries(data.champions || {})
      .flatMap(([category, list]) =>
        (list || []).map(item => ({
          ...item,
          category,
          cost: costMap[category] || parseInt(category) || 1,
          img: item.img || item.image || item.path || ""
        }))
      );

    state.items = Object.entries(data.items || {})
      .flatMap(([category, list]) =>
        (list || []).map(item => ({
          ...item,
          category,
          img: item.img || item.image || item.path || ""
        }))
      );

    if (typeof populateTraitFilters === "function") {
      populateTraitFilters();
    }

    if (typeof resolveSavedImages === "function") {
      resolveSavedImages();
    }

    renderAll();
  } catch (error) {
    console.error("ETO6 资源加载失败：", error);
    alert("资源加载失败：" + error.message);
  }
}