# ETO6 项目地图（TFT 阵容模拟器）

> 用途：本地运行的云顶之弈（Teamfight Tactics）阵容搭建工具  
> 技术栈：纯前端（HTML + CSS + 原生 JS），无构建工具  
> 数据：静态 `manifest.json` + `assets/` 图片

---

## 1. 目录结构总览

```
B-py/
├── index.html                 # 页面骨架，只负责引入 CSS / JS
├── css/
│   ├── base.css               # 变量、重置、顶部栏、三栏布局
│   ├── board.css              # 棋盘六边形、Flex 区、装备槽
│   └── components.css         # 卡片、棋子/装备库、羁绊、Toast、布局调节器
├── js/
│   ├── traits.js              # 赛季羁绊定义（起源 / 职业）
│   ├── state.js               # 全局状态、工具函数、拖放与棋盘操作
│   ├── render.js              # 所有 DOM 渲染函数
│   ├── data.js                # 资源加载、图片映射、存档/导入导出
│   └── app.js                 # 事件绑定、布局调节、启动入口
├── manifest.json              # 棋子 + 装备清单（由图片扫描生成）
└── assets/                    # 图片资源根目录
    ├── 1费/ ~ 7费/            # 棋子头像（按费用分文件夹）
    ├── 普通装备/ 光明装备/ 神器/ 纹章/ 特殊装备/ 专属装备/
    └── icon/                  # 羁绊 / 定位小图标
```

---

## 2. 启动方式

**必须用 HTTP 服务打开**，不能直接双击 `index.html`（`file://` 会被浏览器 CORS 拦截）。

```bash
cd B-py
python -m http.server 8080
# 或使用 VS Code Live Server
```

然后访问：`http://127.0.0.1:8080/index.html`

---

## 3. 核心数据流

```
manifest.json
    │
    ▼
data.js → loadAssetsFromPython()
    │  - 把 champions / items 扁平化
    │  - 把 image 字段映射成 img
    │  - 从分类名（"1费"）解析 cost
    ▼
state.champions[] / state.items[]
    │
    ▼
render.js → renderAll()
    ├── renderBoard()      # 中间 28 格棋盘
    ├── renderFlex()       # Flex 备用位
    ├── renderEquipped()   # 右侧已装备卡片
    ├── renderLibraries()  # 左侧棋子库 + 装备库
    └── renderSynergies()  # 羁绊统计
```

图片路径约定：
- `manifest.json` 里原始字段是 `"image": "assets/1费/伊莉丝.png"`
- 加载时统一转成 `item.img`，后续所有渲染都使用 `.img`

---

## 4. 全局状态（state.js）

```js
state = {
  champions: [],          // 所有棋子（扁平数组，带 category / cost / img）
  items: [],              // 所有装备（扁平数组，带 category / img）
  board: Array(28).fill(null),  // 棋盘 28 格，每格是 unit 或 null
  flexes: [               // Flex 备用区，最多 4 组
    { name: "Flex1", slots: [null, null, null] },
    { name: "Flex2", slots: [null, null, null] }
  ],
  recommendations: {}     // 推荐装备记录（按 unitId）
}
```

单个棋子单位（unit）结构：

```js
{
  id: "随机uid",
  champId: "伊莉丝",
  name: "伊莉丝",
  img: "assets/1费/伊莉丝.png",
  cost: 1,
  role: "" | "main" | "sub" | "tank",   // 主C / 副C / 主坦
  items: []                             // 已装备的物品数组
}
```

定位（roles）定义在 `state.js`：

```js
roles = {
  main: { label: "主C", badge: "C",  icon: "assets/icon/C.png",  className: "role-main" },
  sub:  { label: "副C", badge: "C2", icon: "assets/icon/C2.png", className: "role-sub" },
  tank: { label: "主坦", badge: "T",  icon: "assets/icon/T.png",  className: "role-tank" }
}
```

---

## 5. 各文件职责详解

### 5.1 index.html
- 只包含 HTML 结构（顶部工具栏、三栏布局、Toast、布局调节面板）
- 通过 `<link>` 引入三个 CSS
- 通过 `<script>` **按顺序**引入五个 JS（有依赖关系，顺序不能乱）

加载顺序：
1. `traits.js`（羁绊数据，无依赖）
2. `state.js`（状态 + 工具）
3. `render.js`（依赖 state）
4. `data.js`（依赖 state + render）
5. `app.js`（依赖以上所有，负责启动）

### 5.2 css/base.css
- CSS 变量（颜色、背景）
- 全局重置、`body` 布局
- 顶部 `.topbar`、按钮 `.btn`
- 三栏 `.layout`、面板 `.panel` 基础样式
- 左侧资源库滚动区域

### 5.3 css/board.css
- 棋盘 `.board` / `.board-row` / `.board-cell`
- 六边形 `.hex` 及 `::before` 裁剪
- 角色底色（主C 金色、副C 蓝色、主坦 绿色）
- 棋子下方三个装备槽 `.board-item-slots`
- Flex 区域样式

### 5.4 css/components.css
- 棋子/装备库 `.tile`
- 右侧已装备卡片 `.champ-card`
- 羁绊列表 `.synergy-test-item`
- Toast 提示
- 布局调节面板 `.tuner-panel`
- 各种小图标、滚动文字、图例等

### 5.5 js/traits.js
- 导出赛季羁绊数据（起源 + 职业）
- 被 `renderSynergies()` 和筛选逻辑使用
- 内容与具体赛季相关，换赛季时主要改这个文件

### 5.6 js/state.js
核心内容：
| 函数 | 作用 |
|------|------|
| `$` | `document.querySelector` 简写 |
| `toast` | 底部提示 |
| `uid` | 生成唯一 id |
| `esc` | HTML 转义 |
| `allUnits` | 返回棋盘 + Flex 上所有单位 |
| `findUnit` / `findLocation` | 按 id 查找单位及其位置 |
| `makeUnit` | 从 champion 创建可放置的 unit |
| `removeUnit` / `putUnit` / `deleteUnitById` | 棋盘增删 |
| `handleDrop` / `bindDrop` | 拖放处理 |
| `addItemToUnit` | 给棋子装装备 |
| `showRolePicker` / `closeRolePicker` | 定位选择弹层 |

### 5.7 js/render.js
| 函数 | 作用 |
|------|------|
| `renderBoard` | 画中间 28 格棋盘 |
| `renderFlex` | 画 Flex 备用区 |
| `renderEquipped` | 画右侧已装备卡片列表 |
| `renderLibraries` | 画左侧棋子库 + 装备库（含筛选） |
| `renderSynergies` | 统计并画羁绊 |
| `renderAll` | 以上全部调用一次 |
| `placeChampionOnBoard` | 点击棋子库直接上阵 |
| `populateTraitFilters` | 填充起源/职业下拉选项 |
| `nameTickerHTML` | 长名字跑马灯 |
| `recommendHTML` | 推荐装备槽 HTML |

### 5.8 js/data.js
| 函数 | 作用 |
|------|------|
| `loadAssetsFromPython` | 拉取 `manifest.json`，映射字段，写入 state，触发 `renderAll` |
| `resolveSavedImages` | 本地存档/导入后，重新把 name 匹配回最新 img |

**重要映射逻辑（已修复）：**
```js
cost: costMap[category] || parseInt(category) || 1,
img: item.img || item.image || item.path || ""
```
因为 `manifest.json` 用的是 `image` 字段，而渲染代码统一用 `img`。

### 5.9 js/app.js
- 所有 DOM 事件绑定（筛选、搜索、新增 Flex、保存、导出、导入、清空）
- 布局调节器（hexSize / sideWidth / boardGap / flexSize）
- 页面启动时调用 `loadAssetsFromPython()`
- 启动时尝试从 `localStorage` 恢复上次阵容

本地存储 key：`ETO6_WEB_V1`

---

## 6. manifest.json 结构

```json
{
  "version": 1,
  "champions": {
    "1费": [ { "id": "伊莉丝", "name": "伊莉丝", "image": "assets/1费/伊莉丝.png" }, ... ],
    "2费": [ ... ],
    ...
  },
  "items": {
    "普通装备": [ { "id": "冕卫", "name": "冕卫", "image": "assets/普通装备/冕卫.png" }, ... ],
    "光明装备": [ ... ],
    "神器": [ ... ],
    "纹章": [ ... ],
    "特殊装备": [ ... ],
    "专属装备": [ ... ]
  }
}
```

生成方式：可用 `tools/generate_manifest.py.py` 扫描 `assets/` 重新生成。

---

## 7. 常见修改场景

| 需求 | 主要修改位置 |
|------|----------------|
| 换赛季棋子/装备图片 | 替换 `assets/` 对应文件夹，重新生成 `manifest.json` |
| 改羁绊逻辑 | `js/traits.js` + `renderSynergies` |
| 改界面颜色/间距 | `css/base.css` 或 `css/components.css` |
| 改棋盘格子大小默认值 | `js/app.js` 里的 `tunerDefaults` |
| 改费用颜色 | `css/board.css` 中 `.hex.cost-1` ~ `.cost-7` |
| 增加新的筛选维度 | `renderLibraries` + 对应 HTML 下拉框 |

---

## 8. 已知注意点

1. **必须用 HTTP 服务打开**，否则 `fetch("./manifest.json")` 会报 CORS / NetworkError。
2. 图片路径区分大小写，文件夹名必须与 `manifest.json` 一致（中文「1费」等）。
3. 早期存在 `api/assets` 与根目录 `assets` 的重复副本，当前静态方案只使用根目录 `assets/`。
4. `loadAssetsFromPython` 名称是历史遗留，实际已改为读静态 `manifest.json`，不再依赖 Python 服务。

---

## 9. 给 AI 的快速定位提示

- 想改**数据加载 / 字段映射** → `js/data.js`
- 想改**拖放、上阵、装备** → `js/state.js`
- 想改**任何界面长什么样** → `js/render.js` + 对应 CSS
- 想改**按钮点击、筛选、保存** → `js/app.js`
- 想改**羁绊内容** → `js/traits.js`
- 想改**整体配色和布局骨架** → `css/base.css`

页面入口永远是 `index.html`，所有逻辑在 `js/` 下按依赖顺序执行，最终由 `app.js` 调用 `loadAssetsFromPython()` 启动。
