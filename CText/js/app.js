(() => {
  "use strict";

  const cfg = window.CLOUDCLIPBOARD_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const els = {
    sync: $("syncState"), syncLabel: $("connectionLabel"), title: $("textTitle"),
    content: $("textContent"), count: $("charCount"), draft: $("draftStatus"),
    save: $("saveButton"), paste: $("pasteButton"), records: $("records"),
    recordCount: $("recordCount"), search: $("searchInput"), clear: $("clearButton"),
    share: $("shareButton"), shareDialog: $("shareDialog"), shareUrl: $("shareUrl"),
    copyShare: $("copyShareButton"), theme: $("themeButton"), toast: $("toastRegion"),
    confirm: $("confirmDialog"), confirmTitle: $("confirmTitle"),
    confirmMessage: $("confirmMessage"), cancelConfirm: $("cancelConfirm"),
    acceptConfirm: $("acceptConfirm")
  };

  let supabase = null;
  let rows = [];
  let refreshTimer = null;
  let pendingConfirm = null;
  let isSaving = false;
  let lastSignature = "";

  function getCredentials() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    return {
      boardId: hash.get("board") || cfg.boardId,
      accessKey: hash.get("key") || cfg.accessKey
    };
  }

  function toast(message) {
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    els.toast.appendChild(node);
    setTimeout(() => node.remove(), 3200);
  }

  function setConnection(state, message) {
    els.sync.className = "sync-state " + state;
    els.sync.querySelector("span").textContent = message;
    els.syncLabel.textContent = state === "online" ? "Connected" : "Connection";
  }

  function formatDate(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit"
    }).format(d);
  }

  function escapeText(value) {
    return String(value ?? "");
  }

  function render() {
    const keyword = els.search.value.trim().toLowerCase();
    const filtered = rows.filter((r) =>
      (r.title || "").toLowerCase().includes(keyword) ||
      (r.content || "").toLowerCase().includes(keyword)
    );
    els.recordCount.textContent = String(rows.length);
    els.records.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state glass";
      const icon = document.createElement("div");
      icon.className = "empty-icon";
      icon.textContent = "✳";
      const strong = document.createElement("strong");
      strong.textContent = keyword ? "没有找到匹配记录" : "还没有记录";
      const p = document.createElement("p");
      p.textContent = keyword ? "试试其他关键词。" : "保存第一条文本，它就会出现在这里。";
      empty.append(icon, strong, p);
      els.records.appendChild(empty);
      return;
    }

    for (const record of filtered) {
      const card = document.createElement("article");
      card.className = "record-card";

      const top = document.createElement("div");
      top.className = "record-top";
      const title = document.createElement("div");
      title.className = "record-title";
      title.textContent = record.title || "未命名文本";
      const date = document.createElement("time");
      date.className = "record-date";
      date.textContent = formatDate(record.created_at);
      top.append(title, date);

      const content = document.createElement("p");
      content.className = "record-content";
      content.textContent = escapeText(record.content);

      const actions = document.createElement("div");
      actions.className = "record-actions";
      const left = document.createElement("div");
      left.className = "record-actions-left";

      const copy = document.createElement("button");
      copy.className = "mini-button";
      copy.textContent = "复制文本";
      copy.addEventListener("click", () => copyText(record.content));

      const use = document.createElement("button");
      use.className = "mini-button";
      use.textContent = "放入编辑框";
      use.addEventListener("click", () => {
        els.title.value = record.title || "";
        els.content.value = record.content || "";
        updateCounter();
        els.content.focus();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      const del = document.createElement("button");
      del.className = "mini-button delete";
      del.textContent = "删除";
      del.addEventListener("click", () => askConfirm(
        "删除这条记录？", "删除后无法恢复。", () => deleteRecord(record.id)
      ));

      left.append(copy, use);
      actions.append(left, del);
      card.append(top, content, actions);
      els.records.appendChild(card);
    }
  }

  function updateCounter() {
    els.count.textContent = `${els.content.value.length.toLocaleString("zh-CN")} / 20,000`;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("已复制到剪贴板");
    } catch {
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      const ok = document.execCommand("copy");
      helper.remove();
      toast(ok ? "已复制到剪贴板" : "复制失败，请手动选择文本");
    }
  }

  async function rpc(name, args = {}) {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    return data;
  }

  async function loadRecords(showError = true) {
    try {
      const { boardId, accessKey } = getCredentials();
      const data = await rpc("cc_list", { p_board_id: boardId, p_access_key: accessKey });
      rows = Array.isArray(data) ? data : [];
      const signature = JSON.stringify(rows);
      if (signature !== lastSignature) {
        lastSignature = signature;
        render();
      }
      setConnection("online", "已同步");
      return true;
    } catch (error) {
      setConnection("offline", "连接失败");
      if (showError) toast("读取失败：" + (error.message || "请检查 Supabase 配置"));
      return false;
    }
  }

  async function saveRecord() {
    const content = els.content.value.trim();
    if (!content) return toast("请先输入要保存的文本");
    if (isSaving) return;
    isSaving = true;
    els.save.disabled = true;
    els.draft.textContent = "正在保存到云端…";
    try {
      const { boardId, accessKey } = getCredentials();
      await rpc("cc_add", {
        p_board_id: boardId,
        p_access_key: accessKey,
        p_title: els.title.value.trim(),
        p_content: content
      });
      els.title.value = "";
      els.content.value = "";
      updateCounter();
      els.draft.textContent = "已保存到云端";
      toast("保存成功，其他设备很快就能看到");
      await loadRecords(false);
    } catch (error) {
      els.draft.textContent = "保存失败";
      toast("保存失败：" + (error.message || "请检查配置"));
    } finally {
      isSaving = false;
      els.save.disabled = false;
    }
  }

  async function deleteRecord(id) {
    try {
      const { boardId, accessKey } = getCredentials();
      await rpc("cc_delete", { p_board_id: boardId, p_access_key: accessKey, p_record_id: id });
      toast("记录已删除");
      await loadRecords(false);
    } catch (error) { toast("删除失败：" + error.message); }
  }

  async function clearRecords() {
    try {
      const { boardId, accessKey } = getCredentials();
      await rpc("cc_clear", { p_board_id: boardId, p_access_key: accessKey });
      toast("历史记录已清空");
      await loadRecords(false);
    } catch (error) { toast("清空失败：" + error.message); }
  }

  function askConfirm(title, message, action) {
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    pendingConfirm = action;
    els.confirm.showModal();
  }

  async function pasteFromClipboard() {
    try {
      if (!navigator.clipboard?.readText) throw new Error("浏览器不支持直接读取");
      const text = await navigator.clipboard.readText();
      if (!text) return toast("剪贴板当前没有文本");
      els.content.value = text.slice(0, 20000);
      updateCounter();
      els.content.focus();
      toast("已粘贴到编辑框");
    } catch {
      toast("浏览器限制读取剪贴板，请在文本框中使用系统粘贴快捷键");
      els.content.focus();
    }
  }

  function shareSpace() {
    const { boardId, accessKey } = getCredentials();
    const url = new URL(location.href);
    url.hash = new URLSearchParams({ board: boardId, key: accessKey }).toString();
    els.shareUrl.value = url.toString();
    els.shareDialog.showModal();
  }

  function setTheme(theme) {
    document.documentElement.classList.toggle("light", theme === "light");
    localStorage.setItem("cc-theme", theme);
  }

  function init() {
    const { boardId, accessKey } = getCredentials();
    if (!cfg.supabaseUrl || cfg.supabaseUrl.includes("YOUR-PROJECT") ||
        !cfg.supabaseAnonKey || cfg.supabaseAnonKey.includes("YOUR_SUPABASE") ||
        !boardId || boardId.includes("YOUR_BOARD") ||
        !accessKey || accessKey.includes("REPLACE_WITH")) {
      setConnection("offline", "需要配置");
      toast("请先编辑 js/config.js，填入 Supabase 和共享空间配置");
      return;
    }
    if (!window.supabase?.createClient) {
      setConnection("offline", "SDK 加载失败");
      toast("Supabase SDK 加载失败，请检查网络");
      return;
    }
    supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    loadRecords();
    refreshTimer = setInterval(() => loadRecords(false), 4000);
  }

  els.content.addEventListener("input", updateCounter);
  els.save.addEventListener("click", saveRecord);
  els.paste.addEventListener("click", pasteFromClipboard);
  els.search.addEventListener("input", render);
  els.clear.addEventListener("click", () => {
    if (!rows.length) return toast("当前没有记录");
    askConfirm("清空全部记录？", `将删除共享空间中的 ${rows.length} 条记录，且无法恢复。`, clearRecords);
  });
  els.share.addEventListener("click", shareSpace);
  els.copyShare.addEventListener("click", () => copyText(els.shareUrl.value));
  els.cancelConfirm.addEventListener("click", () => els.confirm.close());
  els.acceptConfirm.addEventListener("click", async () => {
    const action = pendingConfirm;
    pendingConfirm = null;
    els.confirm.close();
    if (action) await action();
  });
  els.theme.addEventListener("click", () => {
    setTheme(document.documentElement.classList.contains("light") ? "dark" : "light");
  });

  setTheme(localStorage.getItem("cc-theme") || "dark");
  window.addEventListener("beforeunload", () => clearInterval(refreshTimer));
  init();
})();
