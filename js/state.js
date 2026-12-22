/* ===== state.js : 全局状态 + 工具函数 + 棋盘操作 ===== */

const $ = s => document.querySelector(s);

const state = {
  lineupName: "",
  activeFlexIndex: null,
  champions:[],
  items:[],
  board:Array(28).fill(null),
  flexes:[
    {name:"Flex1",slots:Array(3).fill(null)},
    {name:"Flex2",slots:Array(3).fill(null)}
  ],
  recommendations:{}
};

const roles = {
  main:{
    label:"主C",
    badge:"C",
    icon:"assets/icon/C.png",
    className:"role-main"
  },
  sub:{
    label:"副C",
    badge:"C2",
    icon:"assets/icon/C2.png",
    className:"role-sub"
  },
  tank:{
    label:"主坦",
    badge:"T",
    icon:"assets/icon/T.png",
    className:"role-tank"
  }
};

let toastTimer;

/* 当前拖动中的棋子 */
let activeUnitDragId = null;
let unitDropHandled = false;

function toast(message) {
  const el = $("#toast");
  if(!el) return;
  el.textContent = message;
  el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.display = "none";
  },1800);
}

function uid() {
  return Math.random().toString(36).slice(2,11);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g,c=>({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  })[c]);
}

function allUnits() {
  return [
    ...state.board.filter(Boolean),
    ...state.flexes.flatMap(f=>f.slots.filter(Boolean))
  ];
}

function findUnit(id) {
  return allUnits().find(u=>u.id===id);
}

function findLocation(id) {
  const index = state.board.findIndex(u=>u?.id===id);
  if(index>=0) return {type:"board",index};

  for(let fi=0;fi<state.flexes.length;fi++) {
    const si = state.flexes[fi].slots.findIndex(u=>u?.id===id);
    if(si>=0) return {type:"flex",fi,si};
  }
  return null;
}

function makeUnit(champ) {
  return {
    id:uid(),
    champId:champ.id,
    name:champ.name,
    img:champ.img,
    cost:champ.cost,
    role:"",
    isFlex:false,
    items:[]
  };
}

function toggleUnitFlex(id) {
  const u = findUnit(id);
  if(!u) return;
  u.isFlex = !u.isFlex;
  toast(u.isFlex ? `${u.name} 已标记为 Flex` : `${u.name} 已取消 Flex`);
  renderAll();
}

function reindexFlexNames() {
  state.flexes.forEach((f, idx) => {
    f.name = `Flex${idx + 1}`;
  });
}

/* 排序权重：主C(含主C+Flex) > 主坦 > 副C > 无定位固定棋子 > 无定位Flex可变棋子 */
function getUnitSortPriority(u) {
  if(u.role === "main") return 1;
  if(u.role === "tank") return 2;
  if(u.role === "sub") return 3;
  if(!u.isFlex) return 4;
  return 5;
}

function getSortedBoardUnits() {
  const list = [];
  state.board.forEach((u, idx) => {
    if(u) list.push({...u, _boardIdx: idx});
  });
  list.sort((a, b) => {
    const pA = getUnitSortPriority(a);
    const pB = getUnitSortPriority(b);
    if(pA !== pB) return pA - pB;
    const costDiff = (Number(b.cost) || 0) - (Number(a.cost) || 0);
    if(costDiff !== 0) return costDiff;
    return (a._flexOrder ?? a._boardIdx) - (b._flexOrder ?? b._boardIdx);
  });
  return list;
}

function inheritItemsForFlexUnit(newUnit, oldRoleMap) {
  const role = newUnit.role || "";
  if (!["main", "sub", "tank"].includes(role)) return;

  const oldUnit = oldRoleMap[role];
  if (!oldUnit) return;

  // 自身有装备就用自己的；为空则继承原同定位主力的装备
  if (!Array.isArray(newUnit.items) || newUnit.items.length === 0) {
    if (Array.isArray(oldUnit.items) && oldUnit.items.length > 0) {
      newUnit.items = oldUnit.items.map(it => ({ ...it }));
    }
  }

  // 原同定位主力让出主C/副C/主坦身份及装备
  oldUnit.role = "";
  oldUnit.items = [];

  // 同步推荐装备（若新棋子未单独配置）
  [":best", ":alt"].forEach(suffix => {
    const oldKey = oldUnit.id + suffix;
    const newKey = newUnit.id + suffix;
    if (!state.recommendations[newKey] && state.recommendations[oldKey]) {
      state.recommendations[newKey] = state.recommendations[oldKey].map(it => it ? { ...it } : null);
    }
  });
}

/* 用指定 Flex 组替换棋盘上 isFlex === true 的棋子 */
function swapFlexToBoard(flexIndex) {
  const group = state.flexes[flexIndex];
  if (!group) return;

  const flexUnits = (group.slots || []).filter(Boolean).map(u => ({
    ...u,
    items: Array.isArray(u.items) ? u.items.map(it => ({ ...it })) : []
  }));
  const flexBoardIndices = [];
  const displacedUnits = [];

  // 记录原棋盘主力映射
  const oldRoleMap = {};
  state.board.forEach(u => {
    if (u && ["main", "sub", "tank"].includes(u.role)) {
      oldRoleMap[u.role] = u;
    }
  });

  state.board.forEach((u, idx) => {
    if (u && u.isFlex) {
      flexBoardIndices.push(idx);
      displacedUnits.push({
        ...u,
        isFlex: true,
        items: Array.isArray(u.items) ? u.items.map(it => ({ ...it })) : []
      });
    }
  });

  if (!flexBoardIndices.length) {
    toast("棋盘上没有标记为 Flex 的可变棋子");
    return;
  }
  if (!flexUnits.length) {
    toast(`${group.name} 中没有可替换的棋子`);
    return;
  }

  const incoming = flexUnits.map((u, i) => {
    const nextU = {
      ...u,
      isFlex: true,
      _flexOrder: i
    };
    if (["main", "sub", "tank"].includes(nextU.role)) {
      inheritItemsForFlexUnit(nextU, oldRoleMap);
    } else {
      const targetBoardIdx = flexBoardIndices[i];
      const targetUnit = targetBoardIdx !== undefined ? state.board[targetBoardIdx] : null;
      if (targetUnit) {
        if (!nextU.role && targetUnit.role) nextU.role = targetUnit.role;
        if ((!nextU.items || nextU.items.length === 0) && Array.isArray(targetUnit.items) && targetUnit.items.length > 0) {
          nextU.items = targetUnit.items.map(it => ({ ...it }));
        }
      }
    }
    return nextU;
  });

  flexBoardIndices.forEach((boardIdx, i) => {
    state.board[boardIdx] = i < incoming.length ? incoming[i] : null;
  });

  if (incoming.length > flexBoardIndices.length) {
    for (let i = flexBoardIndices.length; i < incoming.length; i++) {
      const emptyIdx = state.board.findIndex(slot => slot === null);
      if (emptyIdx !== -1) state.board[emptyIdx] = incoming[i];
    }
  }

  const slotLen = group.slots.length;
  const nextSlots = Array(slotLen).fill(null);
  displacedUnits.forEach((u, i) => {
    delete u._flexOrder;
    if (i < slotLen) nextSlots[i] = u;
    else nextSlots.push(u);
  });
  group.slots = nextSlots;

  state.activeFlexIndex = flexIndex;
  toast(`已使用 ${group.name} 替换棋盘可变棋子`);
  renderAll();
}

function payload(e,data) {
  e.dataTransfer.setData("application/json",JSON.stringify(data));
  e.dataTransfer.effectAllowed = "move";
}

function getPayload(e) {
  try {
    return JSON.parse(e.dataTransfer.getData("application/json"));
  } catch {
    return null;
  }
}

function removeUnit(loc) {
  if(!loc) return null;
  if(loc.type==="board") {
    const u = state.board[loc.index];
    state.board[loc.index] = null;
    return u;
  }
  const u = state.flexes[loc.fi].slots[loc.si];
  state.flexes[loc.fi].slots[loc.si] = null;
  return u;
}

function putUnit(loc,u) {
  if(loc.type==="board") state.board[loc.index] = u;
  else state.flexes[loc.fi].slots[loc.si] = u;
}

function deleteUnitById(id) {
  const loc = findLocation(id);
  if(!loc) return false;
  const removed = removeUnit(loc);
  if(!removed) return false;
  delete state.recommendations[id+":best"];
  delete state.recommendations[id+":alt"];
  return true;
}

/* 棋子拖出棋盘和Flex后自动删除 */
function handleUnitDragEnd(id,e) {
  if(activeUnitDragId !== id) return;
  const handled = unitDropHandled;
  activeUnitDragId = null;
  unitDropHandled = false;
  if(handled) return;

  const under = document.elementFromPoint(e.clientX,e.clientY);
  if(under?.closest(".board-cell,.hex,.flex-slot,.board-item-slot,.board-unit-item")) {
    return;
  }

  if(deleteUnitById(id)) {
    renderAll();
    toast("棋子已移除");
  }
}

function addItemToUnit(unit,item) {
  if(!unit || !item) return;
  if(unit.items.length>=3) {
    toast("每个棋子最多装备3件");
    return;
  }
  unit.items.push({...item});
}

/* 统一处理棋子、装备的拖放 */
function handleDrop(e,target) {
  e.preventDefault();
  const p = getPayload(e);
  if(!p) return;

  const unit = target.type==="board"
    ? state.board[target.index]
    : state.flexes[target.fi].slots[target.si];

  if(p.type==="champion") {
    const champ = state.champions.find(c=>c.id===p.id);
    if(!champ) return;
    if(unit) {
      toast("目标格已有棋子");
      return;
    }
    putUnit(target,makeUnit(champ));
    renderAll();
    return;
  }

  if(p.type==="unit") {
    const from = findLocation(p.id);
    if(!from) return;
    const moving = removeUnit(from);
    if(unit) putUnit(from,unit);
    putUnit(target,moving);
    unitDropHandled = true;
    renderAll();
    return;
  }

  if(p.type==="item") {
    const item = state.items.find(i=>i.id===p.id);
    if(!unit) {
      toast("请先放置棋子");
      return;
    }
    addItemToUnit(unit,item);
    renderAll();
    return;
  }

  if(p.type==="equippedItem") {
    const from = findUnit(p.unitId);
    if(!from || !unit || from.id===unit.id) return;
    if(unit.items.length>=3) {
      toast("目标棋子装备已满");
      return;
    }
    const [item] = from.items.splice(p.index,1);
    unit.items.push(item);
    renderAll();
  }
}

function bindDrop(el,target) {
  el.addEventListener("dragover",e=>{
    e.preventDefault();
    el.classList.add("drag-over");
  });
  el.addEventListener("dragleave",()=>{
    el.classList.remove("drag-over");
  });
  el.addEventListener("drop",e=>{
    el.classList.remove("drag-over");
    handleDrop(e,target);
  });
}

/* 双击棋子：弹出定位与 Flex 选择 */
let activeRolePicker = null;

function closeRolePicker() {
  if(activeRolePicker) {
    activeRolePicker.remove();
    activeRolePicker = null;
  }
}

function showRolePicker(unit,target) {
  closeRolePicker();
  const picker = document.createElement("div");
  picker.className = "role-picker";
  picker.innerHTML = `
    <button class="pick-main" data-role="main">主C</button>
    <button class="pick-sub" data-role="sub">副C</button>
    <button class="pick-tank" data-role="tank">主坦</button>
    <button class="pick-flex ${unit.isFlex ? "active" : ""}" data-action="flex">Flex</button>
    <button class="pick-clear" data-role="">清除</button>
  `;
  document.body.appendChild(picker);
  activeRolePicker = picker;

  const rect = target.getBoundingClientRect();
  let left = rect.left + rect.width / 2 - picker.offsetWidth / 2;
  let top = rect.bottom + 24;
  left = Math.max(5,Math.min(left,window.innerWidth - picker.offsetWidth - 5));
  if(top + picker.offsetHeight > window.innerHeight - 5) {
    top = rect.top - picker.offsetHeight - 10;
  }
  picker.style.left = left + "px";
  picker.style.top = Math.max(5,top) + "px";

  picker.querySelectorAll("[data-role]").forEach(button=>{
    button.onclick = e=>{
      e.stopPropagation();
      const currentUnit = findUnit(unit.id);
      if(currentUnit) {
        currentUnit.role = button.dataset.role;
        if(button.dataset.role === "") currentUnit.isFlex = false;
        toast(button.dataset.role
          ? `已设置为${roles[button.dataset.role].label}`
          : "已清除定位与Flex"
        );
      }
      closeRolePicker();
      renderAll();
    };
  });

  const flexBtn = picker.querySelector('[data-action="flex"]');
  if(flexBtn) {
    flexBtn.onclick = e=>{
      e.stopPropagation();
      const currentUnit = findUnit(unit.id);
      if(currentUnit) {
        currentUnit.isFlex = !currentUnit.isFlex;
        toast(currentUnit.isFlex
          ? `已开启 ${currentUnit.name} 的 Flex 标记`
          : `已关闭 ${currentUnit.name} 的 Flex 标记`
        );
      }
      closeRolePicker();
      renderAll();
    };
  }

  setTimeout(()=>{
    document.addEventListener("click",function outsideClick(e){
      if(!activeRolePicker) {
        document.removeEventListener("click",outsideClick);
        return;
      }
      if(!activeRolePicker.contains(e.target)) {
        closeRolePicker();
        document.removeEventListener("click",outsideClick);
      }
    });
  },0);
}