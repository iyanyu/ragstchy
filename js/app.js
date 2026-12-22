/* ===== app.js : 事件绑定 + 布局调节 + 启动 ===== */

/* 筛选条件联合生效（不再互相清空其他筛选项） */
["#costFilter", "#originFilter", "#classFilter"].forEach(sel => {
  $(sel)?.addEventListener("change", () => {
    renderLibraries();
  });
});

$("#champSearch")?.addEventListener("input", () => {
  renderLibraries();
});

/* 装备库搜索与分类保持不变 */
["itemCategory", "itemSearch"].forEach(id => {
  const el = $("#" + id);
  if (!el) return;
  el.addEventListener("input", renderLibraries);
  el.addEventListener("change", renderLibraries);
});

/* 阵容名称输入同步 */
$("#lineupNameInput")?.addEventListener("input", e => {
  state.lineupName = e.target.value;
});

/* 新增Flex */
$("#addFlex").onclick = ()=>{
  if(state.flexes.length>=4) {
    toast("最多只能新增到 Flex4");
    return;
  }
  let next = 1;
  while(state.flexes.some(f=>f.name==="Flex"+next)) next++;
  state.flexes.push({name:"Flex"+next,slots:Array(3).fill(null)});
  reindexFlexNames();
  renderFlex();
};

/* 保存和导入导出 */
function snapshot() {
  const nameVal = ($("#lineupNameInput")?.value ?? state.lineupName ?? "").trim();
  return {
    version: 1,
    lineupName: nameVal,
    activeFlexIndex: state.activeFlexIndex,
    board: state.board,
    flexes: state.flexes,
    recommendations: state.recommendations
  };
}

function downloadJSON(data,name) {
  const blob = new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

$("#saveBtn").onclick = ()=>{
  localStorage.setItem("ETO6_WEB_V1",JSON.stringify(snapshot()));
  toast("阵容已保存到浏览器");
};

$("#exportBtn").onclick = ()=>{
  if(typeof exportLineupWithNameCheck === "function") {
    exportLineupWithNameCheck();
  } else {
    downloadJSON(snapshot(),"ETO6_阵容.json");
  }
};

$("#importBtn").onclick = ()=>{
  $("#jsonFile").click();
};

$("#jsonFile").onchange = async e=>{
  const file = e.target.files[0];
  if(!file) return;
  try {
    const data = JSON.parse(await file.text());
    if(!Array.isArray(data.board) || !Array.isArray(data.flexes)) {
      throw new Error("阵容文件格式不正确");
    }
    state.lineupName = typeof data.lineupName === "string" ? data.lineupName : "";
    state.activeFlexIndex = typeof data.activeFlexIndex === "number" ? data.activeFlexIndex : null;
    state.board = Array.from({length:28},(_,i)=>data.board[i]||null);
    state.flexes = data.flexes.slice(0,4);
    reindexFlexNames();
    state.recommendations = data.recommendations||{};
    resolveSavedImages();
    renderAll();
    toast("阵容导入成功");
  } catch(err) {
    toast("导入失败："+err.message);
  }
  e.target.value = "";
};

/* 清空 */
$("#clearBtn").onclick = ()=>{
  if(!confirm("确定清空当前阵容吗？")) return;
  state.lineupName = "";
  state.activeFlexIndex = null;
  if($("#lineupNameInput")) $("#lineupNameInput").value = "";
  state.board = Array(28).fill(null);
  state.flexes = [
    {name:"Flex1",slots:Array(3).fill(null)},
    {name:"Flex2",slots:Array(3).fill(null)}
  ];
  state.recommendations = {};
  renderAll();
  toast("已清空阵容");
};

/* 启动读取本地存档 */
const saved = localStorage.getItem("ETO6_WEB_V1");
if(saved) {
  try {
    const data = JSON.parse(saved);
    state.lineupName = typeof data.lineupName === "string" ? data.lineupName : "";
    state.activeFlexIndex = typeof data.activeFlexIndex === "number" ? data.activeFlexIndex : null;
    state.board = data.board || state.board;
    state.flexes = data.flexes || state.flexes;
    reindexFlexNames();
    state.recommendations = data.recommendations || {};
  } catch(err) {
    console.warn("读取本地阵容失败",err);
  }
}

loadAssetsFromPython();

/* =====================================
   ETO6 布局调节 V3 控制器
===================================== */
const tunerDefaults = {
  hexSize:68,
  sideWidth:140,
  boardGap:12,
  flexSize:65
};

const tunerSettings = [
  {id:"hexSize",output:"hexSizeValue",variable:"--tuner-hex"},
  {id:"sideWidth",output:"sideWidthValue",variable:"--tuner-side"},
  {id:"boardGap",output:"boardGapValue",variable:"--tuner-board-gap"},
  {id:"flexSize",output:"flexSizeValue",variable:"--tuner-flex"}
];

function updateTuner() {
  tunerSettings.forEach(setting=>{
    const input = document.getElementById(setting.id);
    const output = document.getElementById(setting.output);
    if(!input || !output) return;
    const value = Number(input.value);
    output.textContent = value;
    document.documentElement.style.setProperty(setting.variable,value + "px");
    if(setting.id==="hexSize") {
      document.documentElement.style.setProperty(
        "--tuner-hex-h",
        Math.round(value * 1.154) + "px"
      );
    }
  });
}

tunerSettings.forEach(setting=>{
  const input = document.getElementById(setting.id);
  if(input) input.addEventListener("input",updateTuner);
});

document.getElementById("tunerToggle").onclick = ()=>{
  const panel = document.getElementById("tunerPanel");
  panel.hidden = !panel.hidden;
};

document.getElementById("tunerClose").onclick = ()=>{
  document.getElementById("tunerPanel").hidden = true;
};

document.getElementById("tunerReset").onclick = ()=>{
  tunerSettings.forEach(setting=>{
    document.getElementById(setting.id).value = tunerDefaults[setting.id];
  });
  updateTuner();
};

updateTuner();

function getCurrentChampionNames({ unique = false, boardOnly = false } = {}) {
  const units = boardOnly
    ? state.board.filter(Boolean)
    : allUnits();

  const names = units
    .map(u => u?.name)
    .filter(Boolean);

  return unique ? [...new Set(names)] : names;
}

function copyTextFallback(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!ok) throw new Error("execCommand copy failed");
}

$("#exportNamesBtn").onclick = async () => {
  const names = getCurrentChampionNames({ unique: false, boardOnly: false });
  if (!names.length) {
    toast("当前没有可复制的棋子");
    return;
  }

  const text = names.join("，");

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      copyTextFallback(text);
    }
    toast(`已复制 ${names.length} 个棋子名`);
  } catch {
    try {
      copyTextFallback(text);
      toast(`已复制 ${names.length} 个棋子名`);
    } catch {
      toast("复制失败，请检查浏览器剪贴板权限");
    }
  }
};