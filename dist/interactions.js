(() => {
  // src/note-relations.js
  function relationGroups(links = {}) {
    const unique = (rows) => [...new Map((rows || []).map((row) => [row.id, row])).values()];
    const visible = (rows) => unique(rows).filter((note) => note && !note.deleted);
    const annotations = visible(links.annotations), annotationIds = new Set(annotations.map((note) => note.id));
    const outgoing = visible(links.outgoing), incoming = visible(links.incoming).filter((note) => !annotationIds.has(note.id));
    return { annotations, outgoing, incoming, count: annotations.length + outgoing.length + incoming.length };
  }

  // src/display-preferences.js
  function applyDisplayPreferences(value) {
    const p = window.MemoCore.displayPreferences(value), body = document.body;
    window.MemoAccent?.apply(p.accentTheme);
    const local = p.font.startsWith("local:") ? p.font.slice(6) : "";
    const pingfang = /^PingFang SC (Thin|Ultralight|Light|Regular|Medium|Semibold)$/i.exec(local), weights = { thin: 200, ultralight: 100, light: 300, regular: 400, medium: 500, semibold: 600 };
    const fonts = { default: "var(--fl-font-memo)", harmony: '"Fomo HarmonyOS Sans","HarmonyOS Sans SC","Microsoft YaHei",sans-serif', "source-han": '"Fomo Source Han Sans","Source Han Sans CN","Noto Sans CJK SC","Microsoft YaHei",sans-serif', system: '-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif', serif: '"Songti SC","SimSun",serif' };
    const windows = /Windows/i.test(navigator.userAgent);
    body.style.setProperty("--memo-font-family", pingfang ? '"PingFang SC","Microsoft YaHei",sans-serif' : local ? `"${local.replace(/["\\]/g, "\\$&")}","Microsoft YaHei",sans-serif` : fonts[p.font] || fonts.default);
    body.style.setProperty("--memo-font-weight", String(pingfang ? weights[pingfang[1].toLowerCase()] : 400));
    body.style.setProperty("--memo-font-color", body.classList.contains("dark") ? p.fontColorDark : p.fontColorLight);
    body.dataset.displayFont = p.font;
    body.classList.toggle("system-font-sidebar", p.font === "system");
    body.classList.toggle("system-font-win", p.font === "system" && windows);
    body.style.setProperty("--memo-font-size", p.fontSize + "px");
    body.style.setProperty("--memo-tag-font-size", ({ 13: 11, 14: 12, 15: 13, 16: 14, 20: 16, 24: 18, 28: 20, 32: 22 }[p.fontSize] || p.fontSize - 2) + "px");
    body.style.setProperty("--memo-line-height", String(p.lineHeight === 1.8 ? 1.75 : p.lineHeight));
    const listPad = { 13: 20, 14: 22, 15: 24, 16: 26, 20: 32, 24: 36, 28: 40, 32: 44 };
    body.style.setProperty("--memo-ul-padding-left", (listPad[p.fontSize] || 22) + "px");
    body.classList.toggle("heatmap-hidden", !p.showHeatmap);
    body.classList.toggle("note-sources-visible", p.showSources);
    document.querySelectorAll("[data-structured-editor]").forEach((node) => node.memoEditor?.setSpellcheck?.(p.spellcheck));
    document.querySelectorAll(".ProseMirror").forEach((node) => node.setAttribute("spellcheck", String(p.spellcheck)));
  }
  function sourceLabel(m) {
    return { direct: "\u76F4\u63A5\u8BB0\u5F55", annotation: "\u5F15\u7528", reflection: "\u8054\u60F3", import: "\u5BFC\u5165" }[window.MemoCore.sourceOf(m)];
  }
  function referenceGroup(root, label, fold) {
    if (!fold) return root;
    const group = document.createElement("details");
    group.className = "reference-fold";
    const summary = document.createElement("summary");
    summary.textContent = label;
    const content = document.createElement("div");
    content.className = "reference-fold-content";
    group.append(summary, content);
    root.append(group);
    return content;
  }

  // src/feedback.js
  function createFeedback(root) {
    let timer = null, current = null;
    const stop = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (current?.deadline) {
        current.remaining = Math.max(0, current.deadline - Date.now());
        current.deadline = 0;
      }
    };
    const hide = () => {
      stop();
      if (root.contains(document.activeElement)) document.activeElement.blur();
      root.hidden = true;
      current = null;
    };
    const schedule = () => {
      stop();
      if (!current || current.running || root.matches(":hover") || root.contains(document.activeElement)) return;
      current.deadline = Date.now() + current.remaining;
      timer = setTimeout(hide, current.remaining);
    };
    const hostObserver = new MutationObserver(() => {
      const host = root.parentElement;
      if (host?.tagName === "DIALOG" && !host.open) {
        hostObserver.disconnect();
        document.body.append(root);
        schedule();
      }
    });
    function show(message, undo, options2 = {}) {
      stop();
      const keepFocus = root.querySelector("#undoAction") === document.activeElement, retained = !undo && current?.action && !current.action.used ? current.action : null, action = undo ? { run: undo, label: options2.actionLabel || "\u64A4\u9500", used: false } : retained;
      const host = document.querySelector("dialog[open]:not(#lightbox)") || document.body;
      hostObserver.disconnect();
      if (root.parentElement !== host) host.append(root);
      if (host.tagName === "DIALOG") hostObserver.observe(host, { attributes: true, attributeFilter: ["open"] });
      const item = { action, error: !!options2.error, remaining: action ? 12e3 : options2.error ? 1e4 : 4e3, deadline: 0, running: false };
      current = item;
      root.replaceChildren();
      root.dataset.kind = item.error ? "error" : "success";
      root.setAttribute("aria-live", item.error ? "assertive" : "polite");
      root.setAttribute("aria-atomic", "true");
      const text = document.createElement("span");
      text.className = "toast-message";
      text.textContent = message;
      root.append(text);
      if (action) {
        const button = document.createElement("button");
        button.id = "undoAction";
        button.textContent = retained ? "\u64A4\u9500\u4E0A\u6B21\u64CD\u4F5C" : action.label;
        button.onclick = async () => {
          if (action.used || item.running) return;
          action.used = true;
          item.running = true;
          stop();
          button.disabled = true;
          button.textContent = "\u6B63\u5728\u64A4\u9500\u2026";
          try {
            const result = await action.run();
            if (result === false || current !== item && current?.error) {
              action.used = false;
              show(current !== item && current?.error ? root.querySelector(".toast-message").textContent : "\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5", action.run, { error: true, actionLabel: "\u91CD\u8BD5\u64A4\u9500" });
            } else if (current === item) show("\u64CD\u4F5C\u5DF2\u64A4\u9500");
          } catch (error) {
            action.used = false;
            show("\u64A4\u9500\u5931\u8D25\uFF1A" + error.message, action.run, { error: true, actionLabel: "\u91CD\u8BD5\u64A4\u9500" });
          }
        };
        root.append(button);
      }
      const close = document.createElement("button");
      close.id = "dismissToast";
      close.type = "button";
      close.setAttribute("aria-label", "\u5173\u95ED\u63D0\u793A");
      close.innerHTML = window.memoIcons.close;
      close.onclick = hide;
      root.append(close);
      root.hidden = false;
      if (retained && keepFocus) root.querySelector("#undoAction").focus({ preventScroll: true });
      schedule();
    }
    root.addEventListener("pointerenter", stop);
    root.addEventListener("pointerleave", schedule);
    root.addEventListener("focusin", stop);
    root.addEventListener("focusout", () => queueMicrotask(schedule));
    return { show, hide, clearInformational: () => {
      if (current && !current.action && !current.error && !current.running) hide();
    } };
  }

  // src/share-basic-layouts.js
  var localDay = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}` : "";
  };
  function applyBasicShareLayout(root, m, template, settings, api, escape2, icon2) {
    if (!["plain", "letter", "ink", "excerpt"].includes(template.id)) return;
    const state = api.state(), memos = state.memos.filter((note) => !note.deleted), days = MemoCore.usedDayCount(state);
    const stat = memos.length + " MEMOS \xB7 " + days + " DAYS", created = new Date(m.created), year = created.getFullYear(), month = String(created.getMonth() + 1).padStart(2, "0"), day = String(created.getDate()).padStart(2, "0");
    const date = year + "/" + month + "/" + day, profile = escape2(api.state().profile || "\u6211\u7684\u7B14\u8BB0");
    let header = root.querySelector(".share-card-header");
    if (!header) {
      header = document.createElement("header");
      header.className = "share-card-header";
      root.prepend(header);
    }
    const footer = root.querySelector(".share-card-footer");
    if (template.id === "plain" || template.id === "ink") {
      header.innerHTML = '<span class="share-basic-time">' + date + "</span>";
      footer.innerHTML = '<div class="share-basic-info">' + (settings.brand ? '<b class="share-basic-brand">Fomo</b>' : "") + (settings.personal ? '<div class="share-basic-author">' + profile + '</div><div class="share-basic-stat">' + stat + "</div>" : "") + "</div>";
      if (settings.personal) {
        const heatmap = document.createElement("div");
        heatmap.className = "share-mini-heatmap";
        heatmap.setAttribute("aria-hidden", "true");
        const counts = /* @__PURE__ */ new Map();
        for (const memo of memos) {
          const key = localDay(memo.created);
          counts.set(key, (counts.get(key) || 0) + 1);
        }
        const latest = Math.max(created.getTime(), ...memos.map((note) => new Date(note.created).getTime()).filter(Number.isFinite));
        for (let index = 0; index < 49; index++) {
          const date2 = new Date(latest);
          date2.setDate(date2.getDate() - 48 + index);
          const count = counts.get(localDay(date2)) || 0, cell = document.createElement("span");
          cell.style.backgroundColor = count > 3 ? "#459d78" : count > 1 ? "#70bd9b" : count ? "#aad9c5" : template.id === "ink" ? "#333b37" : "#e6eeea";
          heatmap.append(cell);
        }
        footer.append(heatmap);
      }
      if (!settings.brand && !settings.personal) footer.replaceChildren();
    }
    if (template.id === "letter") {
      header.innerHTML = (settings.brand ? '<b class="share-letter-brand">Fomo</b>' : "<span></span>") + "<span>" + date + "</span>";
      footer.innerHTML = settings.personal ? '<span class="share-stat-line"></span><span class="share-basic-stat">' + stat + '</span><span class="share-stat-line"></span>' : "";
    }
    if (template.id === "excerpt") {
      const chapter = [...memos].sort((a, b) => new Date(a.created) - new Date(b.created)).findIndex((note) => note.id === m.id) + 1;
      header.innerHTML = '<span class="share-excerpt-quote">' + icon2("quote") + "</span>" + (settings.personal ? "<b>Chapter. " + chapter + "</b>" : "<span></span>") + '<span class="share-excerpt-quote share-excerpt-quote-end">' + icon2("quote") + "</span>";
      footer.innerHTML = (settings.brand ? '<b class="share-excerpt-brand">Fomo</b>' : "") + (settings.personal ? '<div class="share-basic-author">' + profile + "</div>" : "") + '<div class="share-excerpt-date">' + year + "." + month + "." + day + "</div>";
    }
  }

  // src/share-decoration.js
  function drawPaper(context, width, height, layout) {
    if (layout === "light") {
      const wash = context.createLinearGradient(0, 0, width * 0.7, Math.min(height, 640));
      wash.addColorStop(0, "#f4ebec");
      wash.addColorStop(0.48, "#f4f1ee");
      wash.addColorStop(1, "#eaf2f3");
      context.fillStyle = wash;
      context.fillRect(0, 0, width, height);
    }
    if (!["memo", "journal", "excerpt"].includes(layout)) return;
    let seed = 2147;
    const random = () => {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < width * height / 5; i++) {
      context.fillStyle = random() > 0.5 ? "rgba(94,77,43,.035)" : "rgba(255,255,255,.3)";
      context.fillRect(random() * width, random() * height, random() * 0.8 + 0.2, 0.5);
    }
  }
  function drawBorder(context, rect, origin, side, style) {
    const size = parseFloat(style["border" + side + "Width"]), kind = style["border" + side + "Style"];
    if (!size || kind === "none" || kind === "hidden") return;
    const x = rect.left - origin.left, y = rect.top - origin.top, w = rect.width, h = rect.height;
    const horizontal = side === "Top" || side === "Bottom", edge = side === "Bottom" ? y + h - size : side === "Right" ? x + w - size : horizontal ? y : x;
    const stripe = (offset, thickness) => {
      context.fillStyle = style["border" + side + "Color"];
      if (horizontal) context.fillRect(x, edge + offset, w, thickness);
      else context.fillRect(edge + offset, y, thickness, h);
    };
    if (kind === "double" && size >= 3) {
      stripe(0, size / 3);
      stripe(size * 2 / 3, size / 3);
      return;
    }
    if (kind === "dashed" || kind === "dotted") {
      context.save();
      context.strokeStyle = style["border" + side + "Color"];
      context.lineWidth = size;
      context.setLineDash(kind === "dotted" ? [size, size * 2] : [size * 4, size * 3]);
      context.beginPath();
      if (horizontal) {
        context.moveTo(x, edge + size / 2);
        context.lineTo(x + w, edge + size / 2);
      } else {
        context.moveTo(edge + size / 2, y);
        context.lineTo(edge + size / 2, y + h);
      }
      context.stroke();
      context.restore();
      return;
    }
    stripe(0, size);
  }
  function drawFlower(context, rect, origin) {
    const x = rect.left - origin.left + rect.width / 2, y = rect.top - origin.top + 18;
    context.save();
    context.strokeStyle = "#46534a";
    context.lineWidth = 1.3;
    context.beginPath();
    context.moveTo(x, y + 9);
    context.lineTo(x, y + 28);
    context.stroke();
    context.fillStyle = "#60b38e";
    for (let n = 0; n < 6; n++) {
      const angle = n * Math.PI / 3;
      context.beginPath();
      context.arc(x + Math.cos(angle) * 7, y + Math.sin(angle) * 7, 5, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
    context.fillStyle = "#fff8df";
    context.beginPath();
    context.arc(x, y, 4, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.restore();
  }
  function drawTicket(context, rect, origin) {
    context.save();
    context.fillStyle = "#555";
    let x = rect.left - origin.left;
    const end = x + rect.width, y = rect.top - origin.top;
    for (let n = 0; x < end; n++) {
      const width = [1, 1, 2, 1, 3, 1, 2, 2, 1, 1, 3][n % 11];
      context.fillRect(x, y, Math.min(width, end - x), rect.height);
      x += width + (n % 3 === 0 ? 2 : 1);
    }
    context.restore();
  }
  function cutTicketEdges(context, width, height) {
    context.save();
    context.globalCompositeOperation = "destination-out";
    for (let x = 10; x < width; x += 23) {
      for (const y of [0, height]) {
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();
  }

  // src/share-image.js
  var templates = [
    { id: "daily", name: "\u65E5\u7B7E", paper: "#ecd896", ink: "#b1731c", accent: "#b1731c", layout: "daily" },
    { id: "ticket", name: "\u7968\u6839", paper: "#f2f2f2", ink: "#2e2e2e", accent: "#777777", layout: "ticket" },
    { id: "journal", name: "\u624B\u672D", paper: "#f8f7f0", ink: "#323232", accent: "#73734b", layout: "journal" },
    { id: "memo", name: "\u5907\u5FD8", paper: "#faf8f1", ink: "#585854", accent: "#d7b739", layout: "memo" },
    { id: "plain", name: "\u7D20\u767D", paper: "#ffffff", ink: "#454545", accent: "#5783f7", layout: "plain" },
    { id: "letter", name: "\u7A7A\u7B3A", paper: "#ffffff", ink: "#454545", accent: "#5783f7", layout: "letter" },
    { id: "ink", name: "\u58A8\u8272", paper: "#202020", ink: "#d9d9d9", accent: "#2b88d8", layout: "ink" },
    { id: "excerpt", name: "\u65AD\u7AE0", paper: "#f5f2ed", ink: "#141817", accent: "#141817", layout: "excerpt" },
    { id: "bloom", name: "\u751F\u82B1", paper: "#d5f0e4", ink: "#454545", accent: "#5783f7", layout: "bloom" },
    { id: "gold", name: "\u9ED1\u91D1", paper: "#202020", ink: "#e4ddb3", accent: "#e4ddb3", layout: "gold" },
    { id: "old", name: "\u65E7\u9875", paper: "#fffcf7", ink: "#563a17", accent: "#ad9e88", layout: "old" },
    { id: "light", name: "\u6D6E\u5149", paper: "#f2efef", ink: "#323232", accent: "#999999", layout: "light" }
  ];
  var $ = (selector) => document.querySelector(selector);
  var escape = (value) => window.MemoMarkup.escape(String(value));
  var icon = (name) => window.memoIcons[name] || "";
  var defaults = { personal: true, brand: true, tags: true, fontSize: 16 };
  var storageKey = "writeboom-share-image-options";
  var dateParts = (value) => {
    const d = new Date(value);
    return { day: String(d.getDate()).padStart(2, "0"), month: String(d.getMonth() + 1).padStart(2, "0"), year: d.getFullYear() };
  };
  function options(key = storageKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "{}");
      return { ...defaults, ...Object.fromEntries(["personal", "brand", "tags"].filter((k) => typeof saved[k] === "boolean").map((k) => [k, saved[k]])), fontSize: Number.isInteger(Number(saved.fontSize)) && Number(saved.fontSize) >= 14 && Number(saved.fontSize) <= 20 ? Number(saved.fontSize) : 16 };
    } catch {
      return { ...defaults };
    }
  }
  function imageReady(image) {
    return new Promise((resolve, reject) => {
      if (image.complete && image.naturalWidth) return resolve();
      const timeout = setTimeout(() => reject(Error("\u56FE\u7247\u8BFB\u53D6\u8D85\u65F6\uFF0C\u8BF7\u91CD\u8BD5")), 1e4);
      image.onload = () => {
        clearTimeout(timeout);
        resolve();
      };
      image.onerror = () => {
        clearTimeout(timeout);
        reject(Error("\u7B14\u8BB0\u56FE\u7247\u65E0\u6CD5\u8BFB\u53D6\uFF0C\u8BF7\u91CD\u8BD5"));
      };
    });
  }
  function fillRect(context, rect, origin, color, radius = 0) {
    if (!color || color === "transparent" || color === "rgba(0, 0, 0, 0)") return;
    context.fillStyle = color;
    if (radius > 0) {
      context.beginPath();
      context.roundRect(rect.left - origin.left, rect.top - origin.top, rect.width, rect.height, Math.min(radius, rect.width / 2, rect.height / 2));
      context.fill();
    } else context.fillRect(rect.left - origin.left, rect.top - origin.top, rect.width, rect.height);
  }
  async function renderImage(m, api, template, settings, thumbnail = false) {
    const root = document.createElement("article");
    root.className = "share-document";
    root.dataset.layout = template.layout;
    root.style.cssText = `--share-paper:${template.paper};--share-ink:${template.ink};--share-accent:${template.accent};--share-font-size:${settings.fontSize}px`;
    const { day, month, year } = dateParts(m.created), brand = settings.brand ? '<span class="share-brand">' + icon("back") + "<b>Fomo</b></span>" : "<span></span>";
    const symbols = settings.brand ? '<span class="share-symbols">' + icon("hash") + icon("insight") + icon("sparkles") + "</span>" : "";
    root.innerHTML = `<header class="share-card-header">${brand}${symbols}</header><div class="share-card-date">${escape(day)} <small>/ ${escape(month)}<span>${escape(year)}</span></small></div><div class="share-quote">${icon("quote")}</div><div class="share-card-body">${api.rich(m)}</div><div class="share-card-images"></div><footer class="share-card-footer">${settings.personal ? '<div class="share-author">' + escape(api.state().profile || "\u6211\u7684\u7B14\u8BB0") + '</div><div class="share-date">' + year + "." + month + "." + day + " / " + api.state().memos.filter((n) => !n.deleted).length + " MEMOS</div>" : ""}${settings.brand ? '<div class="share-footer-brand">Fomo</div>' : ""}</footer>`;
    if (!settings.tags) {
      const tagParagraphs = /* @__PURE__ */ new Set();
      root.querySelectorAll(".tag-link").forEach((tag) => {
        const paragraph = tag.closest("p");
        if (paragraph) tagParagraphs.add(paragraph);
        tag.remove();
      });
      for (const paragraph of tagParagraphs) if (!paragraph.textContent.trim() && !paragraph.querySelector("img,audio,video,a,code")) paragraph.remove();
    }
    if (!settings.brand) root.querySelector(".share-card-header").remove();
    root.querySelectorAll("button,a").forEach((el) => {
      el.removeAttribute("tabindex");
      el.style.pointerEvents = "none";
    });
    for (const src of m.images || []) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = src;
      root.querySelector(".share-card-images").append(image);
    }
    if (["bloom", "gold", "old"].includes(template.layout)) {
      const footer = root.querySelector(".share-card-footer"), header = root.querySelector(".share-card-header");
      if (settings.personal && header) {
        const info = document.createElement("div");
        info.className = "share-heading-info";
        info.textContent = api.state().profile || "\u6211\u7684\u7B14\u8BB0";
        header.prepend(info);
      }
      if (header) {
        header.querySelector(".share-symbols")?.remove();
        const date = document.createElement("span");
        date.className = "share-heading-date";
        date.textContent = year + "-" + month + "-" + day;
        header.append(date);
      }
      if (template.layout === "bloom") {
        const ornament = document.createElement("span");
        ornament.className = "share-flower";
        ornament.setAttribute("aria-hidden", "true");
        root.append(ornament);
      }
    }
    if (template.layout === "light") root.querySelector(".share-card-date").innerHTML = "<span>" + day + "</span><small>" + year + "." + month + "</small>";
    if (template.layout === "gold" && root.querySelector(".share-card-header")) root.querySelector(".share-card-header").prepend(root.querySelector(".share-quote"));
    if (["daily", "ticket", "journal"].includes(template.layout)) {
      const header = root.querySelector(".share-card-header"), footer = root.querySelector(".share-card-footer"), date = root.querySelector(".share-card-date");
      const memos = api.state().memos.filter((note) => !note.deleted), count = memos.length, profile = escape(api.state().profile || "\u6211\u7684\u7B14\u8BB0");
      if (template.layout === "daily") {
        if (header) header.remove();
        if (settings.personal) {
          const bar = document.createElement("div");
          bar.className = "share-daily-user";
          bar.innerHTML = "<span>" + profile + "</span><span>" + count + " MEMOS</span>";
          root.prepend(bar);
        }
        date.innerHTML = "<span>" + day + "</span><small>" + month + "\u6708 \xB7 " + ["\u661F\u671F\u65E5", "\u661F\u671F\u4E00", "\u661F\u671F\u4E8C", "\u661F\u671F\u4E09", "\u661F\u671F\u56DB", "\u661F\u671F\u4E94", "\u661F\u671F\u516D"][new Date(m.created).getDay()] + "</small><small>" + year + "</small>";
        footer.innerHTML = settings.brand ? "<span>Fomo</span><span>\u8BB0\u5F55\u60F3\u6CD5</span>" : "";
      }
      if (template.layout === "ticket") {
        if (header) {
          header.innerHTML = "<span>\xB7</span><b>Fomo</b><span>\xB7</span>";
        }
        footer.innerHTML = (settings.personal ? '<div class="share-ticket-row"><span>\u8BB0\u5F55\u8005</span><b>' + profile + '</b></div><div class="share-ticket-row"><span>\u8BB0\u5F55\u65E5\u671F</span><b>' + year + "." + month + "." + day + '</b></div><div class="share-ticket-row"><span>\u7D2F\u8BA1\u7B14\u8BB0</span><b>' + count + "</b></div>" : "") + '<div class="share-ticket-code" aria-hidden="true"></div>';
      }
      if (template.layout === "journal") {
        if (header) header.remove();
        const chapter = [...memos].sort((a, b) => new Date(a.created) - new Date(b.created)).findIndex((note) => note.id === m.id) + 1;
        date.innerHTML = "<span>" + month + " / " + day + "</span><small>Captured in Words</small>" + (settings.personal ? "<small>Chapter." + chapter + "</small>" : "");
        footer.innerHTML = settings.personal ? '<span class="share-journal-line"></span><span>Written by ' + profile + '</span><span class="share-journal-line"></span>' : "";
        if (settings.brand) {
          const brand2 = document.createElement("div");
          brand2.className = "share-journal-brand";
          brand2.textContent = "Fomo";
          footer.append(brand2);
        }
      }
    }
    applyBasicShareLayout(root, m, template, settings, api, escape, icon);
    const host = document.createElement("div");
    host.className = "share-render-host";
    host.setAttribute("aria-hidden", "true");
    host.inert = true;
    host.append(root);
    document.body.append(host);
    try {
      await document.fonts.ready;
      await Promise.all([...root.querySelectorAll("img")].map(imageReady));
      const origin = root.getBoundingClientRect(), scale = thumbnail ? 0.5 : 2, width = Math.ceil(origin.width), height = Math.ceil(origin.height);
      if (height > 14e3 || width * height * 4 > 24e6) throw Error("\u7B14\u8BB0\u8FC7\u957F\uFF0C\u65E0\u6CD5\u751F\u6210\u5B8C\u6574\u56FE\u7247\uFF0C\u8BF7\u5206\u6BB5\u5206\u4EAB");
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext("2d");
      if (!context) throw Error("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u751F\u6210\u56FE\u7247");
      context.scale(scale, scale);
      context.fillStyle = template.paper;
      context.fillRect(0, 0, width, height);
      for (const element of [root, ...root.querySelectorAll("*")]) {
        const style = getComputedStyle(element);
        if (style.display === "none") continue;
        const rect = element.getBoundingClientRect();
        fillRect(context, rect, origin, style.backgroundColor, parseFloat(style.borderTopLeftRadius) || 0);
        if (element === root) drawPaper(context, width, height, template.layout);
        for (const side of ["Top", "Right", "Bottom", "Left"]) drawBorder(context, rect, origin, side, style);
        if (element.classList.contains("share-flower")) drawFlower(context, rect, origin);
        if (element.classList.contains("share-ticket-code")) drawTicket(context, rect, origin);
        if (element.tagName === "IMG" && element.complete && element.naturalWidth) {
          context.save();
          const radius = parseFloat(style.borderTopLeftRadius) || 0;
          if (radius) {
            context.beginPath();
            context.roundRect(rect.left - origin.left, rect.top - origin.top, rect.width, rect.height, radius);
            context.clip();
          }
          context.drawImage(element, rect.left - origin.left, rect.top - origin.top, rect.width, rect.height);
          context.restore();
        }
        if (element.tagName === "svg" || element instanceof SVGElement) continue;
        if (element.tagName === "LI") {
          const list = element.parentElement, items = [...list.children].filter((item) => item.tagName === "LI"), position = items.indexOf(element), reversed = list.hasAttribute("reversed");
          let index = Number(list.getAttribute("start") ?? (reversed ? items.length : 1));
          for (let i = 0; i <= position; i++) {
            if (items[i].hasAttribute("value")) index = Number(items[i].getAttribute("value"));
            if (i < position) index += reversed ? -1 : 1;
          }
          const type = getComputedStyle(list).listStyleType, marker = list.tagName === "OL" ? index + "." : type === "circle" ? "\u25E6" : type === "square" ? "\u25AA" : type === "none" ? "" : "\u2022";
          const first = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
          let line = rect;
          if (first?.textContent) {
            const range = document.createRange();
            range.setStart(first, 0);
            range.setEnd(first, Math.min(1, first.length));
            const measured = range.getBoundingClientRect();
            if (measured.height) line = measured;
          }
          context.save();
          context.font = style.font;
          context.fillStyle = style.color;
          context.textBaseline = "middle";
          context.textAlign = "right";
          context.fillText(marker, rect.left - origin.left - 6, line.top - origin.top + line.height / 2 + parseFloat(style.fontSize) * 0.04);
          context.restore();
        }
      }
      for (const svg of root.querySelectorAll("svg")) {
        if (!svg.getClientRects().length) continue;
        const rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const clone = svg.cloneNode(true);
        clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        clone.setAttribute("width", String(rect.width));
        clone.setAttribute("height", String(rect.height));
        const markup = new XMLSerializer().serializeToString(clone).replaceAll("currentColor", getComputedStyle(svg).color);
        const image = new Image();
        image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
        await imageReady(image);
        if (svg.closest(".share-excerpt-quote-end")) {
          context.save();
          context.translate(rect.left - origin.left + rect.width / 2, rect.top - origin.top + rect.height / 2);
          context.rotate(Math.PI);
          context.drawImage(image, -rect.width / 2, -rect.height / 2, rect.width, rect.height);
          context.restore();
        } else context.drawImage(image, rect.left - origin.left, rect.top - origin.top, rect.width, rect.height);
      }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), segmenter = new Intl.Segmenter("zh", { granularity: "grapheme" });
      let node;
      while (node = walker.nextNode()) {
        if (!node.textContent || node.parentElement.closest("svg")) continue;
        const style = getComputedStyle(node.parentElement);
        if (style.display === "none" || !node.parentElement.getClientRects().length) continue;
        const fontSize = parseFloat(style.fontSize);
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.fillStyle = style.color;
        context.textBaseline = "middle";
        for (const part of segmenter.segment(node.textContent)) {
          if (part.segment === "\n") continue;
          const range = document.createRange();
          range.setStart(node, part.index);
          range.setEnd(node, part.index + part.segment.length);
          const rect = range.getBoundingClientRect();
          if (!rect.width || !rect.height) continue;
          context.fillText(part.segment, rect.left - origin.left, rect.top - origin.top + rect.height / 2 + fontSize * 0.04);
          if (style.textDecorationLine.includes("underline") || node.parentElement.closest("u")) context.fillRect(rect.left - origin.left, rect.bottom - origin.top - 1, rect.width, 1);
        }
      }
      if (template.layout === "ticket") cutTicketEdges(context, width, height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw Error("\u56FE\u7247\u751F\u6210\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      return { blob, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height };
    } finally {
      host.remove();
    }
  }
  function openShareImage(m, api, { onClose, kind = "memo" } = {}) {
    const preferenceKey = kind === "insight" ? storageKey + "-insight" : storageKey, settings = options(preferenceKey);
    if (kind === "insight") {
      settings.personal = false;
      settings.tags = false;
    }
    let selected = kind === "insight" ? "plain" : "memo", revision = 0, epoch = 0, current = null, closed = false, working = false, thumbTask = 0;
    const cache = /* @__PURE__ */ new Map(), thumbnailCache = /* @__PURE__ */ new Map(), urls = /* @__PURE__ */ new Set();
    api.modal(kind === "insight" ? "\u751F\u6210\u6D1E\u5BDF\u5206\u4EAB\u56FE" : "\u751F\u6210\u5206\u4EAB\u56FE\u7247", `<section class="share-sheet"><div class="share-hint"><span>\u9009\u62E9\u6A21\u677F\u540E\u4FDD\u5B58\u6216\u590D\u5236</span><div><button id="shareSave" type="button" disabled title="\u4FDD\u5B58\u56FE\u7247" aria-label="\u4FDD\u5B58\u56FE\u7247">${icon("download")}<span>\u4FDD\u5B58</span></button><button id="shareCopy" type="button" disabled title="\u590D\u5236\u56FE\u7247" aria-label="\u590D\u5236\u56FE\u7247">${icon("copy")}<span>\u590D\u5236</span></button></div></div><div class="share-preview-stage" aria-busy="true"><p id="shareImageStatus" role="status">\u56FE\u7247\u751F\u6210\u4E2D\u2026</p><img id="sharePreview" alt="${kind === "insight" ? "\u6D1E\u5BDF\u62A5\u544A\u5206\u4EAB\u56FE\u9884\u89C8" : "\u7B14\u8BB0\u5206\u4EAB\u56FE\u7247\u9884\u89C8"}" hidden></div><div class="share-template-strip" role="tablist" aria-label="\u5206\u4EAB\u56FE\u7247\u6A21\u677F">${templates.map((t) => `<button class="share-template" data-share-template="${t.id}" type="button" role="tab" aria-selected="${t.id === selected}" aria-label="${t.name}\u6A21\u677F" tabindex="${t.id === selected ? 0 : -1}"><span class="share-template-preview" aria-busy="true"><img alt="" hidden></span><span>${t.name}</span></button>`).join("")}</div><div id="shareSettingsPanel" class="share-settings-panel" hidden><label>\u663E\u793A\u4E2A\u4EBA\u76F8\u5173\u4FE1\u606F<input id="sharePersonal" type="checkbox" role="switch" ${settings.personal ? "checked" : ""}></label><label>\u663E\u793A Fomo \u6807\u5FD7<input id="shareBrand" type="checkbox" role="switch" ${settings.brand ? "checked" : ""}></label><label>\u663E\u793A\u7B14\u8BB0\u4E2D\u7684\u6807\u7B7E<input id="shareTags" type="checkbox" role="switch" ${settings.tags ? "checked" : ""}></label><label>\u6587\u5B57\u5927\u5C0F<select id="shareFont">${Array.from({ length: 7 }, (_, i) => 14 + i).map((size) => `<option value="${size}" ${size === settings.fontSize ? "selected" : ""}>${size}</option>`).join("")}</select></label></div><div id="shareContextMenu" class="share-context-menu" role="menu" hidden><button type="button" role="menuitem" id="shareContextSave">\u4FDD\u5B58\u56FE\u7247</button><button type="button" role="menuitem" id="shareContextCopy">\u590D\u5236\u56FE\u7247</button></div></section>`);
    const dialog = $("#dialog"), sheet = $(".share-sheet"), stage = $(".share-preview-stage"), preview = $("#sharePreview"), status = $("#shareImageStatus"), save = $("#shareSave"), copy = $("#shareCopy");
    const gear = document.createElement("button");
    gear.id = "shareSettings";
    gear.type = "button";
    gear.title = "\u5206\u4EAB\u56FE\u7247\u8BBE\u7F6E";
    gear.setAttribute("aria-label", "\u5206\u4EAB\u56FE\u7247\u8BBE\u7F6E");
    gear.setAttribute("aria-expanded", "false");
    gear.setAttribute("aria-controls", "shareSettingsPanel");
    gear.innerHTML = icon("settings");
    dialog.querySelector(".dialog-header").append(gear);
    function cleanup() {
      if (closed) return;
      closed = true;
      revision++;
      for (const url of urls) URL.revokeObjectURL(url);
      gear.remove();
      observer.disconnect();
      dialog.removeEventListener("close", cleanup);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escapeMenus, true);
      if (!dialog.open && onClose) requestAnimationFrame(() => {
        if (!dialog.open) onClose();
      });
    }
    const observer = new MutationObserver(() => {
      if (!sheet.isConnected) cleanup();
    });
    observer.observe($("#dialogBody"), { childList: true });
    dialog.addEventListener("close", cleanup);
    function outside(event) {
      if (!sheet.contains(event.target) && event.target !== gear && !gear.contains(event.target)) hideMenus();
      else if (!event.target.closest("#shareContextMenu,#sharePreview")) $("#shareContextMenu").hidden = true;
    }
    function hideMenus() {
      $("#shareSettingsPanel").hidden = true;
      gear.setAttribute("aria-expanded", "false");
      $("#shareContextMenu").hidden = true;
    }
    function escapeMenus(event) {
      if (event.key !== "Escape") return;
      if (!$("#shareSettingsPanel").hidden || !$("#shareContextMenu").hidden) {
        event.preventDefault();
        event.stopImmediatePropagation();
        hideMenus();
        gear.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escapeMenus, true);
    gear.onclick = () => {
      const panel = $("#shareSettingsPanel");
      panel.hidden = !panel.hidden;
      gear.setAttribute("aria-expanded", String(!panel.hidden));
      $("#shareContextMenu").hidden = true;
    };
    function invalidate() {
      preview.hidden = true;
      epoch++;
      thumbTask++;
      cache.clear();
      thumbnailCache.clear();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      for (const image of sheet.querySelectorAll(".share-template img")) {
        image.hidden = true;
        image.removeAttribute("src");
        image.parentElement.setAttribute("aria-busy", "true");
      }
    }
    async function imageFor(template, thumbnail = false) {
      const entries = thumbnail ? thumbnailCache : cache, key = template.id, generation = epoch;
      if (entries.has(key)) {
        const value = entries.get(key);
        entries.delete(key);
        entries.set(key, value);
        return value;
      }
      const source = thumbnail ? { ...m, content: [...new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(m.content.slice(0, 1024))].slice(0, 180).map((part) => part.segment).join(""), html: "", images: [] } : m;
      const promise = renderImage(source, api, template, { ...settings }, thumbnail).then((result) => {
        if (closed || generation !== epoch) URL.revokeObjectURL(result.url);
        else urls.add(result.url);
        return result;
      });
      entries.set(key, promise);
      promise.catch(() => {
        if (entries.get(key) === promise) entries.delete(key);
      });
      if (!thumbnail && entries.size > 3) {
        const oldest = entries.keys().next().value, old = entries.get(oldest);
        entries.delete(oldest);
        old.then((result) => {
          if (result !== current) {
            URL.revokeObjectURL(result.url);
            urls.delete(result.url);
          }
        }).catch(() => {
        });
      }
      return promise;
    }
    const yieldToInput = () => new Promise((resolve) => setTimeout(resolve, 24));
    async function thumbnails() {
      const task = ++thumbTask, generation = epoch;
      for (const template of [templates.find((item) => item.id === selected), ...templates.filter((item) => item.id !== selected)]) {
        await yieldToInput();
        if (closed || task !== thumbTask || generation !== epoch) return;
        const thumb = sheet.querySelector('[data-share-template="' + template.id + '"] img');
        if (!thumb.hidden) continue;
        try {
          const result = await imageFor(template, true);
          if (closed || task !== thumbTask || generation !== epoch) return;
          thumb.src = result.url;
          thumb.hidden = false;
          thumb.parentElement.setAttribute("aria-busy", "false");
        } catch {
          if (closed || task !== thumbTask) return;
          thumb.parentElement.setAttribute("aria-busy", "false");
        }
      }
    }
    async function draw() {
      const token = ++revision;
      current = null;
      save.disabled = copy.disabled = true;
      preview.style.opacity = ".45";
      stage.setAttribute("aria-busy", "true");
      status.textContent = "\u56FE\u7247\u751F\u6210\u4E2D\u2026";
      try {
        const result = await imageFor(templates.find((t) => t.id === selected));
        if (closed || token !== revision) return;
        current = result;
        preview.src = result.url;
        preview.dataset.template = selected;
        preview.hidden = false;
        preview.style.opacity = "";
        stage.scrollTop = 0;
        status.textContent = "";
        save.disabled = copy.disabled = working;
        stage.setAttribute("aria-busy", "false");
        thumbnails();
      } catch (error) {
        if (!closed && token === revision) {
          preview.hidden = true;
          stage.setAttribute("aria-busy", "false");
          status.textContent = error.message;
          const retry = document.createElement("button");
          retry.id = "shareRetry";
          retry.textContent = "\u91CD\u65B0\u751F\u6210";
          retry.onclick = draw;
          status.append(retry);
        }
      }
    }
    const choose = (id) => {
      if (selected === id && current) return;
      selected = id;
      hideMenus();
      for (const button of sheet.querySelectorAll("[data-share-template]")) {
        const active = button.dataset.shareTemplate === id;
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
      }
      sheet.querySelector(`[data-share-template="${id}"]`).scrollIntoView({ block: "nearest", inline: "nearest" });
      draw();
    };
    sheet.querySelectorAll("[data-share-template]").forEach((button) => button.onclick = () => choose(button.dataset.shareTemplate));
    $(".share-template-strip").onkeydown = (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const index = templates.findIndex((t) => t.id === selected), next = event.key === "Home" ? 0 : event.key === "End" ? templates.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + templates.length) % templates.length;
      choose(templates[next].id);
      sheet.querySelector(`[data-share-template="${selected}"]`).focus();
    };
    for (const [id, key] of [["sharePersonal", "personal"], ["shareBrand", "brand"], ["shareTags", "tags"], ["shareFont", "fontSize"]]) $("#" + id).onchange = (event) => {
      settings[key] = key === "fontSize" ? Number(event.target.value) : event.target.checked;
      invalidate();
      try {
        localStorage.setItem(preferenceKey, JSON.stringify(settings));
      } catch {
      }
      draw();
    };
    async function exportImage(kind2) {
      if (!current || working) return;
      working = true;
      const image = current;
      save.disabled = copy.disabled = true;
      $("#shareContextMenu").hidden = true;
      try {
        if (window.memoDesktop?.shareImage) {
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(image.blob);
          });
          const result = await window.memoDesktop.shareImage({ kind: kind2, data });
          if (result) api.toast(kind2 === "copy" ? "\u5206\u4EAB\u56FE\u7247\u5DF2\u590D\u5236" : "\u5206\u4EAB\u56FE\u7247\u5DF2\u4FDD\u5B58");
        } else if (kind2 === "copy") {
          if (!navigator.clipboard?.write || !window.ClipboardItem) throw Error("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u590D\u5236\u56FE\u7247\uFF0C\u8BF7\u4FDD\u5B58\u56FE\u7247");
          await navigator.clipboard.write([new ClipboardItem({ "image/png": image.blob })]);
          api.toast("\u5206\u4EAB\u56FE\u7247\u5DF2\u590D\u5236");
        } else {
          const link = document.createElement("a");
          link.href = image.url;
          link.download = "fomo-share-" + m.created.slice(0, 10) + ".png";
          document.body.append(link);
          link.click();
          link.remove();
          api.toast("\u5DF2\u5F00\u59CB\u4E0B\u8F7D\u5206\u4EAB\u56FE\u7247");
        }
      } catch (error) {
        api.toast("\u64CD\u4F5C\u672A\u5B8C\u6210\uFF1A" + error.message);
      } finally {
        working = false;
        if (!closed) {
          save.disabled = copy.disabled = !current;
        }
      }
    }
    save.onclick = () => exportImage("save");
    copy.onclick = () => exportImage("copy");
    $("#shareContextSave").onclick = save.onclick;
    $("#shareContextCopy").onclick = copy.onclick;
    preview.oncontextmenu = (event) => {
      event.preventDefault();
      if (!current) return;
      hideMenus();
      const menu = $("#shareContextMenu");
      menu.hidden = false;
      const r = menu.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, event.clientX)) + "px";
      menu.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, event.clientY)) + "px";
      menu.querySelector("button").focus();
    };
    requestAnimationFrame(() => {
      sheet.querySelector("[aria-selected=true]").scrollIntoView({ block: "nearest", inline: "center" });
    });
    draw();
  }

  // src/note-metadata.js
  function menuEditedDate(value, now = /* @__PURE__ */ new Date()) {
    const time = Date.parse(value), stamp = new Date(now).getTime();
    if (!Number.isFinite(time) || !Number.isFinite(stamp)) return "";
    const d = new Date(time), current = new Date(stamp);
    const pad = (n) => String(n).padStart(2, "0");
    const days = Math.floor((stamp - time) / 864e5);
    const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (days === 0) return clock;
    if (days === 1) return `\u6628\u5929 ${clock}`;
    if (days > 1 && days < 7) return `${days}\u5929\u524D ${clock}`;
    if (d.getFullYear() === current.getFullYear()) return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${clock}`;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  // src/media-feedback.js
  function installMediaFeedback(root = document) {
    const states = /* @__PURE__ */ new WeakMap();
    let sequence = 0;
    const style = document.createElement("style");
    style.textContent = ".media-load-feedback{display:flex;align-items:center;gap:10px;margin:8px 0;color:var(--muted,#777);font-size:12px;line-height:1.6}.media-load-feedback button{flex:none;padding:3px 9px;border:1px solid var(--border,#ddd);border-radius:5px;background:transparent;color:inherit;font:inherit;cursor:pointer}.media-load-feedback button:focus-visible{outline:2px solid var(--tag,#5884ff);outline-offset:2px}.media-load-feedback button:disabled{cursor:default;opacity:.6}";
    document.head.append(style);
    const isMedia = (target) => target instanceof HTMLMediaElement;
    const clear = (media, restoreFocus = false) => {
      const state = states.get(media);
      if (!state) return;
      const focused = restoreFocus && state.row.contains(document.activeElement);
      clearTimeout(state.timer);
      state.row.remove();
      states.delete(media);
      const ids = (media.getAttribute("aria-describedby") || "").split(/\s+/).filter((id) => id && id !== state.row.id);
      if (ids.length) media.setAttribute("aria-describedby", ids.join(" "));
      else media.removeAttribute("aria-describedby");
      if (focused) media.focus({ preventScroll: true });
    };
    const show = (media) => {
      if (!media.isConnected) return;
      clear(media);
      const label = media.tagName === "AUDIO" ? "\u97F3\u9891" : "\u89C6\u9891", row = document.createElement("div"), text = document.createElement("span"), button = document.createElement("button");
      row.className = "media-load-feedback";
      row.id = "media-load-feedback-" + ++sequence;
      row.setAttribute("role", "status");
      text.textContent = label + "\u52A0\u8F7D\u5931\u8D25\uFF0C\u539F\u9644\u4EF6\u4ECD\u4FDD\u7559\u3002";
      button.type = "button";
      button.textContent = "\u91CD\u8BD5";
      button.setAttribute("aria-label", "\u91CD\u65B0\u52A0\u8F7D" + label);
      row.append(text, button);
      media.after(row);
      media.setAttribute("aria-describedby", [media.getAttribute("aria-describedby"), row.id].filter(Boolean).join(" "));
      const state = { row, timer: null, pending: false };
      states.set(media, state);
      button.onclick = () => {
        if (!media.hasAttribute("tabindex")) media.tabIndex = 0;
        media.focus({ preventScroll: true });
        state.pending = true;
        button.disabled = true;
        text.textContent = "\u6B63\u5728\u91CD\u65B0\u52A0\u8F7D" + label + "\u2026";
        state.timer = setTimeout(() => {
          if (states.get(media) !== state) return;
          if (!media.isConnected) {
            clear(media);
            return;
          }
          state.pending = false;
          button.disabled = false;
          text.textContent = label + "\u5C1A\u672A\u52A0\u8F7D\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002";
        }, 12e3);
        try {
          media.load();
        } catch {
          show(media);
        }
      };
    };
    root.addEventListener("error", (event) => {
      if (isMedia(event.target)) show(event.target);
    }, true);
    root.addEventListener("loadedmetadata", (event) => {
      if (isMedia(event.target)) clear(event.target, true);
    }, true);
    root.addEventListener("loadstart", (event) => {
      if (isMedia(event.target) && !states.get(event.target)?.pending) clear(event.target);
    }, true);
  }

  // src/workspace-ui.js
  installMediaFeedback();
  window.MemoFeedback = createFeedback(document.getElementById("toast"));
  window.MemoDisplay = { apply: applyDisplayPreferences };
  (() => {
    "use strict";
    const $2 = (selector) => document.querySelector(selector), esc = (value) => MemoMarkup.escape(value), icon2 = (name) => window.memoIcons[name] || window.memoIcons.notes;
    const menuGlyph = (name) => icon2(name === "delete" ? "trash" : name === "edit" ? "menuEdit" : name).replace('class="bi ', 'class="menu-svg bi ');
    let api, selecting = false, context = "", selected = /* @__PURE__ */ new Set(), relatedExpanded = /* @__PURE__ */ new Set(), lastReferenceCollapse = null, selectionAnchor = "";
    const date = (value) => new Date(value).toLocaleString("zh-CN");
    const cardDate = (value) => {
      const d = new Date(value), pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    const note = (id) => MemoCore.resolveRef(api.state().memos, id);
    const title = (m) => m.content.trim().replace(/\s+/g, " ").slice(0, 140) || "\u56FE\u7247\u7B14\u8BB0";
    const selectedRows = () => api.filtered().filter((m) => selected.has(m.id));
    const memoCopyText = (m) => String(m.content || "").replace(/(?:fomo|writeboom|memo-flow):\/\/note\/([a-zA-Z0-9-]{1,100})/g, (_, id) => "fomo://note/" + id);
    const memoCopyHTML = (m) => {
      const holder = document.createElement("div");
      holder.innerHTML = MemoMarkup.clean(m.html || MemoMarkup.plainHTML(m.content || ""));
      holder.querySelectorAll("a[data-memo-id]").forEach((link) => link.replaceWith(document.createTextNode("fomo://note/" + link.dataset.memoId)));
      return holder.innerHTML;
    };
    async function copyValue(text, html) {
      try {
        if (html && navigator.clipboard.write && window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
        else await navigator.clipboard.writeText(text);
        api.toast("\u5DF2\u590D\u5236");
      } catch {
        api.modal("\u590D\u5236\u5185\u5BB9", '<textarea id="noteCopyValue" readonly rows="8"></textarea><p>\u8BF7\u9009\u62E9\u6587\u5B57\u5E76\u590D\u5236\u3002</p>');
        $2("#noteCopyValue").value = text;
        $2("#noteCopyValue").select();
      }
    }
    function copyReference(m) {
      const id = esc(m.id), label = esc(window.MemoEditor.referenceLabel(m));
      return copyValue("fomo://note/" + m.id, `<a href="fomo://note/${id}" data-memo-id="${id}">\u2197 ${label}</a>`);
    }
    function toggleMore(menu, open, preferRight = false, explicit = true) {
      const sub = menu.querySelector(".memo-more-menu"), trigger = menu.querySelector("[data-action=more]");
      if (!sub || !trigger) return;
      const drill = menu.classList.contains("memo-submenu-only");
      if (!open) {
        sub.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        if (drill) {
          menu.classList.remove("memo-submenu-only");
          sub.querySelector("[data-action=more-back]")?.remove();
          menu.scrollTop = Number(menu.dataset.moreScroll) || 0;
        }
        return;
      }
      if (drill) return;
      sub.hidden = false;
      const r = trigger.getBoundingClientRect(), s = sub.getBoundingClientRect(), anchor = preferRight ? menu.getBoundingClientRect() : r, right = anchor.right + 1, left = anchor.left - s.width - 1;
      if (menu.matches(".memo-menu") && left < 8 && right + s.width > innerWidth - 8) {
        if (!explicit) {
          sub.hidden = true;
          return;
        }
        menu.dataset.moreScroll = String(menu.scrollTop);
        menu.classList.add("memo-submenu-only");
        const back = document.createElement("button");
        back.type = "button";
        back.dataset.action = "more-back";
        back.className = "memo-submenu-back";
        back.innerHTML = menuGlyph("back") + "<span>\u8FD4\u56DE\u7B14\u8BB0\u64CD\u4F5C</span>";
        back.onclick = (event) => {
          event.preventDefault();
          event.stopPropagation();
          toggleMore(menu, false);
          trigger.focus({ preventScroll: true });
        };
        sub.prepend(back);
        menu.scrollTop = 0;
        back.focus({ preventScroll: true });
      } else {
        const preferred = preferRight ? right + s.width <= innerWidth - 8 ? right : left : left >= 8 ? left : right;
        sub.style.left = Math.max(8, Math.min(innerWidth - s.width - 8, preferred)) + "px";
        sub.style.top = Math.max(8, Math.min(innerHeight - s.height - 8, r.top)) + "px";
      }
      trigger.setAttribute("aria-expanded", "true");
    }
    const FLOAT_KEY = "writeboom-float-notes", FLOAT_POS_KEY = "writeboom-float-dock-y";
    let floatIds = [];
    try {
      const value = JSON.parse(localStorage.getItem(FLOAT_KEY) || "[]");
      if (Array.isArray(value)) floatIds = [...new Set(value.filter((id) => typeof id === "string"))];
    } catch {
    }
    let floatDockY = null;
    try {
      const value = Number(localStorage.getItem(FLOAT_POS_KEY));
      if (Number.isFinite(value)) floatDockY = value;
    } catch {
    }
    let floatDock = null, floatOverlay = null, floatCards = null, floatCount = null, floatStatus = null, floatOpen = false, floatUndo = [], floatUndoTimer = 0;
    function saveFloat() {
      try {
        localStorage.setItem(FLOAT_KEY, JSON.stringify(floatIds));
      } catch {
      }
    }
    function dockY(value) {
      return Math.max(8, Math.min(innerHeight - 64, value));
    }
    function positionFloatDock() {
      if (!floatDock) return;
      const y = dockY(floatDockY == null ? innerHeight / 2 - 26 : floatDockY);
      floatDock.style.top = y + "px";
    }
    function floatUndoButton() {
      return floatOverlay ? floatOverlay.querySelector("#floatUndo") : null;
    }
    function showFloatUndo() {
      const b = floatUndoButton();
      if (!b) return;
      b.hidden = false;
      clearTimeout(floatUndoTimer);
      floatUndoTimer = setTimeout(() => {
        b.hidden = true;
        if (!floatIds.length) closeFloat();
      }, 6e3);
    }
    function hideFloatUndo() {
      const b = floatUndoButton();
      if (b) b.hidden = true;
      clearTimeout(floatUndoTimer);
    }
    function ensureFloat() {
      if (floatDock) return;
      floatDock = document.createElement("div");
      floatDock.className = "float-dock";
      floatDock.innerHTML = '<button type="button" aria-label="\u5C55\u5F00\u6D6E\u7A97" title="\u5C55\u5F00\u6D6E\u7A97"><i></i><i></i><i></i></button>';
      floatOverlay = document.createElement("div");
      floatOverlay.className = "float-overlay";
      floatOverlay.innerHTML = '<section class="float-panel" role="dialog" aria-label="\u6D6E\u7A97\u7B14\u8BB0"><header class="float-head"><strong id="floatCount"></strong><nav><button type="button" id="floatUndo" hidden>\u64A4\u9500</button><button type="button" id="floatCopy">\u590D\u5236\u5168\u90E8</button><button type="button" id="floatClear">\u6E05\u7A7A</button></nav></header><div class="float-cards" id="floatCards"></div><p class="float-status" id="floatStatus" role="status"></p></section>';
      document.body.append(floatDock, floatOverlay);
      floatCards = floatOverlay.querySelector("#floatCards");
      floatCount = floatOverlay.querySelector("#floatCount");
      floatStatus = floatOverlay.querySelector("#floatStatus");
      const dockButton = floatDock.querySelector("button");
      let dockDrag = null, dockMoved = false;
      dockButton.addEventListener("mousedown", (event) => {
        if (event.button !== 0) return;
        dockDrag = { y: event.clientY, start: floatDock.getBoundingClientRect().top };
        dockMoved = false;
        event.preventDefault();
      });
      document.addEventListener("mousemove", (event) => {
        if (!dockDrag) return;
        const y = dockY(dockDrag.start + event.clientY - dockDrag.y);
        floatDockY = y;
        floatDock.style.top = y + "px";
        if (Math.abs(event.clientY - dockDrag.y) > 4) dockMoved = true;
      });
      document.addEventListener("mouseup", () => {
        if (!dockDrag) return;
        dockDrag = null;
        floatDockY = dockY(parseFloat(floatDock.style.top) || innerHeight / 2 - 26);
        try {
          localStorage.setItem(FLOAT_POS_KEY, String(floatDockY));
        } catch {
        }
        if (!dockMoved) {
          floatOpen = true;
          renderFloat();
        }
        dockMoved = false;
      });
      floatOverlay.addEventListener("wheel", (event) => {
        if (!floatOpen || !event.target.closest(".float-cards")) return;
        event.preventDefault();
        if (floatCards.scrollHeight > floatCards.clientHeight + 1) floatCards.scrollTop += event.deltaY;
      }, { passive: false });
      floatOverlay.addEventListener("mousedown", (event) => {
        if (event.target === floatOverlay) closeFloat();
      });
      floatOverlay.querySelector("#floatCopy").onclick = () => copyValue(floatIds.map((id) => note(id)?.content || "").filter(Boolean).join("\n\n---\n\n"));
      floatOverlay.querySelector("#floatUndo").onclick = () => {
        if (!floatUndo.length) return;
        floatIds = floatUndo.slice();
        floatUndo = [];
        hideFloatUndo();
        saveFloat();
        floatOpen = true;
        renderFloat();
        api.toast("\u64A4\u9500\u6210\u529F");
      };
      floatOverlay.querySelector("#floatClear").onclick = () => {
        const count = floatIds.length;
        if (!count) return;
        floatUndo = floatIds.slice();
        floatIds = [];
        saveFloat();
        floatOpen = true;
        renderFloat();
        showFloatUndo();
        api.toast("\u5DF2\u6E05\u7A7A\u6D6E\u7A97\u4E2D\u7684 " + count + " \u6761\u7B14\u8BB0");
      };
    }
    function closeFloat() {
      floatOpen = false;
      renderFloat();
    }
    function renderFloat() {
      ensureFloat();
      floatIds = floatIds.filter((id) => {
        const m = note(id);
        return m && !m.deleted;
      });
      saveFloat();
      const open = floatOpen && (floatIds.length > 0 || floatUndo.length > 0);
      floatDock.classList.toggle("show", !open && floatIds.length > 0);
      floatOverlay.classList.toggle("show", open);
      positionFloatDock();
      floatCount.textContent = floatIds.length + "\u6761\u7B14\u8BB0";
      floatCards.replaceChildren();
      for (const id of floatIds) {
        const m = note(id);
        if (!m) continue;
        const text = String(m.content || "").replace(/\s+/g, " ").trim() || "\u56FE\u7247\u7B14\u8BB0", preview = esc(text).replace(/(^|\s)(#[^\s#]+)/g, '$1<span class="tag">$2</span>');
        const card = document.createElement("article");
        card.className = "float-card";
        card.dataset.floatId = id;
        card.innerHTML = `<span class="text">${preview}</span><button type="button" class="remove" aria-label="\u79FB\u51FA\u6D6E\u7A97" title="\u79FB\u51FA\u6D6E\u7A97">\xD7</button>`;
        card.onclick = () => {
          closeFloat();
          openDetail(id);
        };
        card.querySelector(".remove").onclick = (e) => {
          e.stopPropagation();
          floatIds = floatIds.filter((x) => x !== id);
          saveFloat();
          renderFloat();
        };
        floatCards.append(card);
      }
      if (!floatIds.length) {
        const p = document.createElement("p");
        p.className = "float-empty";
        p.textContent = "\u6D6E\u7A97\u91CC\u8FD8\u6CA1\u6709\u7B14\u8BB0";
        floatCards.append(p);
      }
    }
    function addFloat(id) {
      if (!note(id)) return;
      api.closeMenu?.();
      floatUndo = [];
      hideFloatUndo();
      if (!floatIds.includes(id)) {
        if (floatIds.length >= 7) {
          api.toast("\u6D6E\u7A97\u5185\u7B14\u8BB0\u5DF2\u6EE1\uFF0C\u6700\u591A\u652F\u6301 7 \u6761\u7B14\u8BB0\uFF0C\u6574\u7406\u4E00\u4E0B\u518D\u6DFB\u52A0\u5427");
          return;
        }
        floatIds.push(id);
      }
      saveFloat();
      floatOpen = true;
      renderFloat();
    }
    window.addEventListener("resize", () => positionFloatDock());
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && floatOpen) closeFloat();
    });
    function buildNoteMenu(menu, m) {
      menu.replaceChildren();
      menu.dataset.refined = "true";
      const add = (root, action, label, glyph) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.action = action;
        b.innerHTML = (glyph ? menuGlyph(glyph) : "") + `<span>${label}</span>`;
        root.append(b);
        return b;
      };
      if (!m.deleted) {
        add(menu, "share", "\u5206\u4EAB", "share");
        add(menu, "edit", "\u7F16\u8F91", "edit");
        add(menu, "copy", "\u590D\u5236", "copy");
        menu.append(document.createElement("hr"));
        if (window.memoDesktop?.expandWriting) {
          if (window.MemoCore.isDocument(m)) add(menu, "demote", "\u79FB\u56DE\u77ED\u7B14\u8BB0", "compactWriting");
          else add(menu, "expand-writing", "\u5C55\u5F00\u5199\u4F5C", "expandWriting");
        }
        add(menu, "pin", m.pinned ? "\u53D6\u6D88\u7F6E\u9876" : "\u7F6E\u9876", m.pinned ? "pinOff" : "pin");
        const star = add(menu, "star", m.starred ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF", "star");
        star.setAttribute("aria-pressed", String(!!m.starred));
        add(menu, "related", "\u76F8\u5173\u7B14\u8BB0", "linkedMemo");
        if (window.memoDesktop && String(m.content || "").trim()) {
          add(menu, "ai-insight", "AI \u6D1E\u5BDF", "insight");
          add(menu, "ask-ai", "\u8BE2\u95EE AI", "chat");
        }
        add(menu, "discover", "\u53D1\u73B0\u76F8\u5173\u8BB0\u5F55", "sparkles");
        add(menu, "annotate", "\u6279\u6CE8", "quote");
      } else add(menu, "restore", "\u6062\u590D\u7B14\u8BB0", "refresh");
      const more = add(menu, "more", "\u66F4\u591A", "ellipsis");
      more.setAttribute("aria-haspopup", "menu");
      more.setAttribute("aria-expanded", "false");
      more.insertAdjacentHTML("beforeend", icon2("next").replace('class="bi ', 'class="more-chevron bi '));
      const sub = document.createElement("div");
      sub.className = "memo-more-menu";
      sub.setAttribute("role", "menu");
      sub.setAttribute("aria-label", "\u66F4\u591A\u7B14\u8BB0\u64CD\u4F5C");
      sub.hidden = true;
      if (!m.deleted) {
        if (window.memoDesktop) {
          add(sub, "window", "\u65B0\u7A97\u53E3\u6253\u5F00", "window");
          add(sub, "float", "\u52A0\u5165\u6D6E\u7A97", "float");
        }
        add(sub, "copy-link", "\u590D\u5236\u94FE\u63A5", "link");
        sub.append(document.createElement("hr"));
      }
      add(sub, "history", "\u5386\u53F2\u7248\u672C", "history");
      if (!m.deleted) add(sub, "change-date", "\u4FEE\u6539\u65E5\u671F", "calendar");
      menu.append(sub);
      more.onpointerenter = () => toggleMore(menu, true, false, false);
      if (!m.deleted) add(menu, "delete", "\u5220\u9664", "delete").className = "danger";
      else add(menu, "purge", "\u6C38\u4E45\u5220\u9664", "delete").className = "danger";
      const meta = document.createElement("div");
      meta.className = "menu-meta";
      const count = document.createElement("span");
      count.textContent = `\u5B57\u6570\u7EDF\u8BA1: ${api.wordCount(m)}`;
      const edited = document.createElement("span"), stamp = m.updated || m.created;
      edited.textContent = `\u7F16\u8F91\u4E8E ${menuEditedDate(stamp)}`;
      edited.title = cardDate(stamp);
      meta.append(count, edited);
      sub.append(meta);
      for (const b of menu.querySelectorAll(":scope>button")) if (b !== more) b.onpointerenter = () => toggleMore(menu, false);
    }
    const shortDate = (value) => {
      const d = new Date(value), pad = (n) => String(n).padStart(2, "0");
      return `${d.getMonth() + 1}\u6708${d.getDate()}\u65E5 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    const tokenText = (text) => String(text).replace(/(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]+|https?:\/\/[^/\s]+\/mine\/\?[^\s<>]*memo_id=[a-zA-Z0-9_-]+/g, "\u5173\u8054\u7B14\u8BB0");
    function row(m, { label = "", open = openDetail } = {}) {
      const b = document.createElement("button");
      b.className = "related-choice";
      b.type = "button";
      const tags = MemoCore.tagsOf(m.content).slice(0, 3).map((tag) => "#" + tag).join(" "), meta = m.missing ? label || "\u5F15\u7528\u6682\u4E0D\u53EF\u7528" : [label || shortDate(m.created), tags, m.deleted ? "\u5728\u56DE\u6536\u7AD9\u4E2D" : ""].filter(Boolean).join(" \xB7 ");
      const small = document.createElement("small");
      small.textContent = meta || "";
      const text = document.createElement("span");
      text.textContent = tokenText(title(m));
      b.append(small, text);
      b.disabled = !!m.missing;
      b.onclick = () => open(m.id);
      return b;
    }
    function emptyNote(root, text) {
      const p = document.createElement("p");
      p.className = "detail-empty";
      p.textContent = text;
      root.append(p);
    }
    let detailEditSession = null;
    function startDetailEditing(m) {
      if (detailEditSession && api.editingId()) {
        api.toast("\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u5F53\u524D\u7F16\u8F91");
        return false;
      }
      detailEditSession = null;
      const section = $2("#dialog .note-detail"), card = section?.dataset.detailId === m.id ? section.querySelector(".detail-current-card") : section?.querySelector(`[data-relation-id="${CSS.escape(m.id)}"]`);
      if (!card) return false;
      const saved = captureDetail(), scroller = card.closest(".detail-primary-scroll,#detailTabContent"), scrollTop = scroller?.scrollTop || 0, slot = document.createElement("div");
      slot.id = "detailEditSlot";
      slot.dataset.editSlot = m.id;
      card.append(slot);
      const hiddenChildren = [...card.children].filter((child) => child !== slot && !child.matches(".detail-card-head,.relation-card-head") && !child.hidden);
      hiddenChildren.forEach((child) => child.hidden = true);
      if (!api.edit(m) && !api.isEditingId(m.id)) {
        slot.remove();
        hiddenChildren.forEach((child) => child.hidden = false);
        return false;
      }
      if (api.editingId() !== m.id) api.restoreInlineDraft?.(m.id);
      detailEditSession = saved;
      section.querySelectorAll("button").forEach((button) => {
        if (!button.closest("#composer")) button.disabled = true;
      });
      if ($2("#composer").parentElement !== slot) slot.append($2("#composer"));
      $2("#composer").hidden = false;
      $2("#editor").focus({ preventScroll: true });
      if (scroller) scroller.scrollTop = scrollTop;
      return true;
    }
    function finishDetailEdit() {
      if (!detailEditSession) return;
      const saved = detailEditSession;
      detailEditSession = null;
      openDetail(saved.id, saved.tab, true, saved);
    }
    function shareFromDetail(m) {
      const saved = captureDetail();
      if (!saved) {
        openShareImage(m, api);
        return;
      }
      saved.returnContext = { origin: detailOrigin, trail: [...detailTrail] };
      detailOrigin = null;
      detailTrail.length = 0;
      openShareImage(m, api, { onClose: () => openDetail(saved.id, saved.tab, true, saved) });
    }
    function openDatePicker(m, anchor) {
      if (!m || m.deleted || api.busy()) return;
      document.getElementById("detailDatePicker")?.remove();
      const section = $2("#dialog[open] .note-detail"), detail = !!section && section.dataset.detailId === m.id;
      const pad = (n) => String(n).padStart(2, "0");
      const keyOf = (value) => {
        const d = new Date(value);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      };
      const initial = new Date(m.created), base = Number.isFinite(initial.getTime()) ? initial : /* @__PURE__ */ new Date();
      let selected2 = new Date(base.getFullYear(), base.getMonth(), base.getDate());
      let month = new Date(selected2.getFullYear(), selected2.getMonth(), 1);
      let timeValue = `${pad(base.getHours())}:${pad(base.getMinutes())}`;
      const picker = document.createElement("section");
      picker.id = "detailDatePicker";
      picker.className = "detail-date-picker";
      picker.setAttribute("popover", "auto");
      picker.setAttribute("role", "dialog");
      picker.setAttribute("aria-label", "\u4FEE\u6539\u7B14\u8BB0\u65E5\u671F");
      document.body.append(picker);
      const close = (focus = true) => {
        if (picker.matches(":popover-open")) picker.hidePopover();
        picker.remove();
        if (focus && anchor?.isConnected) anchor.focus({ preventScroll: true });
      };
      picker.addEventListener("toggle", () => {
        if (!picker.matches(":popover-open")) picker.remove();
      });
      picker.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      });
      const draw = () => {
        const year = month.getFullYear(), monthIndex = month.getMonth(), first = new Date(year, monthIndex, 1), offset = first.getDay(), days = new Date(year, monthIndex + 1, 0).getDate(), today = keyOf(/* @__PURE__ */ new Date()), selectedKey = keyOf(selected2);
        let cells = "";
        for (let i = 0; i < 42; i++) {
          const day = i - offset + 1, date2 = new Date(year, monthIndex, day), key = keyOf(date2), outside = date2.getMonth() !== monthIndex, isSelected = key === selectedKey, isToday = key === today;
          cells += `<button type="button" class="detail-date-day${outside ? " other" : ""}${isSelected ? " selected" : ""}${isToday ? " today" : ""}" data-detail-date="${key}" aria-label="${key}" aria-pressed="${isSelected}" ${outside ? 'tabindex="-1"' : ""}>${date2.getDate()}</button>`;
        }
        picker.innerHTML = `<header class="detail-date-head"><div><strong>\u4FEE\u6539\u65E5\u671F</strong><span>${year}\u5E74 ${monthIndex + 1}\u6708</span></div><div class="detail-date-nav"><button type="button" data-detail-date-nav="-1" aria-label="\u4E0A\u4E2A\u6708">\u2039</button><button type="button" data-detail-date-nav="1" aria-label="\u4E0B\u4E2A\u6708">\u203A</button></div></header><div class="detail-date-week">${["\u65E5", "\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D"].map((day) => `<span>${day}</span>`).join("")}</div><div class="detail-date-grid" role="grid" aria-label="${year}\u5E74 ${monthIndex + 1}\u6708">${cells}</div><label class="detail-date-time"><span>\u65F6\u95F4</span><input id="detailDateTime" type="time" value="${timeValue}" step="60" aria-label="\u7B14\u8BB0\u65F6\u95F4"></label><p class="detail-date-status" id="detailDateStatus" role="status"></p><footer class="detail-date-actions"><button type="button" id="detailDateCancel">\u53D6\u6D88</button><button type="button" id="detailDateSave" class="primary-button">\u4FDD\u5B58</button></footer>`;
        picker.querySelectorAll("[data-detail-date-nav]").forEach((button) => button.onclick = () => {
          month.setMonth(month.getMonth() + Number(button.dataset.detailDateNav));
          draw();
        });
        picker.querySelectorAll("[data-detail-date]").forEach((button) => button.onclick = () => {
          const [y, mo, da] = button.dataset.detailDate.split("-").map(Number);
          selected2 = new Date(y, mo - 1, da);
          month = new Date(y, mo - 1, 1);
          draw();
          requestAnimationFrame(() => picker.querySelector(".detail-date-day.selected")?.focus({ preventScroll: true }));
        });
        $2("#detailDateTime").oninput = (event) => {
          timeValue = event.target.value;
        };
        $2("#detailDateCancel").onclick = () => close();
        $2("#detailDateSave").onclick = async () => {
          if (api.busy()) return;
          const status = $2("#detailDateStatus");
          if (!/^\d{2}:\d{2}$/.test(timeValue)) {
            status.textContent = "\u8BF7\u9009\u62E9\u6709\u6548\u65F6\u95F4";
            return;
          }
          const [hours, minutes] = timeValue.split(":").map(Number), created = new Date(selected2.getFullYear(), selected2.getMonth(), selected2.getDate(), hours, minutes, 0, 0);
          if (!Number.isFinite(created.getTime())) {
            status.textContent = "\u8BF7\u9009\u62E9\u6709\u6548\u65E5\u671F";
            return;
          }
          const desired = MemoCore.clone(api.state()), target = desired.memos.find((item) => item.id === m.id);
          if (!target || target.deleted) {
            status.textContent = "\u7B14\u8BB0\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9\uFF0C\u8BF7\u5148\u6062\u590D";
            return;
          }
          const saved = captureDetail(), save = $2("#detailDateSave"), cancel = $2("#detailDateCancel");
          save.disabled = cancel.disabled = true;
          status.textContent = "\u6B63\u5728\u4FDD\u5B58\u2026";
          target.created = created.toISOString();
          target.updated = (/* @__PURE__ */ new Date()).toISOString();
          try {
            if (!await api.commit(desired)) {
              status.textContent = "\u672A\u4FDD\u5B58\uFF0C\u8BF7\u91CD\u8BD5";
              return;
            }
            close(false);
            if (detail) {
              if (saved) openDetail(saved.id, saved.tab, true, saved);
              else openDetail(m.id, $2("#detailTabContent")?.dataset.relationView || "auto");
            } else {
              api.render();
              const button = document.querySelector(`#memos [data-id="${CSS.escape(m.id)}"] .memo-menu-button`);
              button?.focus({ preventScroll: true });
            }
            api.toast("\u7B14\u8BB0\u65E5\u671F\u5DF2\u4FEE\u6539");
          } catch (error) {
            status.textContent = "\u4FDD\u5B58\u5931\u8D25\uFF1A" + error.message;
          } finally {
            if (picker.isConnected) {
              save.disabled = false;
              cancel.disabled = false;
            }
          }
        };
      };
      draw();
      picker.showPopover();
      const position = () => {
        const rect = anchor?.getBoundingClientRect(), width = picker.offsetWidth || 300, height = picker.offsetHeight || 360;
        const left = rect ? rect.left <= 12 ? 12 : Math.min(innerWidth - width - 8, rect.left) : Math.max(8, (innerWidth - width) / 2);
        let top = rect ? rect.bottom + 6 : 12;
        if (top + height > innerHeight - 8) top = Math.max(8, (rect?.top || innerHeight) - height - 6);
        picker.style.left = left + "px";
        picker.style.top = top + "px";
      };
      position();
      requestAnimationFrame(() => {
        position();
        picker.querySelector(".detail-date-day.selected")?.focus({ preventScroll: true });
      });
    }
    const RELATED_FEEDBACK_KEY = "fomo-related-feedback-v1";
    function relatedFeedback() {
      try {
        const rows = JSON.parse(localStorage.getItem(RELATED_FEEDBACK_KEY) || "[]");
        return Array.isArray(rows) ? rows.filter((r) => Array.isArray(r) && r.length === 4 && r.every((v) => typeof v === "string")).slice(-2e3) : [];
      } catch {
        return [];
      }
    }
    const relatedPair = (a, b) => [a.id, String(a.updated || a.created), b.id, String(b.updated || b.created)];
    const isDismissed = (a, b, rows = relatedFeedback()) => {
      if (!a || !b) return false;
      const key = relatedPair(a, b);
      return rows.some((r) => r.every((v, i) => v === key[i]));
    };
    function storeRelatedFeedback(rows) {
      localStorage.setItem(RELATED_FEEDBACK_KEY, JSON.stringify(rows.slice(-2e3)));
      discoveryCache.clear();
    }
    function dismissRelated(a, b) {
      const key = relatedPair(a, b), rows = relatedFeedback();
      if (!isDismissed(a, b, rows)) storeRelatedFeedback([...rows, key]);
      return () => storeRelatedFeedback(relatedFeedback().filter((r) => !r.every((v, i) => v === key[i])));
    }
    function restoreRelated(a) {
      const rows = relatedFeedback(), own = rows.filter((r) => r[0] === a.id), remaining = rows.filter((r) => r[0] !== a.id);
      if (own.length) storeRelatedFeedback(remaining);
      return own.length;
    }
    function openRelationMenu(trigger) {
      const m = note(trigger.dataset.relationMenu), section = trigger.closest(".note-detail");
      if (!m || !section) return;
      let menu = section.querySelector("#relationActions");
      if (!menu) {
        menu = document.createElement("div");
        menu.id = "relationActions";
        menu.className = "detail-actions-menu relation-actions-menu";
        menu.setAttribute("role", "menu");
        menu.setAttribute("aria-label", "\u5173\u8054\u7B14\u8BB0\u64CD\u4F5C");
        menu.setAttribute("popover", "auto");
        section.append(menu);
      }
      if (menu.matches(":popover-open") && menu.dataset.relationTarget === m.id) {
        menu.hidePopover();
        return;
      }
      section.querySelectorAll("[data-relation-menu][aria-expanded=true]").forEach((button) => button.setAttribute("aria-expanded", "false"));
      menu.dataset.relationTarget = m.id;
      menu.replaceChildren();
      const close = () => {
        if (menu.isConnected && menu.matches(":popover-open")) menu.hidePopover();
      };
      const add = (action, label, run) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.relationAction = action;
        b.setAttribute("role", "menuitem");
        b.textContent = label;
        b.onclick = async () => {
          if (api.busy()) return;
          close();
          try {
            await run();
          } catch (error) {
            api.toast(error.message);
          }
        };
        menu.append(b);
        return b;
      };
      const refresh = () => {
        const saved = captureDetail();
        if (saved) openDetail(saved.id, saved.tab, true, saved);
      };
      if (!m.deleted) {
        add("edit", "\u7F16\u8F91", () => startDetailEditing(m));
        add("pin", m.pinned ? "\u53D6\u6D88\u7F6E\u9876" : "\u7F6E\u9876", async () => {
          const desired = MemoCore.clone(api.state()), target = desired.memos.find((item) => item.id === m.id);
          target.pinned = !target.pinned;
          if (await api.commit(desired)) refresh();
        });
        add("related", "\u76F8\u5173\u7B14\u8BB0", () => openDetail(m.id));
        if (section.dataset.relationView === "similar") {
          const source = note(section.dataset.detailId);
          if (source && !source.deleted && source.id !== m.id) add("dismiss-related", "\u6807\u8BB0\u4E3A\u4E0D\u76F8\u5173", () => {
            const undo = dismissRelated(source, m);
            refresh();
            api.toast("\u5DF2\u9690\u85CF\u6B64\u6761\u63A8\u8350\uFF0C\u539F\u7B14\u8BB0\u672A\u4FEE\u6539", () => {
              undo();
              if (document.querySelector(".note-detail")?.dataset.detailId === source.id) refresh();
              return true;
            });
          });
        }
        menu.append(document.createElement("hr"));
        add("share", "\u751F\u6210\u5206\u4EAB\u56FE", () => shareFromDetail(m));
        add("copy-link", "\u590D\u5236\u94FE\u63A5", () => copyReference(m));
        add("annotate", "\u6279\u6CE8", () => api.annotate(m.id));
        add("delete", "\u5220\u9664", async () => {
          if (api.editingId() === m.id) {
            api.toast("\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u8FD9\u6761\u7B14\u8BB0\u7684\u7F16\u8F91");
            return;
          }
          const before = MemoCore.clone(api.state());
          if (await api.commit(MemoCore.batch(before, [m.id], "delete"))) {
            const after = MemoCore.clone(api.state());
            refresh();
            api.toast("\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9", async () => {
              const result = await api.undo(before, after);
              if (result !== false) refresh();
              return result;
            });
          }
        }).className = "danger";
      } else add("detail", "\u67E5\u770B\u8BE6\u60C5", () => openDetail(m.id));
      const meta = document.createElement("div");
      meta.className = "menu-meta";
      meta.innerHTML = "<span>\u5B57\u6570\u7EDF\u8BA1: " + api.wordCount(m) + "</span><span>\u7F16\u8F91\u4E8E " + esc(menuEditedDate(m.updated || m.created)) + "</span>";
      const info = document.createElement("details"), infoTitle = document.createElement("summary");
      info.className = "menu-info-disclosure";
      infoTitle.textContent = "\u7B14\u8BB0\u4FE1\u606F";
      info.append(infoTitle, meta);
      menu.append(info);
      trigger.setAttribute("aria-controls", menu.id);
      trigger.setAttribute("aria-expanded", "true");
      menu.ontoggle = () => {
        trigger.setAttribute("aria-expanded", String(menu.matches(":popover-open")));
      };
      menu.showPopover();
      const anchor = trigger.getBoundingClientRect(), rect = menu.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(innerWidth - rect.width - 8, anchor.right - rect.width)) + "px";
      menu.style.top = Math.max(8, Math.min(innerHeight - rect.height - 8, anchor.bottom + 4)) + "px";
      menu.querySelector("button")?.focus({ preventScroll: true });
      menu.onkeydown = (e) => {
        const buttons = [...menu.querySelectorAll("button,summary")], index = buttons.indexOf(document.activeElement);
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          buttons[e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          close();
          trigger.focus({ preventScroll: true });
        }
      };
    }
    function appendGroup(root, label, rows) {
      if (!rows.length) return;
      root = referenceGroup(root, label + " " + rows.length, label.includes("\u5F15\u7528") && api.state().display.collapseReferences);
      const heading = document.createElement("h3");
      heading.textContent = label + " " + rows.length;
      root.append(heading);
      for (const m of rows) root.append(row(m));
    }
    const detailTrail = [];
    let detailOrigin = null;
    const scrollSelectors = ["#dialogBody", ".detail-primary-scroll", "#detailTabContent"];
    const detailScroll = (el) => el?.closest("[hidden]") ? Number(el.dataset.savedScroll) || 0 : el?.scrollTop || 0;
    function captureDetail() {
      const section = $2("#dialog[open] .note-detail");
      if (!section) return null;
      section.saveTabPosition?.();
      const focus = document.activeElement;
      return {
        id: section.dataset.detailId,
        tab: section.dataset.relationView || "similar",
        hideSharedTags: section.dataset.hideSharedTags === "true",
        expandedRelations: [...section.expandedRelations || []],
        tabPositions: JSON.parse(JSON.stringify(section.tabPositions || {})),
        relatedResult: section.relatedResult ? JSON.parse(JSON.stringify(section.relatedResult)) : null,
        scroll: scrollSelectors.map((selector) => detailScroll($2(selector))),
        bodies: [...section.querySelectorAll(".relation-body")].map(detailScroll),
        folds: [...section.querySelectorAll(".reference-fold")].map((group) => group.open),
        focus: section.contains(focus) ? { panel: focus.closest("[role=region]")?.id, id: focus.id, reference: focus.dataset.memoId, relation: focus.dataset.relationOpen, provenance: !!focus.closest("#detailProvenance") } : null
      };
    }
    function restoreDetail(entry) {
      const section = $2("#dialog .note-detail");
      const apply = () => {
        if (!$2("#dialog").open || $2("#dialog .note-detail") !== section || (section.dataset.relationView || "similar") !== entry.tab) return;
        section.querySelectorAll(".reference-fold").forEach((group, index) => {
          group.open = !!entry.folds?.[index];
        });
        const target = entry.focus, scope = target?.panel ? document.getElementById(target.panel) : section;
        const focus = target && (target.id ? document.getElementById(target.id) : target.provenance ? $2("#detailProvenance button") : target.reference ? scope.querySelector(`[data-memo-id="${CSS.escape(target.reference)}"]`) : target.relation ? scope.querySelector(`[data-relation-open="${CSS.escape(target.relation)}"]`) : null);
        if (focus && !focus.disabled) focus.focus({ preventScroll: true });
        scrollSelectors.forEach((selector, index) => {
          const el = $2(selector);
          if (el) {
            el.dataset.savedScroll = entry.scroll[index];
            el.scrollTop = entry.scroll[index];
          }
        });
        section.querySelectorAll(".relation-body").forEach((body, index) => {
          body.dataset.savedScroll = entry.bodies[index] || 0;
          body.scrollTop = entry.bodies[index] || 0;
        });
      };
      apply();
      requestAnimationFrame(apply);
    }
    function restoreDetailOrigin() {
      if ($2("#dialog").open) return;
      if (detailEditSession) {
        detailEditSession = null;
        api.render();
      }
      const origin = detailOrigin;
      detailOrigin = null;
      detailTrail.length = 0;
      if (!origin || origin.context !== api.context() || origin.editing !== api.editingId()) return;
      if (origin.resume) origin.resume();
      else if (origin.focus?.isConnected && !origin.focus.disabled) origin.focus.focus({ preventScroll: true });
      $2("#memos").scrollTop = origin.scroll;
      window.scrollTo({ left: origin.left, top: origin.top, behavior: "instant" });
    }
    function openDetail(id, tab = "auto", back = false, restore = null, resume = null) {
      if (detailEditSession && api.editingId()) {
        api.toast("\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u5F53\u524D\u7F16\u8F91");
        return;
      }
      if (tab === "links") tab = "quoted";
      document.getElementById("detailDatePicker")?.remove();
      const m = note(id);
      if (!m) {
        api.toast("\u539F\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528\uFF0C\u5F15\u7528\u4ECD\u7136\u4FDD\u7559");
        return;
      }
      id = m.id;
      const previous = captureDetail();
      if (!previous) {
        detailTrail.length = 0;
        if (restore?.returnContext) {
          detailTrail.push(...restore.returnContext.trail);
          detailOrigin = restore.returnContext.origin;
        } else detailOrigin = { context: api.context(), editing: api.editingId(), scroll: $2("#memos").scrollTop, left: scrollX, top: scrollY, focus: document.activeElement, resume: resume || api.detailReturn?.() };
      } else if (previous.id !== id && !back) detailTrail.push(previous);
      else if (previous.id === id && !restore) restore = { ...previous, tab };
      const links = MemoCore.relationships(api.state().memos, id), groups = relationGroups(links);
      const incoming = [...new Map([...groups.annotations, ...groups.incoming].map((n) => [n.id, n])).values()];
      const related = MemoCore.related(api.state().memos, id).slice(0, 20), hasText = !m.deleted && !MemoCore.isDocument(m) && String(m.content || "").trim(), initialMode = hasText ? "\u5185\u5BB9\u8BCD\u9879\u3001\u6807\u7B7E\u3001\u5F15\u7528" : "\u6807\u7B7E\u3001\u5F15\u7528", restoredRelated = restore?.relatedResult?.anchorUpdated === m.updated ? restore.relatedResult : null, largeRelated = hasText && !restoredRelated ? largeLocalRelations(id) : null, defaultRelated = hasText && !largeRelated && !restoredRelated ? MemoCore.recommendMemos(api.state().memos.filter((n) => !n.deleted && !MemoCore.isDocument(n)), id, { limit: 20, minimum: 0.12, strictContent: true }) : hasText ? related.filter((x) => !MemoCore.isDocument(x.memo)) : related, initialRelated = restoredRelated ? restoredRelated.ids.map((id2) => note(id2)).filter((n) => n && !n.deleted && !MemoCore.isDocument(n)) : defaultRelated.map((item) => item.memo);
      const tabs = [];
      if (tab === "similar") tabs.push({ key: "similar", label: "\u76F8\u5173", count: initialRelated.length, notes: initialRelated });
      if (groups.outgoing.length) tabs.push({ key: "quote", label: "\u5F15\u7528", count: groups.outgoing.length, notes: groups.outgoing });
      if (incoming.length) tabs.push({ key: "quoted", label: "\u88AB\u5F15\u7528", count: incoming.length, notes: incoming });
      if (!tabs.length) tabs.push({ key: "similar", label: "\u76F8\u5173", count: initialRelated.length, notes: initialRelated });
      if (!tabs.some((item) => item.key === tab)) tab = groups.outgoing.length ? "quote" : incoming.length ? "quoted" : "similar";
      const relationHeading = "";
      api.modal("\u7B14\u8BB0\u8BE6\u60C5", `<section class="note-detail" data-detail-id="${m.id}">
      <div class="detail-primary">
        <div class="detail-section-row"><h3 class="detail-section-label">\u5F53\u524D\u7B14\u8BB0</h3></div>
        <div class="detail-primary-scroll" id="detailCurrentScroll" tabindex="0">
        <article class="detail-current-card">
        <div class="detail-card-head"><time class="detail-meta" datetime="${m.created}">${esc(cardDate(m.created))}${m.deleted ? " \xB7 \u5728\u56DE\u6536\u7AD9\u4E2D" : ""}</time><span class="note-origin">${sourceLabel(m)}</span><button id="detailActionsToggle" type="button" aria-label="\u5F53\u524D\u7B14\u8BB0\u64CD\u4F5C" aria-haspopup="menu" aria-controls="detailActions" aria-expanded="false">\xB7\xB7\xB7</button></div>
        ${m.annotationOf ? '<div class="detail-provenance" id="detailProvenance"></div>' : ""}
        ${m.deleted ? '<p class="detail-source-status" id="detailTrashStatus">\u7B14\u8BB0\u4F4D\u4E8E\u56DE\u6536\u7AD9\uFF0C\u6062\u590D\u540E\u53EF\u7EE7\u7EED\u7F16\u8F91\u3002</p>' : ""}
        <div class="memo-content">${api.rich(m)}</div>
        <div class="detail-images">${m.images.map((src, i) => `<button data-detail-image="${i}" aria-label="\u67E5\u770B\u56FE\u7247 ${i + 1}"><img src="${src}" alt="\u7B14\u8BB0\u56FE\u7247 ${i + 1}"></button>`).join("")}</div>${m.audio ? `<audio class="detail-audio" controls preload="metadata" src="${m.audio}" aria-label="\u7B14\u8BB0\u8BED\u97F3"></audio>` : ""}${m.video ? `<video class="detail-video" controls preload="metadata" src="${m.video}" aria-label="\u7B14\u8BB0\u89C6\u9891"></video>` : ""}
        <div id="detailActions" class="detail-tools detail-actions-menu" role="menu" aria-label="\u5F53\u524D\u7B14\u8BB0\u64CD\u4F5C" popover="auto"><button id="detailShare"><span class="detail-tool-icon" data-icon="share"></span>\u5206\u4EAB</button>${!m.deleted ? '<button id="detailEdit"><span class="detail-tool-icon" data-icon="edit"></span>\u7F16\u8F91</button>' : ""}<button id="detailCopy"><span class="detail-tool-icon" data-icon="copy"></span>\u590D\u5236</button><hr>${window.memoDesktop ? '<button id="detailWindow">\u65B0\u7A97\u53E3\u6253\u5F00</button>' : ""}${!m.deleted ? '<button id="detailPin">' + (m.pinned ? "\u53D6\u6D88\u7F6E\u9876" : "\u7F6E\u9876") + '</button><button id="detailFloat">\u52A0\u5165\u6D6E\u7A97</button>' : ""}${!m.deleted && String(m.content || "").trim() && window.memoDesktop ? '<button id="detailInsight">AI \u6D1E\u5BDF</button>' : ""}<button id="detailRelated">\u76F8\u5173\u7B14\u8BB0</button><button id="detailCopyLink">\u590D\u5236\u94FE\u63A5</button>${!m.deleted ? '<button id="detailAnnotate">' + (api.legacyDraft(id) ? "\u6062\u590D\u6279\u6CE8\u8349\u7A3F" : "\u6279\u6CE8") + "</button>" : ""}<button id="detailMore" data-action="more" aria-haspopup="menu" aria-expanded="false">\u66F4\u591A ${icon2("next").replace('class="bi ', 'class="more-chevron bi ')}</button><div class="memo-more-menu detail-more-menu" role="menu" aria-label="\u66F4\u591A\u7B14\u8BB0\u64CD\u4F5C" hidden><button id="detailHistory">\u5386\u53F2\u7248\u672C</button>${!m.deleted ? '<button id="detailChangeDate">\u4FEE\u6539\u65E5\u671F</button>' : ""}<div class="menu-meta"><span>\u5B57\u6570\u7EDF\u8BA1: ${api.wordCount(m)}</span><span>\u7F16\u8F91\u4E8E ${esc(menuEditedDate(m.updated || m.created))}</span></div></div>${!m.deleted ? '<button id="detailDelete" class="danger">\u5220\u9664</button>' : ""}</div>
        <div id="annotationList"></div>
        </article>
        </div>
      </div>
      <aside class="detail-relations"${tabs.length ? "" : " hidden"}>
        <div id="detailRelationHeader" class="memo-detail-header"></div>
        <div id="detailTabContent" class="detail-tab-content" role="tabpanel" tabindex="0"></div>
      </aside>
    </section>`);
      $2("#dialog").classList.remove("has-relations", "single-pane");
      $2("#dialog").classList.add("note-detail-dialog", tabs.length ? "has-relations" : "single-pane");
      const header = $2("#dialog .dialog-header");
      header.querySelector("#detailBack")?.remove();
      header.querySelector(".detail-switcher")?.remove();
      if (detailTrail.length) {
        const b = document.createElement("button");
        b.id = "detailBack";
        b.type = "button";
        b.setAttribute("aria-label", "\u8FD4\u56DE\u4E0A\u4E00\u6761\u7B14\u8BB0");
        b.innerHTML = icon2("back");
        b.onclick = () => {
          let previous2 = detailTrail.pop();
          while (previous2 && !note(previous2.id)) previous2 = detailTrail.pop();
          if (previous2) openDetail(previous2.id, previous2.tab, true, previous2);
          else {
            b.remove();
            api.toast("\u4E4B\u524D\u7684\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528");
          }
        };
        header.prepend(b);
      }
      const switcher = document.createElement("div");
      switcher.className = "detail-switcher";
      switcher.innerHTML = '<button id="detailSwitch" type="button" aria-haspopup="menu" aria-expanded="false">\u21BB <span>\u5207\u6362\u5185\u5BB9</span></button><div class="detail-tabs" id="detailTabs" role="menu" aria-label="\u5207\u6362\u5185\u5BB9" hidden></div>';
      header.insertBefore(switcher, header.querySelector("#closeDialog"));
      switcher.hidden = tabs.length <= 1;
      const switchButton = switcher.querySelector("#detailSwitch"), switchMenu = switcher.querySelector("#detailTabs");
      switchButton.onclick = (event) => {
        switchMenu.hidden = !switchMenu.hidden;
        switchButton.setAttribute("aria-expanded", String(!switchMenu.hidden));
        if (!switchMenu.hidden && event.detail === 0) switchMenu.querySelector("[aria-checked=true]")?.focus();
      };
      switcher.addEventListener("keydown", (event) => {
        if (switchMenu.hidden) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          switchMenu.hidden = true;
          switchButton.setAttribute("aria-expanded", "false");
          switchButton.focus();
          return;
        }
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          const items = [...switchMenu.querySelectorAll("[role=menuitemradio]")], index = items.indexOf(document.activeElement), next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
          event.preventDefault();
          items[next]?.focus();
        }
      });
      const detailDialog = $2("#dialog");
      detailDialog.detailSwitchController?.abort();
      const switchController = new AbortController();
      detailDialog.detailSwitchController = switchController;
      detailDialog.addEventListener("click", (event) => {
        if (!switchMenu.hidden && !switcher.contains(event.target)) {
          switchMenu.hidden = true;
          switchButton.setAttribute("aria-expanded", "false");
        }
      }, { signal: switchController.signal });
      detailDialog.addEventListener("close", () => {
        if (!detailDialog.open) switchController.abort();
      }, { signal: switchController.signal });
      const relationSection = $2(".note-detail");
      let relatedMode = restoredRelated ? "\u4E0A\u6B21 " + restoredRelated.mode : largeRelated ? "\u6807\u7B7E\u3001\u5F15\u7528 \xB7 \u6B63\u5728\u8BA1\u7B97\u5185\u5BB9\u5173\u7CFB" : initialMode, relatedRequest = null, relatedIndexed = restoredRelated?.indexed || 0;
      relationSection.relatedResult = restoredRelated;
      const detailRelatedStatus = () => $2("#detailRelationHeader .relation-hint");
      relationSection.expandedRelations = new Set(restore?.expandedRelations || relationSection.expandedRelations || []);
      const attachRelationLinks = () => {
        document.querySelectorAll("#detailTabContent [data-relation-menu]").forEach((b) => b.onclick = () => openRelationMenu(b));
        document.querySelectorAll("#detailTabContent [data-relation-open]").forEach((b) => b.onclick = () => openDetail(b.dataset.relationOpen, b.matches(".relation-parent,.relation-source") ? "quoted" : "auto"));
        document.querySelectorAll("#detailTabContent [data-relation-image]").forEach((b) => b.onclick = () => {
          const source = note(b.dataset.relationId), index = Number(b.dataset.relationImage);
          if (source) api.image(source.images[index], source.images, index);
        });
        document.querySelectorAll("#detailTabContent [data-relation-expand]").forEach((btn) => {
          const id2 = btn.dataset.relationExpand, body = btn.closest(".relation-card")?.querySelector(".relation-body");
          if (!body) return;
          const apply = () => {
            const expanded = relationSection.expandedRelations.has(id2), overflow = body.scrollHeight > 240;
            body.classList.toggle("is-collapsed", overflow && !expanded);
            btn.hidden = !expanded && !overflow;
            btn.textContent = expanded ? "\u6536\u8D77" : "\u5C55\u5F00";
            btn.setAttribute("aria-expanded", String(expanded));
          };
          btn.onclick = () => {
            if (relationSection.expandedRelations.has(id2)) relationSection.expandedRelations.delete(id2);
            else relationSection.expandedRelations.add(id2);
            apply();
          };
          requestAnimationFrame(apply);
        });
      };
      relationSection.dataset.hideSharedTags = String(restore?.hideSharedTags === true);
      relationSection.tabPositions = JSON.parse(JSON.stringify(restore?.tabPositions || {}));
      relationSection.saveTabPosition = () => {
        const key = relationSection.dataset.relationView;
        if (!key) return;
        const panel = $2("#detailTabContent");
        relationSection.tabPositions[key] = {
          scroll: panel.scrollTop,
          body: $2("#dialogBody").scrollTop,
          cards: [...panel.querySelectorAll("[data-relation-id] .relation-body")].map((body) => ({ id: body.closest("[data-relation-id]").dataset.relationId, scroll: body.scrollTop }))
        };
      };
      const restoreTabPosition = (key) => {
        const position = relationSection.tabPositions[key], panel = $2("#detailTabContent");
        for (const body of panel.querySelectorAll("[data-relation-id] .relation-body")) {
          body.scrollTop = position?.cards.find((card) => card.id === body.closest("[data-relation-id]").dataset.relationId)?.scroll || 0;
        }
        panel.scrollTop = position?.scroll || 0;
        if (innerWidth < 760) $2("#dialogBody").scrollTop = position?.body || 0;
      };
      if (!m.deleted) {
        const discovery = document.createElement("button");
        discovery.type = "button";
        discovery.id = "detailDiscover";
        discovery.textContent = "\u53D1\u73B0\u76F8\u5173\u8BB0\u5F55";
        discovery.className = "discovery-link";
        discovery.onclick = () => showDiscovery(m.id);
        $2("#dialog .detail-section-row")?.append(discovery);
        discoveryHint(discovery, id, "\u53D1\u73B0\u76F8\u5173\u8BB0\u5F55");
        const walk = document.createElement("button");
        walk.type = "button";
        walk.id = "detailWalk";
        walk.textContent = "\u7EE7\u7EED\u63A2\u7D22";
        walk.className = "discovery-link";
        walk.onclick = () => openWalk(id);
        $2("#dialog .detail-section-row")?.append(walk);
      }
      const selectTab = (key, focus = false, force = false) => {
        const selected2 = tabs.find((item) => item.key === key) || tabs[0];
        const current = selected2?.key || "";
        if (current !== "similar" && relatedRequest) {
          window.memoDesktop?.aiSemanticCancel?.(relatedRequest.requestId);
          relatedRequest = null;
        }
        if (relationSection.dataset.relationView === current && !force) {
          if (focus) $2('#detailTabs [aria-selected="true"]')?.focus({ preventScroll: true });
          return;
        }
        const relationMenu = $2("#relationActions");
        if (relationMenu?.matches(":popover-open")) relationMenu.hidePopover();
        const previousRelatedMenu = $2("#detailRelatedMenu");
        if (previousRelatedMenu?.matches(":popover-open")) previousRelatedMenu.hidePopover();
        relationSection.saveTabPosition();
        relationSection.dataset.relationView = current;
        const tabsRoot = $2("#detailTabs");
        tabsRoot.replaceChildren();
        for (const item of tabs) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "detail-tab";
          b.dataset.detailTab = item.key;
          b.id = "detail-tab-" + item.key;
          b.setAttribute("role", "menuitemradio");
          b.setAttribute("aria-controls", "detailTabContent");
          b.setAttribute("aria-checked", String(item.key === current));
          b.setAttribute("aria-selected", String(item.key === current));
          b.tabIndex = 0;
          b.textContent = item.label;
          b.onclick = () => {
            tabsRoot.hidden = true;
            switchButton.setAttribute("aria-expanded", "false");
            selectTab(item.key);
            switchButton.focus({ preventScroll: true });
          };
          tabsRoot.append(b);
        }
        if (focus) tabsRoot.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
        const content = $2("#detailTabContent");
        content.replaceChildren();
        content.setAttribute("aria-label", selected2 ? selected2.label + "\u7B14\u8BB0" : "\u7B14\u8BB0\u5173\u7CFB");
        if (!selected2) {
          $2("#detailRelationHeader").replaceChildren();
          emptyNote(content, "\u8FD8\u6CA1\u6709\u5F15\u7528\u3001\u88AB\u5F15\u7528\u6216\u76F8\u5173\u7B14\u8BB0\u3002");
          return;
        }
        const sourceTags = MemoCore.tagsOf(m.content), hideSharedTags = relationSection.dataset.hideSharedTags === "true", feedbackRows = relatedFeedback(), visibleNotes = current === "similar" ? selected2.notes.filter((item) => !isDismissed(m, item, feedbackRows) && (!hideSharedTags || !MemoCore.tagsOf(item.content).some((tag) => sourceTags.includes(tag)))) : selected2.notes;
        const heading = current === "similar" ? `${visibleNotes.length} \u6761\u76F8\u5173\u7B14\u8BB0` : current === "quote" ? `${selected2.count} \u6761\u5F15\u7528\u7B14\u8BB0` : `\u88AB ${selected2.count} \u6761\u7B14\u8BB0\u5F15\u7528`;
        const relationHeader = $2("#detailRelationHeader");
        relationHeader.innerHTML = current === "similar" ? `<h3 class="relation-count">${heading}</h3><div class="relation-meta"><span class="relation-hint" role="status">${/正在计算|未完成/.test(relatedMode) ? esc(relatedMode) : ""}</span><details id="detailRelatedDetails" class="local-ai-meta-details"><summary>\u5339\u914D\u8BE6\u60C5</summary><p id="detailRelatedMethod">\u672C\u673A ${esc(relatedMode)}${relatedIndexed ? " \xB7 \u5DF2\u7D22\u5F15 " + relatedIndexed + " \u6761" : ""}\uFF0C\u4EC5\u4F9B\u53C2\u8003</p></details></div><div class="detail-relation-actions"><button id="detailRelatedShare" type="button" aria-label="\u5206\u4EAB\u76F8\u5173\u7B14\u8BB0" title="\u751F\u6210\u5206\u4EAB\u56FE" ${relatedMode.includes("\u6B63\u5728\u8BA1\u7B97") ? "disabled" : ""}>${menuGlyph("share")}</button><button id="detailRelatedMore" type="button" aria-label="\u76F8\u5173\u7B14\u8BB0\u66F4\u591A\u64CD\u4F5C" aria-haspopup="menu" aria-expanded="false" title="\u66F4\u591A">${icon2("ellipsis")}</button></div><div id="detailRelatedMenu" class="detail-related-menu" role="menu" popover="auto"><button id="hideRelatedSameTags" type="button" role="menuitemcheckbox" aria-checked="${hideSharedTags}"><span class="menu-check" aria-hidden="true">${hideSharedTags ? "\u2713" : ""}</span><span>\u9690\u85CF\u540C\u6807\u7B7E\u7B14\u8BB0</span></button><button id="detailRelatedRestoreDismissed" type="button" role="menuitem" ${relatedFeedback().some((r) => r[0] === m.id) ? "" : "hidden"}>\u6062\u590D\u9690\u85CF\u7684\u63A8\u8350</button>${!m.deleted && !MemoCore.isDocument(m) && String(m.content || "").trim() ? '<button id="detailRelatedText" type="button" role="menuitem">\u67E5\u627E\u5185\u5BB9\u5173\u8054</button><button id="detailRelatedVector" type="button" role="menuitem">\u672C\u673A\u8BED\u4E49\u5411\u91CF\u68C0\u7D22</button><button id="detailRelatedReset" type="button" role="menuitem">\u6062\u590D\u6807\u7B7E\u4E0E\u5F15\u7528</button>' : ""}</div>` : `<h3 class="relation-count">${heading}</h3>`;
        if (current === "similar") {
          $2("#detailRelatedShare").onclick = () => shareFromDetail(m);
          const relatedMore = $2("#detailRelatedMore"), relatedMenu = $2("#detailRelatedMenu");
          relatedMore.onclick = (event) => {
            if (relatedMenu.matches(":popover-open")) {
              relatedMenu.hidePopover();
              return;
            }
            relatedMenu.showPopover();
            const a = relatedMore.getBoundingClientRect(), r = relatedMenu.getBoundingClientRect();
            relatedMenu.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, a.right - r.width)) + "px";
            relatedMenu.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, a.bottom + 4)) + "px";
            relatedMenu.tabIndex = -1;
            (event.detail === 0 ? relatedMenu.querySelector("button") : relatedMenu).focus({ preventScroll: true });
          };
          relatedMenu.addEventListener("toggle", () => relatedMore.setAttribute("aria-expanded", String(relatedMenu.matches(":popover-open"))));
          $2("#hideRelatedSameTags").onclick = () => {
            const checked = !$2("#hideRelatedSameTags").getAttribute("aria-checked").startsWith("true");
            relationSection.dataset.hideSharedTags = String(checked);
            relatedMenu.hidePopover();
            selectTab(current, false, true);
            $2("#detailRelatedMore")?.focus({ preventScroll: true });
          };
          $2("#detailRelatedRestoreDismissed").onclick = () => {
            try {
              const n = restoreRelated(m);
              relatedMenu.hidePopover();
              selectTab(current, false, true);
              api.toast("\u5DF2\u6062\u590D " + n + " \u6761\u9690\u85CF\u63A8\u8350");
            } catch (e) {
              api.toast("\u65E0\u6CD5\u6062\u590D\u672C\u673A\u63A8\u8350\u8BBE\u7F6E");
            }
          };
          const shortNotes = () => api.state().memos.filter((x) => !x.deleted && !MemoCore.isDocument(x));
          const setRelated = (rows, mode, indexed = 0) => {
            if (!relationSection.isConnected) return;
            selected2.notes = rows;
            selected2.count = rows.length;
            relatedMode = mode;
            relatedIndexed = indexed;
            relationSection.relatedResult = mode === "\u6807\u7B7E\u4E0E\u5F15\u7528" ? null : { mode, indexed, ids: rows.map((r) => r.id), anchorUpdated: m.updated };
            selectTab("similar", false, true);
          };
          const cancelRelated = () => {
            if (relatedRequest) {
              window.memoDesktop?.aiSemanticCancel?.(relatedRequest.requestId);
              relatedRequest = null;
            }
          };
          const reset = $2("#detailRelatedReset"), text = $2("#detailRelatedText"), vector = $2("#detailRelatedVector");
          if (reset) reset.onclick = () => {
            cancelRelated();
            relatedMenu.hidePopover();
            setRelated(related.map((r) => r.memo), "\u6807\u7B7E\u4E0E\u5F15\u7528");
          };
          if (text) text.onclick = () => {
            cancelRelated();
            relatedMenu.hidePopover();
            const results = MemoCore.recommendMemos(shortNotes(), id, { limit: 20, minimum: 0.12 });
            setRelated(results.map((r) => r.memo), "\u5185\u5BB9\u8BCD\u9879\u3001\u6807\u7B7E\u4E0E\u5F15\u7528");
          };
          if (vector) vector.onclick = async () => {
            relatedMenu.hidePopover();
            if (relatedRequest) {
              cancelRelated();
              vector.textContent = "\u672C\u673A\u8BED\u4E49\u5411\u91CF\u68C0\u7D22";
              if (detailRelatedStatus()) detailRelatedStatus().textContent = "\u672C\u673A\u8BED\u4E49\u68C0\u7D22\u5DF2\u505C\u6B62\uFF1B\u4FDD\u7559\u73B0\u6709\u7ED3\u679C";
              return;
            }
            if (!window.memoDesktop?.aiRelatedSemantic) {
              api.toast("\u5F53\u524D\u7248\u672C\u4E0D\u652F\u6301\u672C\u673A\u8BED\u4E49\u6A21\u578B");
              return;
            }
            const status = detailRelatedStatus();
            status.textContent = "\u68C0\u67E5\u672C\u673A Ollama \u4E0E bge-m3 \u6A21\u578B\u2026";
            const request = window.memoDesktop.aiRelatedSemantic(id, (p) => {
              if (!relationSection.isConnected) {
                window.memoDesktop.aiSemanticCancel?.(request.requestId);
                return;
              }
              if (relatedRequest === request && relationSection.dataset.relationView === "similar" && detailRelatedStatus()) detailRelatedStatus().textContent = p.stage === "index" ? "\u672C\u673A\u5411\u91CF\u7D22\u5F15 " + p.indexed + "/" + p.total + " \u6761 \xB7 \u518D\u6B21\u9009\u62E9\u53EF\u505C\u6B62" : "\u68C0\u67E5\u672C\u673A\u6A21\u578B\u2026";
            });
            relatedRequest = request;
            vector.textContent = "\u505C\u6B62\u672C\u673A\u8BED\u4E49\u68C0\u7D22";
            try {
              const result = await request.result;
              if (relatedRequest !== request || !relationSection.isConnected) return;
              if (note(id)?.updated !== m.updated) {
                api.toast("\u7B14\u8BB0\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u8BE6\u60C5");
                return;
              }
              setRelated(result.ids.map((id2) => shortNotes().find((m2) => m2.id === id2)).filter(Boolean), "\u8BED\u4E49\u5411\u91CF\u68C0\u7D22", result.indexed);
            } catch (e) {
              if (relatedRequest === request && relationSection.isConnected && detailRelatedStatus()) detailRelatedStatus().textContent = "\u672C\u673A\u5411\u91CF\u4E0D\u53EF\u7528\uFF0C\u4FDD\u7559\u73B0\u6709\u7ED3\u679C\u3002" + String(e.message || e).replace(/^Error invoking remote method.*?Error: /, "");
            } finally {
              if (relatedRequest === request) {
                relatedRequest = null;
                if (vector.isConnected) vector.textContent = "\u672C\u673A\u8BED\u4E49\u5411\u91CF\u68C0\u7D22";
              }
            }
          };
        }
        if (!visibleNotes.length) emptyNote(content, "\u6682\u65E0\u7B26\u5408\u6761\u4EF6\u7684\u76F8\u5173\u7B14\u8BB0\u3002");
        for (const item of visibleNotes) content.insertAdjacentHTML("beforeend", relationCard(item));
        attachRelationLinks();
        restoreTabPosition(current);
      };
      selectTab(tab);
      if (largeRelated) largeRelated.then((result) => {
        if (!relationSection.isConnected || !detailDialog.open || relatedRequest || relatedMode !== "\u6807\u7B7E\u3001\u5F15\u7528 \xB7 \u6B63\u5728\u8BA1\u7B97\u5185\u5BB9\u5173\u7CFB") return;
        const similar = tabs.find((t) => t.key === "similar");
        if (!similar) return;
        similar.notes = result.strict.slice(0, 20).map((r) => r.memo);
        similar.count = similar.notes.length;
        relatedMode = initialMode;
        if (relationSection.dataset.relationView === "similar") selectTab("similar", false, true);
      }).catch(() => {
        if (relationSection.isConnected && detailDialog.open && relatedMode === "\u6807\u7B7E\u3001\u5F15\u7528 \xB7 \u6B63\u5728\u8BA1\u7B97\u5185\u5BB9\u5173\u7CFB") {
          relatedMode = "\u5185\u5BB9\u8BA1\u7B97\u672A\u5B8C\u6210\uFF0C\u4EC5\u6807\u7B7E\u4E0E\u5F15\u7528";
          if (relationSection.dataset.relationView === "similar") selectTab("similar", false, true);
        }
      });
      detailDialog.addEventListener("close", () => {
        if (relatedRequest) {
          window.memoDesktop?.aiSemanticCancel?.(relatedRequest.requestId);
          relatedRequest = null;
        }
      }, { once: true });
      const glyphMap = { edit: "edit", copy: "copy" };
      document.querySelectorAll("#dialogBody .detail-tool-icon[data-icon]").forEach((el) => {
        el.innerHTML = menuGlyph(glyphMap[el.dataset.icon] || el.dataset.icon);
      });
      const actions = $2("#detailActions"), actionsToggle = $2("#detailActionsToggle");
      actions.querySelectorAll("button").forEach((b) => b.setAttribute("role", "menuitem"));
      actionsToggle.onclick = (e) => {
        if (actions.matches(":popover-open")) {
          actions.hidePopover();
          return;
        }
        actions.showPopover();
        const a = actionsToggle.getBoundingClientRect(), r = actions.getBoundingClientRect();
        actions.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, a.left)) + "px";
        actions.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, a.bottom + 4)) + "px";
        actions.tabIndex = -1;
        (e.detail === 0 ? actions.querySelector("button") : actions).focus({ preventScroll: true });
      };
      actions.addEventListener("toggle", () => actionsToggle.setAttribute("aria-expanded", String(actions.matches(":popover-open"))));
      const more = $2("#detailMore"), sub = actions.querySelector(".detail-more-menu");
      more.onpointerenter = () => toggleMore(actions, true, true);
      more.onclick = () => toggleMore(actions, sub.hidden, true);
      actions.querySelectorAll(":scope>button:not(#detailMore)").forEach((button) => button.onpointerenter = () => toggleMore(actions, false));
      actions.addEventListener("toggle", () => {
        if (!actions.matches(":popover-open")) toggleMore(actions, false);
      });
      actions.addEventListener("click", (e) => {
        if (e.target.closest("button") !== more && e.target.closest("button") && actions.isConnected && actions.matches(":popover-open")) actions.hidePopover();
      });
      actions.onkeydown = (e) => {
        const inside = sub.contains(document.activeElement), items = [...(inside ? sub : actions).querySelectorAll(inside ? "button" : ":scope>button")], i = items.indexOf(document.activeElement);
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          items[e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
        } else if (e.key === "ArrowRight" && document.activeElement === more) {
          e.preventDefault();
          toggleMore(actions, true, true);
          sub.querySelector("button")?.focus();
        } else if (e.key === "ArrowLeft" && inside) {
          e.preventDefault();
          toggleMore(actions, false);
          more.focus();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (inside) {
            toggleMore(actions, false);
            more.focus();
          } else {
            actions.hidePopover();
            actionsToggle.focus({ preventScroll: true });
          }
        }
      };
      const closeActions = () => {
        const relationMenu = $2("#relationActions");
        if (relationMenu?.matches(":popover-open")) relationMenu.hidePopover();
        const relatedMenu = $2("#detailRelatedMenu");
        if (relatedMenu?.matches(":popover-open")) relatedMenu.hidePopover();
        if (actions.isConnected && actions.matches(":popover-open")) actions.hidePopover();
      };
      $2("#dialogBody").onscroll = closeActions;
      $2(".detail-primary-scroll").addEventListener("scroll", closeActions, { passive: true });
      $2("#detailTabContent").addEventListener("scroll", closeActions, { passive: true });
      $2("#detailEdit")?.addEventListener("click", () => startDetailEditing(m));
      $2(".detail-current-card .memo-content").ondblclick = (event) => {
        if (!event.target.closest("a,button,[contenteditable]")) startDetailEditing(m);
      };
      $2("#detailAnnotate")?.addEventListener("click", () => api.annotate(id));
      $2("#detailChangeDate")?.addEventListener("click", () => openDatePicker(m, actionsToggle));
      $2("#detailDelete")?.addEventListener("click", async () => {
        if (api.busy()) return;
        if (api.editingId() === id) {
          api.toast("\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u8FD9\u6761\u7B14\u8BB0\u7684\u7F16\u8F91");
          return;
        }
        const before = MemoCore.clone(api.state());
        if (await api.commit(MemoCore.batch(before, [id], "delete"))) {
          const after = MemoCore.clone(api.state());
          $2("#dialog").close();
          api.toast("\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9", () => api.undo(before, after));
        }
      });
      $2("#detailShare").onclick = () => shareFromDetail(m);
      $2("#detailHistory").onclick = () => showHistory(id);
      $2("#detailCopy").onclick = () => copyValue(memoCopyText(m), memoCopyHTML(m));
      $2("#detailWindow")?.addEventListener("click", () => openWindow(id, false));
      $2("#detailPin")?.addEventListener("click", async () => {
        if (api.busy()) return;
        const desired = MemoCore.clone(api.state()), target = desired.memos.find((item) => item.id === id);
        if (!target || target.deleted) return;
        target.pinned = !target.pinned;
        if (await api.commit(desired)) {
          const saved = captureDetail();
          if (saved) openDetail(saved.id, saved.tab, true, saved);
        }
      });
      $2("#detailFloat")?.addEventListener("click", () => addFloat(id));
      const insight = $2("#detailInsight");
      if (insight) insight.onclick = () => {
        if (actions.matches(":popover-open")) actions.hidePopover();
        window.MemoShell?.insightAbout(m.id);
      };
      $2("#detailRelated").onclick = () => openDetail(id);
      $2("#detailCopyLink").onclick = () => copyReference(m);
      document.querySelectorAll("[data-detail-image]").forEach((b) => b.onclick = () => api.image(m.images[Number(b.dataset.detailImage)], m.images, Number(b.dataset.detailImage)));
      const provenance = $2("#detailProvenance");
      if (provenance) {
        const parent = note(m.annotationOf), b = document.createElement("button");
        b.type = "button";
        b.innerHTML = '<span class="detail-source-label">\u5173\u8054\u81EA\uFF1A</span><span class="ref-arrow" aria-hidden="true">' + icon2("external") + "</span>" + (parent?.deleted ? '<span class="source-state">\u56DE\u6536\u7AD9</span>' : !parent ? '<span class="source-state">\u539F\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528</span>' : "");
        b.title = parent ? sourceSummary(parent) : "\u672C\u5730\u6682\u65F6\u627E\u4E0D\u5230\u539F\u7B14\u8BB0\uFF0C\u5F15\u7528\u5173\u7CFB\u4ECD\u4FDD\u7559\u3002";
        b.setAttribute("aria-label", "\u67E5\u770B\u6279\u6CE8\u6765\u6E90\uFF1A" + b.title);
        b.disabled = !parent || parent.deleted;
        b.onclick = () => openDetail(m.annotationOf, "links");
        provenance.append(b);
      }
      document.querySelectorAll("[data-relation-open]").forEach((b) => b.onclick = () => openDetail(b.dataset.relationOpen, b.matches(".relation-parent,.relation-source") ? "quoted" : "auto"));
      document.querySelectorAll("[data-relation-image]").forEach((b) => b.onclick = () => {
        const source = note(b.dataset.relationId), index = Number(b.dataset.relationImage);
        if (source) api.image(source.images[index], source.images, index);
      });
      if (restore) restoreDetail(restore);
      else scrollSelectors.forEach((selector) => {
        const el = $2(selector);
        if (el) el.scrollTop = 0;
      });
    }
    const sourceSummary = (m) => m.missing ? "\u539F\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528" : (m.created ? cardDate(m.created).slice(0, 10) + ": " : "") + tokenText(m.content.trim().replace(/\s+/g, " ") || "\u56FE\u7247\u7B14\u8BB0") + (m.deleted ? "\uFF08\u56DE\u6536\u7AD9\uFF09" : "");
    function referenceSources(m) {
      return MemoCore.relationships(api.state().memos, m.id).outgoing.map((source) => `<button type="button" class="relation-source${source.missing ? " is-missing" : ""}" ${source.missing ? "disabled" : 'data-relation-open="' + source.id + '"'} title="${esc(sourceSummary(source))}" aria-label="\u67E5\u770B\u5F15\u7528\u6765\u6E90\uFF1A${esc(sourceSummary(source))}"><span class="ref-arrow" aria-hidden="true">${icon2("linkedMemo")}</span><span class="detail-source-summary">${esc(sourceSummary(source))}</span></button>`).join("");
    }
    function relationCard(m, current = false) {
      if (m.missing) return `<article class="relation-card is-missing" data-missing-source="${esc(m.id)}"><p class="detail-empty">\u539F\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528</p><p class="detail-source-status">\u672C\u5730\u6682\u65F6\u627E\u4E0D\u5230\u539F\u7B14\u8BB0\uFF0C\u5F15\u7528\u5173\u7CFB\u4ECD\u4FDD\u7559\u3002</p></article>`;
      const parentId = m.annotationOf || m.relatedTo, parent = parentId ? note(parentId) : null, tmp = document.createElement("template");
      tmp.innerHTML = api.rich(m);
      return `<article class="relation-card${current ? " relation-card-current" : ""}" data-relation-id="${m.id}">
      <div class="relation-card-head"><button class="relation-date" type="button" data-relation-open="${m.id}" aria-label="\u6253\u5F00\u7B14\u8BB0\u8BE6\u60C5"><time datetime="${m.created}">${esc(cardDate(m.created))}${m.deleted ? " \xB7 \u56DE\u6536\u7AD9" : ""}</time></button><button class="relation-more" type="button" data-relation-menu="${m.id}" aria-label="\u7B14\u8BB0\u64CD\u4F5C" aria-haspopup="menu" aria-expanded="false">\xB7\xB7\xB7</button></div>
      ${m.annotationOf ? `<button class="relation-parent" type="button" ${parent && !parent.deleted ? 'data-relation-open="' + parentId + '"' : "disabled"} aria-label="\u67E5\u770B\u6279\u6CE8\u6765\u6E90\uFF1A${esc(parent ? sourceSummary(parent) : "\u539F\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528\uFF0C\u5F15\u7528\u5173\u7CFB\u4ECD\u4FDD\u7559")}" title="${esc(parent ? sourceSummary(parent) : "\u672C\u5730\u6682\u65F6\u627E\u4E0D\u5230\u539F\u7B14\u8BB0\uFF0C\u5F15\u7528\u5173\u7CFB\u4ECD\u4FDD\u7559\u3002")}"><span class="detail-source-label">\u5173\u8054\u81EA\uFF1A</span><span class="ref-arrow" aria-hidden="true">${icon2("external")}</span>${parent?.deleted ? '<span class="source-state">\u56DE\u6536\u7AD9</span>' : !parent ? '<span class="source-state">\u539F\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528</span>' : ""}</button>` : ""}
      <div class="relation-body-wrap"><div class="relation-body">${tmp.innerHTML}</div><button class="relation-expand" type="button" data-relation-expand="${m.id}" aria-expanded="false" hidden>\u5C55\u5F00</button></div>
      ${m.images?.length ? `<div class="memo-images">${m.images.map((src, i) => `<button type="button" data-relation-image="${i}" data-relation-id="${m.id}" aria-label="\u67E5\u770B\u56FE\u7247 ${i + 1}"><img src="${src}" alt="\u7B14\u8BB0\u56FE\u7247 ${i + 1}" loading="lazy"></button>`).join("")}</div>` : ""}
      ${m.audio ? `<audio class="relation-audio" controls preload="metadata" src="${esc(m.audio)}" aria-label="\u7B14\u8BB0\u8BED\u97F3"></audio>` : ""}
      ${m.video ? `<video class="relation-video" controls preload="metadata" playsinline src="${esc(m.video)}" aria-label="\u7B14\u8BB0\u89C6\u9891"></video>` : ""}
    </article>`;
    }
    function relatedMarkup(m, links) {
      const outgoing = links.outgoing.filter((row2) => row2.id !== m.annotationOf && !row2.deleted), incoming = [...new Map(links.incoming.map((row2) => [row2.id, row2])).values()];
      if (!outgoing.length && !incoming.length) return "";
      const collapse = api.state().display?.collapseReferences !== false, simple = outgoing.length + incoming.length <= 2 && (outgoing.length === 1 || incoming.length === 1), expanded = relatedExpanded.has(m.id), showRows = !collapse || simple || expanded;
      const counts = [outgoing.length ? `\u5F15\u7528 ${outgoing.length} \u6761` : "", incoming.length ? `\u88AB ${incoming.length} \u6761\u7B14\u8BB0\u5F15\u7528` : ""].filter(Boolean).join(" \xB7 ");
      const relationRow = (item, kind, firstIncoming = false) => `<button type="button" class="related-memo ${kind === "incoming" ? "reference-incoming" : ""} ${firstIncoming ? "reference-group-start" : ""}" data-related-open="${esc(item.id)}" data-related-kind="${kind}" ${item.missing ? "disabled" : ""} title="${esc(sourceSummary(item))}" aria-label="${esc(sourceSummary(item))}"><span class="ref-arrow" aria-hidden="true">${icon2(kind === "incoming" ? "backlinkedMemo" : "linkedMemo")}</span><span class="related-memo-text">${esc(sourceSummary(item))}</span></button>`;
      let html = '<div class="related-memos">';
      if (collapse && !simple) html += `<button type="button" class="related-memos-toggle" data-related-toggle="${esc(m.id)}" aria-expanded="${expanded}"><span>${counts}</span>${icon2("down")}</button>`;
      if (showRows) html += `<div class="related-list">${outgoing.map((item) => relationRow(item, "outgoing")).join("")}${incoming.map((item, index) => relationRow(item, "incoming", index === 0 && (!collapse || !simple))).join("")}</div>`;
      return html + "</div>";
    }
    async function startMaterialWriting(ids, startLong = true) {
      const chosen = [...new Set(ids)].filter((id) => {
        const m = note(id);
        return m && !m.deleted && !MemoCore.isDocument(m);
      });
      if (!chosen.length) {
        api.toast("\u8BF7\u9009\u62E9\u53EF\u7528\u7684\u77ED\u7B14\u8BB0");
        return false;
      }
      if (chosen.length > 200) {
        api.toast("\u4E00\u6B21\u6700\u591A\u9009\u62E9 200 \u6761\u7D20\u6750");
        return false;
      }
      if (!window.memoDesktop?.newDocument) {
        api.toast("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u6253\u5F00\u5199\u4F5C\u7A97\u53E3");
        return false;
      }
      try {
        if (!await window.memoDesktop.newDocument(startLong ? { materialIds: chosen } : { startLong: false, references: chosen })) throw Error("\u6682\u65F6\u65E0\u6CD5\u6253\u5F00\u65B0\u7A97\u53E3");
        return true;
      } catch (error) {
        api.toast(error.message);
        return false;
      }
    }
    let discoveryList = null;
    const discoveryCache = /* @__PURE__ */ new Map();
    let largeRelatedList = null, largeRelatedVersion = "";
    const largeRelatedCache = /* @__PURE__ */ new Map(), relatedVersion = (list) => list.map((m) => [m.id, m.updated, m.deleted === true, m.form || ""].join("|")).join("\n");
    function largeLocalRelations(id) {
      const bridge = window.memoDesktop, list = api.state().memos, anchor = note(id);
      if (!bridge?.localRelated || list.length < 600 || !anchor || anchor.deleted) return null;
      const version = relatedVersion(list);
      if (largeRelatedList !== list || largeRelatedVersion !== version) {
        for (const e of largeRelatedCache.values()) if (e.pending) bridge.localRelatedCancel?.(e.request.requestId).catch(() => {
        });
        largeRelatedCache.clear();
        largeRelatedList = list;
        largeRelatedVersion = version;
      }
      const cached = largeRelatedCache.get(anchor.id);
      if (cached) return cached.promise;
      const pending = [...largeRelatedCache].filter(([, e]) => e.pending);
      if (pending.length >= 2) {
        const [key, entry2] = pending[0];
        largeRelatedCache.delete(key);
        bridge.localRelatedCancel?.(entry2.request.requestId).catch(() => {
        });
      }
      if (largeRelatedCache.size >= 24) {
        for (const [key, e] of largeRelatedCache) if (!e.pending) {
          largeRelatedCache.delete(key);
          break;
        }
      }
      const request = bridge.localRelated(anchor.id), entry = { request, pending: true, promise: null };
      entry.promise = request.result.then((result) => {
        if (api.state().memos !== list || relatedVersion(list) !== version || note(anchor.id)?.updated !== result.sourceUpdated) throw Error("\u8BB0\u5F55\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u76F8\u5173\u8BB0\u5F55");
        const byId = new Map(list.filter((m) => !m.deleted).map((m) => [m.id, m])), expected = list.filter((m) => !m.deleted && (m.id === anchor.id || !MemoCore.isDocument(m))).length;
        if (result.total !== expected) throw Error("\u8BB0\u5F55\u8303\u56F4\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u76F8\u5173\u8BB0\u5F55");
        const map = (rows) => rows.map((r) => {
          const memo = byId.get(r.id);
          if (!memo || memo.updated !== r.updated) throw Error("\u76F8\u5173\u8BB0\u5F55\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u76F8\u5173\u8BB0\u5F55");
          return { memo, similarity: r.similarity, reasons: r.reasons };
        });
        return { normal: map(result.normal), strict: map(result.strict) };
      }).catch((error) => {
        if (largeRelatedCache.get(anchor.id) === entry) largeRelatedCache.delete(anchor.id);
        throw error;
      }).finally(() => {
        entry.pending = false;
      });
      largeRelatedCache.set(anchor.id, entry);
      return entry.promise;
    }
    function discoveryCandidatesAsync(id) {
      const result = largeLocalRelations(id);
      return result ? result.then((r) => r.normal.slice(0, 12).filter((x) => !isDismissed(note(id), x.memo)).slice(0, 5)) : Promise.resolve(discoveryCandidates(id));
    }
    function discoveryCandidates(id) {
      const list = api.state().memos;
      if (list !== discoveryList) {
        discoveryList = list;
        discoveryCache.clear();
      }
      if (!discoveryCache.has(id)) {
        const anchor = note(id), pool = list.filter((m) => !m.deleted && (m.id === anchor?.id || !MemoCore.isDocument(m) && String(m.content || "").trim()));
        discoveryCache.set(id, MemoCore.recommendMemos(pool, id, { limit: 12, minimum: 0.12 }).filter((x) => !isDismissed(anchor, x.memo)).slice(0, 5));
      }
      return discoveryCache.get(id);
    }
    function localFeedback(root, text = "", detail = "") {
      root.replaceChildren();
      root.hidden = !text;
      if (!text) return;
      const label = document.createElement("span");
      label.textContent = text;
      root.append(label);
      if (detail) {
        const more = document.createElement("details"), head = document.createElement("summary"), body = document.createElement("small");
        head.textContent = "\u67E5\u770B\u539F\u56E0";
        body.textContent = String(detail).replace(/^Error invoking remote method.*?Error: /, "").replace(/^Error: /, "");
        more.append(head, body);
        root.append(more);
      }
    }
    function openTopicMap(restored = null) {
      if (api.editingId()) {
        api.toast("\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u5F53\u524D\u7F16\u8F91");
        return;
      }
      const eligible = () => api.state().memos.filter((m) => !m.deleted && !MemoCore.isDocument(m) && String(m.content || "").trim() && Number.isFinite(Date.parse(m.created))).map((m) => ({ id: m.id, content: m.content, created: m.created, updated: m.updated }));
      api.closeMenu();
      api.modal("\u8BA4\u77E5\u5730\u56FE", '<section id="topicMapPanel" class="topic-map-panel"><div id="topicMapEmpty" class="topic-map-empty" role="status" hidden><strong>\u8FD8\u6CA1\u6709\u53EF\u5206\u6790\u7684\u6587\u5B57\u7B14\u8BB0</strong><p>\u7EE7\u7EED\u8BB0\u5F55\uFF0C\u4E3B\u9898\u4F1A\u81EA\u7136\u6D6E\u73B0\u3002</p></div><header class="topic-map-top"><div><strong>\u4F60\u7684\u60F3\u6CD5\uFF0C\u9010\u6E10\u5F62\u6210\u4E3B\u9898</strong><p id="topicMapCoverage" role="status">\u6B63\u5728\u672C\u673A\u8BA1\u7B97\u4E3B\u9898\u2026</p><div id="topicMapFeedback" class="local-ai-feedback" role="status" hidden></div></div><div class="topic-map-actions"><button id="topicMapRebuild" type="button">\u91CD\u65B0\u8BA1\u7B97</button><button id="topicMapVector" type="button">\u672C\u673A\u8BED\u4E49\u805A\u7C7B</button></div></header><div class="topic-map-layout"><div class="topic-map-graphic"><svg id="topicMapSvg" viewBox="0 0 800 440" role="group" aria-label="\u5185\u5BB9\u76F8\u4F3C\u5EA6\u4E3B\u9898\u5730\u56FE"></svg><p id="topicMapDenseHint" class="topic-map-dense-hint" hidden>\u4E3B\u9898\u8F83\u591A\uFF0C\u56FE\u4E2D\u7528\u7F16\u53F7\u8868\u793A\uFF0C\u53EF\u70B9\u51FB\u4E3B\u9898\u67E5\u770B\u539F\u6587\u3002</p><div class="topic-map-time"><label for="topicMapMonth">\u8BB0\u5F55\u8DB3\u8FF9</label><input id="topicMapMonth" type="range" min="0" max="0" value="0" aria-label="\u8BB0\u5F55\u6708\u4EFD"><output id="topicMapDate"></output></div></div><aside class="topic-map-detail"><strong id="topicMapHeading">\u4E3B\u9898</strong><div id="topicMapGroups" class="topic-map-groups"></div><div id="topicMapSources" class="topic-map-sources"></div></aside></div><div class="topic-map-note"><span>\u4E3B\u9898\u7531\u8BB0\u5F55\u76F8\u4F3C\u5EA6\u8BA1\u7B97\uFF0C\u4EC5\u4F9B\u63A2\u7D22\u3002</span> <details id="topicMapDetails" class="local-ai-meta-details" hidden><summary>\u8BA1\u7B97\u8BE6\u60C5</summary><p id="topicMapMethod"></p><p>\u8DDD\u79BB\u4E0D\u662F\u5BA2\u89C2\u5206\u7C7B\uFF1B\u6708\u4EFD\u4EC5\u5C55\u793A\u5F53\u65F6\u5DF2\u8BB0\u5F55\u7684\u7B14\u8BB0\u3002\u672A\u805A\u7C7B\u8BB0\u5F55\u4E5F\u53EF\u67E5\u770B\uFF0C\u6570\u636E\u4EC5\u5728\u672C\u673A\u5904\u7406\u3002</p></details></div></section>');
      const panel = $2("#topicMapPanel"), dialog = $2("#dialog"), status = $2("#topicMapCoverage"), time = $2("#topicMapMonth"), svg = $2("#topicMapSvg"), groupsRoot = $2("#topicMapGroups"), sourcesRoot = $2("#topicMapSources"), heading = $2("#topicMapHeading"), bridge = window.memoDesktop, ns = "http://www.w3.org/2000/svg";
      let model = null, selected2 = "", month = "", months = [], request = null, epoch = 0, notes = /* @__PURE__ */ new Map(), sourceLimit = 50, busy = false, draining = Promise.resolve();
      const feedback = $2("#topicMapFeedback"), tell = (text, detail) => localFeedback(feedback, text, detail), compactMap = matchMedia("(max-width:340px)"), resizeMap = () => {
        if (model && panel.isConnected) render();
      };
      compactMap.addEventListener("change", resizeMap);
      const stop = () => {
        ++epoch;
        busy = false;
        if (request) {
          const old = request;
          request = null;
          draining = Promise.allSettled([old.result, bridge?.topicMapCancel?.(old.requestId)]);
        }
      };
      async function calculate(mode = "text") {
        const run = ++epoch, input = eligible();
        if (!input.length) {
          model = { total: 0, sampled: 0, groups: [], ungrouped: [], months: {}, method: "local-text-clustering" };
          notes = /* @__PURE__ */ new Map();
          months = [];
          month = "";
          selected2 = "other";
          time.max = "0";
          time.value = "0";
          busy = false;
          tell("");
          $2("#topicMapVector").disabled = true;
          render();
          return;
        }
        if (!bridge?.topicMap) {
          status.textContent = "\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u672C\u673A\u4E3B\u9898\u805A\u7C7B";
          return;
        }
        busy = true;
        const loading = mode === "vector" ? "\u6B63\u5728\u68C0\u67E5\u672C\u673A Ollama \u7684 bge-m3 \u6A21\u578B\u2026" : "\u6B63\u5728\u672C\u673A\u8BA1\u7B97\u4E3B\u9898\u2026";
        if (!model) status.textContent = "\u5C1A\u672A\u751F\u6210\u8BA4\u77E5\u5730\u56FE";
        tell(loading);
        $2("#topicMapVector").textContent = "\u505C\u6B62\u8BA1\u7B97";
        $2("#topicMapVector").disabled = false;
        try {
          await draining;
          if (run !== epoch || !panel.isConnected) return;
          request = bridge.topicMap(mode, (p) => {
            if (run === epoch && panel.isConnected) tell(p.stage === "index" ? "\u6B63\u5728\u672C\u673A\u7D22\u5F15 " + p.indexed + "/" + p.total + " \u6761" : "\u6B63\u5728\u68C0\u67E5\u672C\u673A\u6A21\u578B");
          });
          const result = await request.result;
          if (run !== epoch || !panel.isConnected) return;
          const latest = eligible(), previous = new Map(input.map((m) => [m.id, m.updated]));
          if (result.total !== input.length || latest.length !== input.length || latest.some((m) => previous.get(m.id) !== m.updated)) throw Error("\u7B14\u8BB0\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u8BA1\u7B97\u5730\u56FE");
          model = result;
          sourceLimit = 50;
          notes = new Map(input.map((m) => [m.id, m]));
          months = Object.keys(model.months).sort();
          time.max = String(Math.max(0, months.length - 1));
          time.value = time.max;
          month = months.at(-1) || "";
          selected2 = model.groups[0]?.label ? 0 : "other";
          tell("");
          render();
        } catch (e) {
          if (run === epoch && panel.isConnected) tell(mode === "vector" ? model ? "\u672C\u673A\u5411\u91CF\u4E0D\u53EF\u7528\uFF0C\u5DF2\u4FDD\u7559\u73B0\u6709\u5730\u56FE\u3002" : "\u672C\u673A\u5411\u91CF\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5148\u4F7F\u7528\u6587\u5B57\u805A\u7C7B\u3002" : model ? "\u4E3B\u9898\u8BA1\u7B97\u672A\u5B8C\u6210\uFF0C\u5DF2\u4FDD\u7559\u73B0\u6709\u5730\u56FE\u3002" : "\u672C\u673A\u4E3B\u9898\u8BA1\u7B97\u5931\u8D25\u3002", e.message || e);
        } finally {
          if (run === epoch && panel.isConnected) {
            request = null;
            busy = false;
            $2("#topicMapVector").textContent = "\u672C\u673A\u8BED\u4E49\u805A\u7C7B";
            $2("#topicMapVector").disabled = !input.length;
          }
        }
      }
      const active = (ids) => ids.filter((id) => {
        const m = notes.get(id);
        return m && (!month || new Date(m.created).getFullYear() + "-" + String(new Date(m.created).getMonth() + 1).padStart(2, "0") <= month);
      });
      const add = (tag, props, parent = svg, text = "") => {
        const el = document.createElementNS(ns, tag);
        for (const [k, v] of Object.entries(props)) el.setAttribute(k, String(v));
        if (text) el.textContent = text;
        parent.append(el);
        return el;
      };
      function render() {
        if (!model || !panel.isConnected) return;
        svg.replaceChildren();
        groupsRoot.replaceChildren();
        sourcesRoot.replaceChildren();
        $2("#topicMapDate").textContent = month || "\u6682\u65E0\u8BB0\u5F55";
        time.disabled = months.length < 2;
        time.hidden = months.length < 2;
        $2("#topicMapPanel .topic-map-time").hidden = !months.length;
        $2("#topicMapPanel .topic-map-time label").textContent = months.length < 2 ? "\u8BB0\u5F55\u6708\u4EFD" : "\u8BB0\u5F55\u8DB3\u8FF9";
        time.setAttribute("aria-valuetext", month || "\u6682\u65E0\u8BB0\u5F55");
        time.style.setProperty("--topic-progress", (Number(time.max) ? 100 * Number(time.value) / Number(time.max) : 0) + "%");
        const covered = Object.entries(model.months).filter(([key]) => !month || key <= month).reduce((n, [, v]) => n + v, 0);
        status.textContent = model.total ? "\u7D2F\u8BA1 " + covered + " \u6761\u8BB0\u5F55" + (model.sampled < model.total ? " \xB7 \u91C7\u6837 " + model.sampled + " / " + model.total + " \u6761" : "") : "\u6682\u65E0\u53EF\u5206\u6790\u7684\u7B14\u8BB0";
        $2("#topicMapDetails").hidden = !model.total;
        const empty = !model.total;
        panel.classList.toggle("is-empty", empty);
        $2("#topicMapEmpty").hidden = !empty;
        panel.querySelector(".topic-map-top").hidden = empty;
        panel.querySelector(".topic-map-layout").hidden = empty;
        panel.querySelector(".topic-map-note").hidden = empty;
        if (empty) return;
        $2("#topicMapMethod").textContent = (model.method === "local-vector-clustering" ? "\u672C\u673A\u5411\u91CF\u805A\u7C7B" : "\u672C\u673A\u6587\u5B57\u805A\u7C7B") + " \xB7 " + model.sampled + " / " + model.total + " \u6761" + (model.sampled < model.total ? "\uFF08\u5747\u5300\u65F6\u95F4\u91C7\u6837\uFF09" : "\uFF08\u5B8C\u6574\u8986\u76D6\uFF09");
        const activeGroups = model.groups.map((g) => active(g.ids)), many = activeGroups.filter((ids2) => ids2.length > 0).length > 9, dense = many || compactMap.matches && activeGroups.some((ids2) => ids2.length);
        svg.classList.toggle("is-dense-map", dense);
        $2("#topicMapDenseHint").hidden = !dense;
        $2("#topicMapDenseHint").textContent = many ? "\u4E3B\u9898\u8F83\u591A\uFF0C\u56FE\u4E2D\u7528\u7F16\u53F7\u8868\u793A\uFF0C\u53EF\u70B9\u51FB\u4E3B\u9898\u67E5\u770B\u539F\u6587\u3002" : "\u5F53\u524D\u7A97\u53E3\u8F83\u7A84\uFF0C\u56FE\u4E2D\u7528\u7F16\u53F7\u8868\u793A\uFF0C\u4E0B\u65B9\u53EF\u6309\u4E3B\u9898\u67E5\u770B\u539F\u6587\u3002";
        const max = Math.max(1, ...activeGroups.map((a) => a.length));
        for (const [index, g] of model.groups.entries()) {
          const ids2 = activeGroups[index], on = ids2.length > 0;
          const group = add("g", { transform: "translate(" + g.x * 800 + " " + g.y * 440 + ")", role: "button", tabindex: on ? 0 : -1, "aria-label": g.label + "\uFF0C" + ids2.length + " \u6761\u7B14\u8BB0", "aria-pressed": String(selected2 === index), class: "topic-peak" + (selected2 === index ? " selected" : "") + (on ? "" : " inactive") });
          const radius = (dense ? 12 : 18) + (dense ? 26 : 44) * Math.sqrt(ids2.length / max), rings = on ? Math.min(6, Math.max(2, Math.ceil(Math.sqrt(ids2.length)))) : 1;
          for (let r = rings; r >= 1; r--) {
            const scale = r / rings;
            add("ellipse", { cx: 0, cy: 0, rx: radius * scale, ry: radius * 0.64 * scale, class: "topic-contour", opacity: on ? 0.25 + 0.11 * (rings - r) : 0.2 }, group);
          }
          if (on) {
            add("title", {}, group, g.label + " \xB7 " + ids2.length + " \u6761");
            if (dense) {
              add("text", { x: 0, y: 0, "text-anchor": "middle", "dominant-baseline": "central", class: "topic-label topic-index" }, group, String(index + 1));
            } else {
              add("circle", { cx: 0, cy: 0, r: 4, class: "topic-point" }, group);
              add("text", { x: 0, y: -radius * 0.64 - 10, "text-anchor": "middle", class: "topic-label topic-label-full" }, group, g.label);
              const chars = Array.from(g.label);
              add("text", { x: 0, y: -radius * 0.64 - 10, "text-anchor": "middle", class: "topic-label topic-label-compact" }, group, chars.length > 7 ? chars.slice(0, 6).join("") + "\u2026" : g.label);
              add("text", { x: 0, y: radius * 0.64 + 16, "text-anchor": "middle", class: "topic-count" }, group, String(ids2.length));
            }
            group.onclick = () => {
              selected2 = index;
              sourceLimit = 50;
              render();
            };
            group.onkeydown = (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                selected2 = index;
                sourceLimit = 50;
                render();
                groupsRoot.querySelector("[aria-pressed=true]")?.focus();
              }
            };
          }
          const b2 = document.createElement("button");
          b2.type = "button";
          b2.disabled = !on;
          b2.textContent = (dense ? index + 1 + ". " : "") + g.label + " \xB7 " + ids2.length;
          b2.setAttribute("aria-pressed", String(selected2 === index));
          b2.onclick = () => {
            selected2 = index;
            sourceLimit = 50;
            render();
            groupsRoot.querySelector("[aria-pressed=true]")?.focus();
          };
          groupsRoot.append(b2);
        }
        const others = active(model.ungrouped), b = document.createElement("button");
        b.type = "button";
        b.textContent = "\u5176\u4ED6\u8BB0\u5F55 \xB7 " + others.length;
        b.disabled = !others.length;
        b.setAttribute("aria-pressed", String(selected2 === "other"));
        b.onclick = () => {
          selected2 = "other";
          sourceLimit = 50;
          render();
          groupsRoot.querySelector("[aria-pressed=true]")?.focus();
        };
        if (others.length || selected2 === "other" && model.ungrouped.length) groupsRoot.append(b);
        if (!model.groups.length) add("text", { x: 400, y: 220, "text-anchor": "middle", class: "topic-label" }, svg, model.total ? "\u5C1A\u672A\u5F62\u6210\u91CD\u590D\u4E3B\u9898\uFF0C\u7EE7\u7EED\u79EF\u7D2F\u8BB0\u5F55" : "\u5C1A\u65E0\u53EF\u5206\u6790\u7684\u6587\u5B57\u7B14\u8BB0");
        const ids = selected2 === "other" ? others : activeGroups[selected2] || [];
        heading.textContent = model.total ? (selected2 === "other" ? "\u5176\u4ED6\u8BB0\u5F55" : model.groups[selected2]?.label || "\u4E3B\u9898") + " \xB7 " + ids.length + " \u6761" : "\u6682\u65E0\u8BB0\u5F55";
        if (!ids.length) {
          const empty2 = document.createElement("p");
          empty2.className = "topic-source-empty";
          empty2.textContent = model.total ? "\u8FD9\u4E2A\u6708\u4EFD\u6682\u65E0\u8BE5\u4E3B\u9898\u7684\u8BB0\u5F55\u3002" : "\u7EE7\u7EED\u8BB0\u5F55\u540E\u5373\u53EF\u63A2\u7D22\u4E3B\u9898\u3002";
          sourcesRoot.append(empty2);
        }
        for (const id of ids.slice(0, sourceLimit)) {
          const m = notes.get(id), b2 = document.createElement("button"), small = document.createElement("small"), body = document.createElement("span");
          b2.type = "button";
          b2.className = "topic-source";
          b2.dataset.topicId = id;
          small.textContent = shortDate(m.created);
          body.textContent = m.content;
          b2.append(small, body);
          b2.onclick = () => {
            if (!note(id) || note(id).deleted) {
              api.toast("\u8BE5\u7B14\u8BB0\u5DF2\u4E0D\u5728\u5F53\u524D\u5E93");
              return;
            }
            const saved = { model, selected: selected2, month, months: [...months], notes: new Map(notes), sourceLimit, bodyScroll: $2("#dialogBody").scrollTop, sourceScroll: sourcesRoot.scrollTop, focus: id };
            stop();
            openDetail(id, "auto", false, null, () => openTopicMap(saved));
          };
          sourcesRoot.append(b2);
        }
        if (ids.length > sourceLimit) {
          const more = document.createElement("button");
          more.className = "topic-source-more";
          more.textContent = "\u663E\u793A\u66F4\u591A\uFF08" + sourceLimit + " / " + ids.length + "\uFF09";
          more.onclick = () => {
            const previous = sourceLimit;
            sourceLimit += 50;
            render();
            sourcesRoot.querySelectorAll(".topic-source")[previous]?.focus({ preventScroll: true });
          };
          sourcesRoot.append(more);
        }
      }
      time.oninput = () => {
        month = months[Number(time.value)] || "";
        sourceLimit = 50;
        render();
      };
      $2("#topicMapRebuild").onclick = () => {
        if (busy) stop();
        calculate("text");
      };
      $2("#topicMapVector").onclick = () => {
        if (busy) {
          stop();
          $2("#topicMapVector").textContent = "\u672C\u673A\u8BED\u4E49\u805A\u7C7B";
          tell(model ? "\u672C\u673A\u8BA1\u7B97\u5DF2\u505C\u6B62\uFF0C\u4FDD\u7559\u73B0\u6709\u5730\u56FE\u3002" : "\u672C\u673A\u8BA1\u7B97\u5DF2\u505C\u6B62\u3002");
          return;
        }
        calculate("vector");
      };
      if (!bridge?.topicMap) $2("#topicMapVector").hidden = true;
      const finish = () => {
        stop();
        compactMap.removeEventListener("change", resizeMap);
        observer.disconnect();
        dialog.removeEventListener("close", onClose);
      }, onClose = () => {
        if (dialog.open && panel.isConnected) return;
        finish();
      }, observer = new MutationObserver(() => {
        if (!panel.isConnected) finish();
      });
      observer.observe(dialog, { childList: true, subtree: true });
      dialog.addEventListener("close", onClose);
      const current = eligible();
      if (restored && current.length === restored.notes.size && current.every((m) => {
        const old = restored.notes.get(m.id);
        return old && old.updated === m.updated && old.created === m.created && old.content === m.content;
      })) {
        model = restored.model;
        selected2 = restored.selected;
        month = restored.month;
        months = restored.months;
        notes = restored.notes;
        sourceLimit = restored.sourceLimit;
        time.max = String(Math.max(0, months.length - 1));
        time.value = String(Math.max(0, months.indexOf(month)));
        render();
        $2("#dialogBody").scrollTop = restored.bodyScroll;
        sourcesRoot.scrollTop = restored.sourceScroll;
        [...sourcesRoot.querySelectorAll(".topic-source")].find((b) => b.dataset.topicId === restored.focus)?.focus({ preventScroll: true });
      } else calculate();
    }
    function openWalk(startId = "", restored = null) {
      if (api.editingId()) {
        api.toast("\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u5F53\u524D\u7F16\u8F91");
        return;
      }
      const eligible = () => api.state().memos.filter((m) => !m.deleted && !MemoCore.isDocument(m) && String(m.content || "").trim() && Number.isFinite(Date.parse(m.created)));
      const seen = new Set(restored?.seen || []), trail = [];
      let vectors = null, request = null, epoch = 0, current = null, hideSame = !!restored?.hideSame, busy = false, draining = Promise.resolve();
      api.closeMenu();
      api.modal("\u968F\u673A\u6F2B\u6B65", '<section id="walkPanel" class="walk-panel"><header class="walk-top"><div><strong>\u6CBF\u7740\u65E7\u60F3\u6CD5\uFF0C\u53D1\u73B0\u65B0\u7684\u8054\u7CFB</strong><p>\u53EA\u5C55\u793A\u771F\u5B9E\u5B58\u5728\u7684\u8BB0\u5F55\u548C\u68C0\u7D22\u7EBF\u7D22\uFF1B\u4E0D\u81EA\u52A8\u8C03\u7528 AI\u3002</p></div><button id="walkRestart" type="button">\u6362\u4E00\u4E2A\u8D77\u70B9</button></header><nav id="walkTrail" class="walk-trail" aria-label="\u63A2\u7D22\u8DB3\u8FF9"></nav><div class="walk-board"><article class="walk-anchor" id="walkAnchor" tabindex="-1" aria-label="\u5F53\u524D\u7126\u70B9\u7B14\u8BB0"></article><section class="walk-neighbors"><div class="walk-neighbor-head"><strong>\u76F8\u5173\u7B14\u8BB0</strong><label><input type="checkbox" id="walkHideTags"> \u9690\u85CF\u540C\u6807\u7B7E</label><button id="walkVector" type="button">\u672C\u673A\u8BED\u4E49\u68C0\u7D22</button></div><div class="walk-scope"><p id="walkStatus" role="status"></p><details id="walkMethodDetails" class="local-ai-meta-details" hidden><summary>\u5339\u914D\u8BE6\u60C5</summary><p id="walkMethod"></p></details></div><div id="walkFeedback" class="local-ai-feedback" role="status" hidden></div><div id="walkCandidates" class="walk-candidates"></div></section></div><footer class="walk-foot"><button id="walkBack" type="button">\u8FD4\u56DE\u4E0A\u4E00\u6B65</button><button id="walkInsight" type="button">\u6D1E\u5BDF\u8FD9\u6761\u8DB3\u8FF9</button><button id="walkSource" type="button">\u67E5\u770B\u539F\u7B14\u8BB0</button></footer></section>');
      const panel = $2("#walkPanel"), dialog = $2("#dialog"), status = $2("#walkStatus"), candidateRoot = $2("#walkCandidates"), bridge = window.memoDesktop, feedback = $2("#walkFeedback"), tell = (text, detail) => localFeedback(feedback, text, detail);
      const stop = () => {
        ++epoch;
        busy = false;
        if (request) {
          const old = request;
          request = null;
          draining = Promise.allSettled([old.result, bridge?.aiSemanticCancel?.(old.requestId)]);
        }
      };
      const safeNote = (id) => eligible().find((m) => m.id === id);
      const label = (m) => title(m).slice(0, 52);
      const focusWalkAnchor = () => {
        const target = $2("#walkAnchor");
        if (!target || !panel.isConnected) return;
        $2("#dialogBody").scrollTop = 0;
        candidateRoot.scrollTop = 0;
        target.focus({ preventScroll: true });
      };
      const restart = (user = false) => {
        stop();
        tell("");
        vectors = null;
        const notes = eligible(), pool = notes.filter((m) => !seen.has(m.id) && m.id !== current);
        const take = pool.length ? pool : notes.filter((m) => m.id !== current);
        trail.length = 0;
        current = (take[Math.floor(Math.random() * take.length)] || notes[0])?.id || null;
        if (current) {
          seen.add(current);
          trail.push(current);
        }
        render();
        if (user) focusWalkAnchor();
      };
      const step = (id) => {
        if (!safeNote(id)) return;
        stop();
        tell("");
        vectors = null;
        current = id;
        seen.add(id);
        trail.push(id);
        render();
        focusWalkAnchor();
      };
      const go = (index) => {
        if (index < 0 || index >= trail.length) return;
        stop();
        tell("");
        vectors = null;
        trail.splice(index + 1);
        current = trail.at(-1);
        render();
        focusWalkAnchor();
      };
      let renderGeneration = 0;
      function render() {
        const renderToken = ++renderGeneration;
        if (!panel.isConnected) return;
        const notes = eligible(), anchor = safeNote(current), trailRoot = $2("#walkTrail"), anchorRoot = $2("#walkAnchor");
        trailRoot.replaceChildren();
        anchorRoot.replaceChildren();
        candidateRoot.replaceChildren();
        const validTrail = trail.filter((id) => safeNote(id)).length;
        $2("#walkBack").hidden = $2("#walkBack").disabled = validTrail < 2;
        $2("#walkInsight").hidden = $2("#walkInsight").disabled = !anchor || validTrail < 2;
        $2("#walkSource").hidden = $2("#walkSource").disabled = !anchor;
        $2("#walkVector").hidden = $2("#walkVector").disabled = !anchor || notes.length < 2 || !bridge?.aiRelatedSemantic;
        $2("#walkRestart").hidden = $2("#walkRestart").disabled = notes.length < 2;
        $2("#walkHideTags").closest("label").hidden = !anchor || notes.length < 2;
        trailRoot.hidden = validTrail < 2;
        $2("#walkPanel .walk-foot").hidden = !anchor;
        $2("#walkVector").textContent = busy ? "\u505C\u6B62\u68C0\u7D22" : "\u672C\u673A\u8BED\u4E49\u68C0\u7D22";
        for (const [index, id] of trail.entries()) {
          const m = safeNote(id);
          if (!m) continue;
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = index + 1 + ". " + label(m);
          b.title = label(m);
          b.setAttribute("aria-current", String(index === trail.length - 1));
          b.onclick = () => go(index);
          trailRoot.append(b);
        }
        $2("#walkMethodDetails").hidden = true;
        $2("#walkMethodDetails").open = false;
        if (!anchor) {
          anchorRoot.textContent = "\u6682\u65F6\u6CA1\u6709\u53EF\u63A2\u7D22\u7684\u6587\u5B57\u7B14\u8BB0\u3002";
          status.textContent = "\u5199\u4E0B\u4E00\u6761\u60F3\u6CD5\u518D\u56DE\u6765\u3002";
          return;
        }
        const meta = document.createElement("small");
        meta.textContent = "\u5F53\u524D\u7126\u70B9 \xB7 " + shortDate(anchor.created);
        const body = document.createElement("div");
        body.className = "memo-content walk-body";
        body.textContent = anchor.content;
        anchorRoot.append(meta, body);
        const finishRows = (candidates, mode) => {
          if (renderToken !== renderGeneration || !panel.isConnected || !dialog.open) return;
          const tags = MemoCore.tagsOf(anchor.content), exclude = new Set(trail), feedbackRows = relatedFeedback(), rows = candidates.filter((r) => r.memo && !exclude.has(r.memo.id) && !isDismissed(anchor, r.memo, feedbackRows) && (!hideSame || !MemoCore.tagsOf(r.memo.content).some((t) => tags.includes(t)))).slice(0, 8);
          candidateRoot.replaceChildren();
          status.textContent = (mode.startsWith("\u5185\u5BB9\u8BA1\u7B97\u672A\u5B8C\u6210") ? mode + " \xB7 " : "") + rows.length + " \u6761\u65B0\u7EBF\u7D22";
          $2("#walkMethodDetails").hidden = false;
          $2("#walkMethod").textContent = mode;
          if (!rows.length) status.textContent += notes.length < 2 ? "\u3002\u7EE7\u7EED\u8BB0\u5F55\u540E\u518D\u63A2\u7D22\u3002" : validTrail > 1 ? "\u3002\u53EF\u4EE5\u56DE\u9000\u6216\u66F4\u6362\u8D77\u70B9\u3002" : "\u3002\u53EF\u4EE5\u66F4\u6362\u8D77\u70B9\u3002";
          for (const r of rows) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "walk-card";
            b.dataset.walkId = r.memo.id;
            const date2 = document.createElement("small");
            date2.textContent = shortDate(r.memo.created);
            const text = document.createElement("span");
            text.className = "walk-excerpt";
            text.textContent = r.memo.content;
            const why = document.createElement("small");
            why.textContent = r.reasons?.join(" \xB7 ") || "\u672C\u673A\u5185\u5BB9\u5339\u914D";
            why.className = "walk-reason";
            b.append(date2, text);
            if (!vectors && r.reasons?.length) b.append(why);
            if (vectors) b.setAttribute("aria-description", "\u672C\u673A\u8BED\u4E49\u5339\u914D");
            b.onclick = () => step(r.memo.id);
            candidateRoot.append(b);
          }
        };
        if (vectors) {
          finishRows(vectors.ids.map((id) => ({ memo: safeNote(id), reasons: ["\u672C\u673A\u5411\u91CF\u5339\u914D"] })), "\u672C\u673A\u5411\u91CF \xB7 \u5DF2\u7D22\u5F15 " + vectors.indexed + " \u6761");
          return;
        }
        const large = largeLocalRelations(current);
        if (large) {
          status.textContent = "\u6B63\u5728\u672C\u673A\u8BA1\u7B97\u5185\u5BB9\u5173\u7CFB\u2026";
          large.then((r) => {
            if (!busy) finishRows(r.normal.slice(0, 40), "\u672C\u673A\u5185\u5BB9\u548C\u6807\u7B7E\u5339\u914D");
          }).catch(() => {
            if (!busy) finishRows(MemoCore.related(notes, current).map((r) => ({ ...r, reasons: [...r.direct ? ["\u663E\u5F0F\u5F15\u7528"] : [], ...r.shared.length ? ["\u76F8\u540C\u6807\u7B7E"] : []] })), "\u5185\u5BB9\u8BA1\u7B97\u672A\u5B8C\u6210 \xB7 \u4EC5\u6807\u7B7E\u4E0E\u5F15\u7528");
          });
        } else finishRows(MemoCore.recommendMemos(notes, current, { limit: 40, minimum: 0.12 }), "\u672C\u673A\u5185\u5BB9\u548C\u6807\u7B7E\u5339\u914D");
      }
      $2("#walkRestart").onclick = () => restart(true);
      $2("#walkBack").onclick = () => go(trail.length - 2);
      $2("#walkHideTags").onchange = (e) => {
        hideSame = e.target.checked;
        render();
      };
      const captureWalk = (focus) => ({ seen: [...seen], trail: [...trail], current, hideSame, vectors, version: relatedVersion(api.state().memos), scroll: $2("#dialogBody").scrollTop, candidateScroll: candidateRoot.scrollTop, trailScroll: $2("#walkTrail").scrollLeft, focus });
      $2("#walkSource").onclick = () => {
        const m = safeNote(current);
        if (m) {
          const saved = captureWalk("walkSource");
          stop();
          openDetail(m.id, "auto", false, null, () => openWalk(m.id, saved));
        }
      };
      $2("#walkInsight").onclick = () => {
        const ids = trail.filter((id) => safeNote(id));
        if (ids.length < 2) return;
        const saved = captureWalk("walkInsight");
        stop();
        window.MemoShell?.insightSelection(ids.slice(-200));
        if (!$2("#dialogBody .agent-insight-catalog")) return;
        const body = $2("#dialogBody");
        let finished = false;
        const cleanup = () => {
          if (finished) return;
          finished = true;
          watch.disconnect();
          dialog.removeEventListener("close", onInsightClose);
        };
        const resume = () => {
          cleanup();
          openWalk(saved.current, saved);
        };
        const onInsightClose = () => {
          if (dialog.open) return;
          const back = !!body.querySelector(".agent-insight-catalog,.agent-insight-config");
          cleanup();
          if (back) resume();
        };
        const connect = () => {
          if (finished) return;
          const catalog = body.querySelector(".agent-insight-catalog");
          if (catalog && !catalog.querySelector("#walkInsightReturn")) {
            const back = document.createElement("button");
            back.type = "button";
            back.id = "walkInsightReturn";
            back.className = "agent-insight-back";
            back.textContent = "\u2039 \u8FD4\u56DE\u6F2B\u6B65\u8DB3\u8FF9";
            back.onclick = resume;
            catalog.prepend(back);
          }
          if (!body.querySelector(".agent-insight-workspace")) cleanup();
        };
        const watch = new MutationObserver(connect);
        watch.observe(body, { childList: true, subtree: true });
        dialog.addEventListener("close", onInsightClose);
        connect();
      };
      $2("#walkVector").onclick = async () => {
        if (busy) {
          stop();
          render();
          tell("\u672C\u673A\u68C0\u7D22\u5DF2\u505C\u6B62\uFF0C\u4FDD\u7559\u73B0\u6709\u7EBF\u7D22\u3002");
          return;
        }
        const m = safeNote(current);
        if (!m || !bridge?.aiRelatedSemantic) return;
        const run = ++epoch;
        busy = true;
        $2("#walkVector").textContent = "\u505C\u6B62\u68C0\u7D22";
        tell("\u6B63\u5728\u68C0\u67E5\u672C\u673A Ollama \u6A21\u578B\u2026");
        try {
          await draining;
          if (run !== epoch || !panel.isConnected) return;
          request = bridge.aiRelatedSemantic(m.id, (p) => {
            if (run === epoch && panel.isConnected) tell(p.stage === "index" ? "\u6B63\u5728\u7D22\u5F15 " + p.indexed + "/" + p.total + " \u6761" : "\u6B63\u5728\u68C0\u67E5\u672C\u673A\u6A21\u578B");
          });
          const result = await request.result;
          if (run !== epoch || !panel.isConnected) return;
          if (safeNote(m.id)?.updated !== m.updated) {
            vectors = null;
            request = null;
            busy = false;
            render();
            tell("\u5F53\u524D\u7B14\u8BB0\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u68C0\u7D22\u3002");
            return;
          }
          vectors = result;
          request = null;
          busy = false;
          tell("");
          render();
        } catch (e) {
          if (run === epoch && panel.isConnected) {
            request = null;
            busy = false;
            render();
            tell("\u672C\u673A\u6A21\u578B\u672A\u80FD\u5B8C\u6210\uFF0C\u4FDD\u7559\u73B0\u6709\u7EBF\u7D22\u3002", e.message || e);
          }
        } finally {
          if (run === epoch) {
            request = null;
            busy = false;
            $2("#walkVector") && ($2("#walkVector").textContent = "\u672C\u673A\u8BED\u4E49\u68C0\u7D22");
          }
        }
      };
      const finish = () => {
        stop();
        observer.disconnect();
        dialog.removeEventListener("close", onClose);
      }, onClose = () => {
        if (dialog.open && panel.isConnected) return;
        finish();
      }, observer = new MutationObserver(() => {
        if (!panel.isConnected) finish();
      });
      observer.observe(dialog, { childList: true, subtree: true });
      dialog.addEventListener("close", onClose);
      $2("#walkHideTags").checked = hideSame;
      if (restored && restored.trail.some((id) => safeNote(id))) {
        trail.push(...restored.trail.filter((id) => safeNote(id)));
        current = trail.at(-1);
        vectors = restored.current === current && restored.version === relatedVersion(api.state().memos) ? restored.vectors : null;
        render();
        $2("#dialogBody").scrollTop = restored.scroll;
        candidateRoot.scrollTop = restored.candidateScroll;
        $2("#walkTrail").scrollLeft = restored.trailScroll;
        $2("#" + (restored.focus || "walkSource"))?.focus({ preventScroll: true });
      } else if (safeNote(startId)) {
        current = startId;
        seen.add(startId);
        trail.push(startId);
        render();
      } else restart();
    }
    function discoveryHint(button, id, label) {
      if (!button || button.dataset.discoveryChecked) return;
      button.dataset.discoveryChecked = "true";
      const run = async () => {
        if (!button.isConnected) return;
        try {
          const rows = await discoveryCandidatesAsync(id);
          if (!button.isConnected) return;
          if (rows.length) {
            button.textContent = label + " \xB7 " + rows.length;
            button.title = "\u6709 " + rows.length + " \u6761\u53EF\u4F9B\u53C2\u8003\u7684\u65E7\u8BB0\u5F55";
          }
        } catch {
        }
      };
      if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 450 });
      else setTimeout(run, 35);
    }
    function installDiscoveryAI(panel, rows, chosen, update) {
      const bridge = window.memoDesktop, dialog = $2("#dialog"), pane = panel.querySelector("#discoveryAiPane"), toggle = panel.querySelector("#discoveryAiToggle"), generate = pane.querySelector("#discoveryAiGenerate"), stop = pane.querySelector("#discoveryAiStop"), focus = pane.querySelector("#discoveryAiFocus"), message = pane.querySelector("#discoveryAiStatus"), result = pane.querySelector("#discoveryAiResult"), content = pane.querySelector("#discoveryAiContent"), scope = pane.querySelector("#discoveryAiScope");
      let ready = false, connection = null, opened = false, busy = false, disposed = false, epoch = 0, openSeq = 0, last = null, activeId = null, sourceFocus = null;
      const back = pane.querySelector("#discoveryAiBack"), sourceBack = panel.querySelector("#discoverySourceBack"), dialogTitle = $2("#dialogTitle"), selectionTitle = dialogTitle.textContent;
      const snapshots = () => [...rows.values()].filter((m) => chosen.has(m.id)).map((m) => ({ id: m.id, updated: m.updated, content: m.content }));
      function valid(values) {
        return values.length >= 2 && values.length <= 6 && values.every((m) => m.content?.trim() && !MemoCore.isDocument(rows.get(m.id))) && values.reduce((sum, m) => sum + m.content.length, 0) <= 12e3;
      }
      function status(value) {
        message.textContent = value;
      }
      function render() {
        const values = snapshots(), count = values.length, chars = values.reduce((sum, m) => sum + (m.content?.length || 0), 0);
        toggle.disabled = busy || !valid(values) || !bridge?.discoveryAIPreview;
        scope.hidden = !!last;
        pane.querySelector("#discoveryAiScopeSummary").textContent = "\u5DF2\u9009 " + count + " \u6761\u7B14\u8BB0";
        pane.querySelector("#discoveryAiScopeDetails").textContent = chars + " \u5B57 \xB7 \u4EC5\u6587\u5B57" + (connection?.model ? " \xB7 " + (connection.name ? connection.name + " \xB7 " : "") + connection.model : "");
        pane.querySelector("#discoveryAiConsent").textContent = "\u70B9\u51FB\u300C\u5F00\u59CB\u68B3\u7406\u300D\u540E\uFF0C\u4EC5\u53D1\u9001\u6240\u9009\u7B14\u8BB0\u6587\u5B57\u81F3" + (ready && connection?.name ? connection.name : "\u914D\u7F6E\u7684 AI \u670D\u52A1") + "\uFF0C\u4E0D\u53D1\u9001\u56FE\u7247\u6216\u5176\u4ED6\u7B14\u8BB0\u3002";
        generate.disabled = busy || !ready || !valid(values);
        stop.hidden = !busy || !activeId;
        focus.disabled = busy;
        back.disabled = busy;
        panel.querySelectorAll("#discoveryRows input").forEach((b) => b.disabled = busy || panel.classList.contains("discovery-show-sources"));
        if (last && JSON.stringify(last.sources) !== JSON.stringify(values)) {
          last = null;
          result.hidden = true;
          content.textContent = "";
          status("\u9009\u6750\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u68B3\u7406\u3002");
          if (opened) {
            opened = false;
            openSeq++;
            pane.hidden = true;
            toggle.setAttribute("aria-expanded", "false");
            api.toast("\u9009\u6750\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u68B3\u7406\u3002");
          }
        }
        panel.classList.toggle("discovery-show-result", opened && !!last);
        panel.classList.toggle("discovery-ai-open", opened);
        if (!last || !opened) panel.classList.remove("discovery-show-sources");
        const sourceButton = pane.querySelector("#discoveryAiSources");
        sourceButton.hidden = !last;
        sourceButton.textContent = panel.classList.contains("discovery-show-sources") ? "\u6536\u8D77\u6765\u6E90" : last ? "\u67E5\u770B " + last.sources.length + " \u6761\u6765\u6E90" : "\u67E5\u770B\u6765\u6E90";
        if (panel.isConnected) dialogTitle.textContent = opened ? panel.classList.contains("discovery-show-sources") ? "\u5B9E\u9645\u53D1\u9001\u7684 " + count + " \u6761\u7B14\u8BB0" : "AI \u68B3\u7406" : selectionTitle;
        if (opened && !valid(values) && !busy) status("\u8BF7\u9009\u62E9 2\u20136 \u6761\u6587\u5B57\u7B14\u8BB0\uFF0C\u603B\u8BA1\u4E0D\u8D85\u8FC7 12000 \u5B57\u3002");
      }
      function renderAnswer() {
        content.classList.add("ai-find-answer");
        content.innerHTML = window.MemoMarkdown?.renderAI ? MemoMarkdown.renderAI(last.text) : MemoMarkup.plainHTML(last.text);
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT), nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        for (const node of nodes) {
          if (node.parentElement.closest("a,pre,code,button")) continue;
          const text = node.nodeValue, re = /\[(\d{1,2})\]/g, fragment = document.createDocumentFragment();
          let m, start = 0, found = false;
          while (m = re.exec(text)) {
            const source = last.sources[Number(m[1]) - 1];
            if (!source) continue;
            found = true;
            fragment.append(document.createTextNode(text.slice(start, m.index)));
            const button = document.createElement("button");
            button.type = "button";
            button.className = "agent-inline-citation";
            button.textContent = m[0];
            button.setAttribute("aria-label", "\u67E5\u770B\u6765\u6E90 " + m[1]);
            button.onclick = () => {
              const card = panel.querySelector('[data-discovery-id="' + CSS.escape(source.id) + '"]');
              if (!card) return;
              sourceFocus = button;
              panel.classList.add("discovery-show-sources");
              pane.querySelector("#discoveryAiSources").textContent = "\u6536\u8D77\u6765\u6E90";
              card.querySelector(".discovery-text")?.classList.remove("is-collapsed");
              const expand = card.querySelector(".discovery-expand");
              if (expand) expand.textContent = "\u6536\u8D77";
              render();
              const sourceText = card.querySelector(".discovery-text");
              if (sourceText) {
                sourceText.tabIndex = 0;
                sourceText.focus({ preventScroll: true });
              }
              card.scrollIntoView({ block: "center", behavior: "instant" });
            };
            fragment.append(button);
            start = re.lastIndex;
          }
          if (found) {
            fragment.append(document.createTextNode(text.slice(start)));
            node.replaceWith(fragment);
          }
        }
      }
      async function verifyResult(accepted) {
        const state = await bridge.readState(), notes = accepted.sources.map((s) => state.memos.find((m) => m.id === s.id));
        if (notes.some((m, i) => !m || m.deleted || MemoCore.isDocument(m) || m.updated !== accepted.sources[i].updated || m.content !== accepted.sources[i].content)) throw Error("\u539F\u7B14\u8BB0\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u5E76\u786E\u8BA4\u9009\u6750");
        return notes;
      }
      async function open() {
        const token = ++openSeq;
        opened = true;
        pane.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        status("\u6B63\u5728\u68C0\u67E5 AI \u8BBE\u7F6E\u2026");
        render();
        back.focus({ preventScroll: true });
        try {
          const info = await bridge.aiSettings();
          if (disposed || !opened || token !== openSeq) return;
          ready = info.enabled === true && (info.ready ?? info.keyUsable) === true;
          connection = info;
          status(last || ready ? "" : "AI \u5C1A\u672A\u542F\u7528\u6216\u8FDE\u63A5\u672A\u914D\u7F6E\uFF0C\u8BF7\u5148\u5728\u8BBE\u7F6E\u4E2D\u5B8C\u6210\u914D\u7F6E\u3002");
        } catch {
          if (!disposed && opened && token === openSeq) status("\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6 AI \u8BBE\u7F6E\u3002");
        }
        if (disposed || !opened || token !== openSeq) return;
        render();
        pane.scrollIntoView({ block: "nearest" });
      }
      toggle.onclick = open;
      back.onclick = () => {
        if (busy) return;
        openSeq++;
        opened = false;
        pane.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        render();
        toggle.focus({ preventScroll: true });
        panel.closest("#dialogBody").scrollTop = 0;
      };
      generate.onclick = async () => {
        const sources = snapshots();
        if (disposed || busy || !ready || !valid(sources)) return;
        const token = ++epoch, requestId = "discovery-" + crypto.randomUUID();
        activeId = requestId;
        busy = true;
        last = null;
        result.hidden = true;
        content.textContent = "";
        status("\u6B63\u5728\u68B3\u7406\u9009\u4E2D\u7684\u8BB0\u5F55\u2026");
        render();
        update();
        try {
          const response = await bridge.discoveryAIPreview({ requestId, sources, focus: focus.value, expectedProvider: connection?.provider, expectedBaseUrl: connection?.baseUrl, expectedModel: connection?.model, expectedAccountId: connection?.accountId });
          if (disposed || token !== epoch) return;
          if (!response?.content) throw Error("AI \u6CA1\u6709\u8FD4\u56DE\u5185\u5BB9");
          last = { sources, text: response.content };
          renderAnswer();
          result.hidden = false;
          status("");
          panel.classList.remove("discovery-show-sources");
          requestAnimationFrame(() => {
            if (!disposed && !result.hidden) {
              dialog.scrollTop = 0;
              panel.closest("#dialogBody").scrollTop = 0;
            }
          });
        } catch (error) {
          if (!disposed && token === epoch) status(String(error.message || "\u68B3\u7406\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002").replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ""));
        } finally {
          if (!disposed && token === epoch) {
            activeId = null;
            busy = false;
            render();
            update();
          }
        }
      };
      stop.onclick = async () => {
        if (!busy || !activeId) return;
        const requestId = activeId;
        activeId = null;
        ++epoch;
        busy = false;
        try {
          await bridge.discoveryAICancel(requestId);
        } catch {
        }
        if (!disposed) {
          status("\u5DF2\u505C\u6B62\u68B3\u7406\uFF0C\u539F\u7B14\u8BB0\u6CA1\u6709\u53D8\u5316\u3002");
          render();
          update();
        }
      };
      const sourceToggle = pane.querySelector("#discoveryAiSources");
      function closeSources() {
        panel.classList.remove("discovery-show-sources");
        sourceToggle.textContent = "\u67E5\u770B\u6765\u6E90";
        render();
        const target = sourceFocus?.isConnected ? sourceFocus : sourceToggle;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
      sourceToggle.onclick = () => {
        if (panel.classList.contains("discovery-show-sources")) {
          closeSources();
          return;
        }
        sourceFocus = sourceToggle;
        panel.classList.add("discovery-show-sources");
        sourceToggle.textContent = "\u6536\u8D77\u6765\u6E90";
        render();
        sourceBack.focus({ preventScroll: true });
        sourceBack.scrollIntoView({ block: "start", behavior: "instant" });
      };
      sourceBack.onclick = closeSources;
      pane.querySelector("#discoveryAiAgain").onclick = () => {
        if (busy) return;
        last = null;
        result.hidden = true;
        content.textContent = "";
        status("\u53EF\u8FD4\u56DE\u9009\u6750\u6216\u8C03\u6574\u601D\u8003\u65B9\u5411\uFF0C\u518D\u70B9\u51FB\u5F00\u59CB\u68B3\u7406\u3002");
        render();
        update();
      };
      pane.querySelector("#discoveryAiCopy").onclick = async (event) => {
        if (!last || busy) return;
        const copy = event.currentTarget, accepted = last;
        try {
          await verifyResult(accepted);
          if (disposed || last !== accepted) return;
          await navigator.clipboard.writeText(accepted.text + "\n\n\u6765\u6E90\uFF1A\n" + accepted.sources.map((m, i) => "[" + (i + 1) + "] fomo://note/" + m.id).join("\n"));
          window.FomoChatShell?.copied(copy);
        } catch (e) {
          if (!disposed) status(String(e.message || e).includes("\u539F\u7B14\u8BB0\u5DF2\u53D8\u5316") ? e.message : "\u65E0\u6CD5\u81EA\u52A8\u590D\u5236\uFF0C\u8BF7\u9009\u62E9\u7ED3\u679C\u6587\u5B57\u540E\u590D\u5236\u3002");
        }
      };
      async function accept(startLong) {
        if (!last || busy || disposed) return;
        const accepted = last;
        busy = true;
        render();
        update();
        try {
          const notes = await verifyResult(accepted);
          const ids = notes.map((m) => m.id), sourceText = notes.map((m, i) => "[" + (i + 1) + "] fomo://note/" + m.id).join("\n");
          const draft = accepted.text + "\n\n\u6765\u6E90\uFF1A\n" + sourceText;
          const html = MemoMarkup.clean(window.MemoMarkdown?.renderAI ? MemoMarkdown.renderAI(accepted.text) : MemoMarkup.plainHTML(accepted.text), { tables: startLong }) + "<p>\u6765\u6E90\uFF1A</p>" + notes.map((m, i) => "<p>[" + (i + 1) + '] <a data-memo-id="' + esc(m.id) + '" href="fomo://note/' + esc(m.id) + '">\u2197 ' + esc(MemoEditor.referenceLabel(m)) + "</a></p>").join("");
          if (!await bridge.newDocument({ startLong, content: draft, html, references: ids, ...startLong ? { materialIds: ids } : {} })) throw Error("\u6682\u65F6\u65E0\u6CD5\u6253\u5F00\u65B0\u7A97\u53E3");
          if (!disposed && panel.isConnected) dialog.close();
        } catch (error) {
          if (!disposed) status(error.message);
        } finally {
          if (!disposed) {
            busy = false;
            render();
            update();
          }
        }
      }
      pane.querySelector("#discoveryAiNote").onclick = () => accept(false);
      pane.querySelector("#discoveryAiWrite").onclick = () => accept(true);
      function dispose() {
        if (disposed) return;
        disposed = true;
        ++epoch;
        if (activeId) {
          bridge?.discoveryAICancel?.(activeId).catch(() => {
          });
          activeId = null;
        }
        observer.disconnect();
        dialog.removeEventListener("close", onClose);
      }
      const onClose = () => {
        if (dialog.open && panel.isConnected) return;
        dispose();
      }, observer = new MutationObserver(() => {
        if (!panel.isConnected) dispose();
      });
      observer.observe(dialog, { childList: true, subtree: true });
      dialog.addEventListener("close", onClose);
      return { render, isBusy: () => busy, number: (id) => snapshots().findIndex((s) => s.id === id) + 1 };
    }
    function showDiscovery(id, explicitIds = null) {
      const source = note(id);
      if (!source || source.deleted) return;
      const explicit = Array.isArray(explicitIds), explicitRows = explicit ? explicitIds.map(note) : [];
      if (explicit && explicitRows.some((m) => !m || m.deleted || MemoCore.isDocument(m) || !m.content?.trim())) {
        api.toast("\u90E8\u5206\u9009\u4E2D\u7684\u7B14\u8BB0\u5DF2\u4E0D\u53EF\u7528");
        return;
      }
      api.closeMenu();
      api.modal(explicit ? "\u68B3\u7406\u6240\u9009\u8BB0\u5F55" : "\u53D1\u73B0\u76F8\u5173\u8BB0\u5F55", '<div id="discoveryPanel" class="discovery-panel"><p class="discovery-intro">' + (explicit ? "\u628A\u4F60\u4E3B\u52A8\u9009\u62E9\u7684\u8BB0\u5F55\u653E\u5728\u4E00\u8D77\uFF0C\u5BFB\u627E\u65B0\u7684\u601D\u8003\u7EBF\u7D22\u3002" : "\u4ECE\u8FD9\u6761\u8BB0\u5F55\u51FA\u53D1\uFF0C\u770B\u770B\u4EE5\u524D\u6709\u54EA\u4E9B\u76F8\u8FD1\u7684\u601D\u8003\u3002\u9009\u62E9\u503C\u5F97\u653E\u5728\u4E00\u8D77\u7684\u5185\u5BB9\uFF0C\u4E0D\u5FC5\u73B0\u5728\u51B3\u5B9A\u5199\u4EC0\u4E48\u3002") + '</p><button id="discoverySourceBack" type="button" class="discovery-source-back">\u2039 \u8FD4\u56DE\u68B3\u7406\u7ED3\u679C</button><div id="discoveryRows"></div><p id="discoveryStatus" role="status">\u6B63\u5728\u5BFB\u627E\u76F8\u5173\u8BB0\u5F55\u2026</p><div class="dialog-actions discovery-actions"><button id="discoveryAiToggle" type="button" aria-expanded="false">AI \u68B3\u7406</button><button id="discoveryInsight" type="button" title="\u6309\u6D1E\u5BDF\u89C6\u89D2\u5206\u6790\u5DF2\u52FE\u9009\u7684\u7B14\u8BB0">AI \u6D1E\u5BDF</button><button id="discoveryNote" type="button">\u8BB0\u5F55\u65B0\u60F3\u6CD5</button><button id="discoveryWrite" type="button" class="primary-button">\u5F00\u59CB\u5199\u4F5C</button></div><section id="discoveryAiPane" class="discovery-ai-pane" hidden><div class="discovery-ai-result-head discovery-ai-nav"><button id="discoveryAiBack" type="button" class="discovery-ai-back">\u2039 \u8FD4\u56DE\u9009\u6750</button><button id="discoveryAiSources" type="button" hidden>\u67E5\u770B\u6765\u6E90</button></div><details id="discoveryAiScope" class="discovery-ai-scope local-ai-meta-details"><summary id="discoveryAiScopeSummary"></summary><p id="discoveryAiScopeDetails"></p></details><div class="discovery-ai-input"><p id="discoveryAiConsent">\u70B9\u51FB\u300C\u5F00\u59CB\u68B3\u7406\u300D\u540E\uFF0C\u4EC5\u53D1\u9001\u6240\u9009\u7B14\u8BB0\u6587\u5B57\u81F3\u914D\u7F6E\u7684 AI \u670D\u52A1\uFF0C\u4E0D\u53D1\u9001\u56FE\u7247\u6216\u5176\u4ED6\u7B14\u8BB0\u3002</p><label for="discoveryAiFocus">\u60F3\u4ECE\u4EC0\u4E48\u89D2\u5EA6\u601D\u8003\uFF1F\uFF08\u9009\u586B\uFF09</label><textarea id="discoveryAiFocus" maxlength="500" rows="2" placeholder="\u4F8B\u5982\uFF1A\u8FD9\u4E9B\u60F3\u6CD5\u4E4B\u95F4\u6709\u4EC0\u4E48\u77DB\u76FE\uFF1F"></textarea><div class="discovery-ai-controls"><button id="discoveryAiGenerate" type="button" class="primary-button">\u5F00\u59CB\u68B3\u7406</button><button id="discoveryAiStop" type="button" hidden>\u505C\u6B62</button></div></div><p id="discoveryAiStatus" role="status"></p><div id="discoveryAiResult" hidden><div id="discoveryAiContent" class="discovery-ai-content" tabindex="0"></div><div class="discovery-ai-controls"><button id="discoveryAiAgain" type="button">\u91CD\u65B0\u68B3\u7406</button><button id="discoveryAiCopy" type="button">\u590D\u5236</button><button id="discoveryAiNote" type="button">\u5B58\u4E3A\u65B0\u7B14\u8BB0\u8349\u7A3F</button><button id="discoveryAiWrite" type="button" class="primary-button">\u4EE5\u6B64\u5F00\u59CB\u5199\u4F5C</button></div></div></section></div>');
      const panel = $2("#discoveryPanel"), root = $2("#discoveryRows"), status = $2("#discoveryStatus"), chosen = new Set(explicit ? explicitIds : [id]), rows = /* @__PURE__ */ new Map();
      let ai = null, loadingCandidates = !explicit;
      function card(m, label, checked = false) {
        rows.set(m.id, m);
        const item = document.createElement("article");
        item.className = "discovery-card";
        item.dataset.discoveryId = m.id;
        const line = document.createElement("label"), check = document.createElement("input");
        check.type = "checkbox";
        check.checked = checked;
        check.setAttribute("aria-label", "\u9009\u62E9\u7B14\u8BB0 " + title(m));
        check.onchange = () => {
          check.checked ? chosen.add(m.id) : chosen.delete(m.id);
          update();
        };
        const number = document.createElement("span");
        number.className = "discovery-source-number";
        number.hidden = true;
        const info = document.createElement("span");
        info.textContent = label + " \xB7 " + shortDate(m.created);
        line.append(check, number, info);
        const body = document.createElement("div");
        body.className = "memo-content discovery-text";
        body.textContent = tokenText(m.content || "\u56FE\u7247\u7B14\u8BB0");
        item.append(line, body);
        if (body.textContent.length > 220) {
          body.classList.add("is-collapsed");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "discovery-expand";
          button.textContent = "\u5C55\u5F00\u5168\u6587";
          button.onclick = () => {
            body.classList.toggle("is-collapsed");
            button.textContent = body.classList.contains("is-collapsed") ? "\u5C55\u5F00\u5168\u6587" : "\u6536\u8D77";
          };
          item.append(button);
        }
        root.append(item);
      }
      function update() {
        status.textContent = (chosen.size ? "\u5DF2\u9009 " + chosen.size + " \u6761\u8BB0\u5F55" : "\u672A\u9009\u62E9\u8BB0\u5F55") + (loadingCandidates ? " \xB7 \u6B63\u5728\u672C\u673A\u5BFB\u627E\u76F8\u5173\u8BB0\u5F55\u2026" : "");
        panel.querySelectorAll("#discoveryNote,#discoveryWrite,#discoveryInsight").forEach((b) => b.disabled = !chosen.size || ai?.isBusy());
        for (const item of root.querySelectorAll(".discovery-card")) {
          const number = item.querySelector(".discovery-source-number"), n = ai?.number(item.dataset.discoveryId) || 0;
          number.hidden = !n;
          number.textContent = n ? "[" + n + "]" : "";
        }
        ai?.render();
      }
      if (explicit) explicitRows.forEach((m) => card(m, "\u5DF2\u9009\u8BB0\u5F55", true));
      else card(source, "\u5F53\u524D\u8BB0\u5F55", true);
      panel.querySelector("#discoveryInsight").onclick = () => window.MemoShell?.insightSelection([...chosen]);
      ai = installDiscoveryAI(panel, rows, chosen, update);
      update();
      const run = async (long) => {
        panel.querySelectorAll("button").forEach((b) => b.disabled = true);
        const opened = await startMaterialWriting([...chosen], long);
        if (opened && $2("#discoveryPanel") === panel) $2("#dialog").close();
        else if ($2("#discoveryPanel") === panel) {
          panel.querySelectorAll("button").forEach((b) => b.disabled = false);
          update();
        }
      };
      $2("#discoveryWrite").onclick = () => run(true);
      $2("#discoveryNote").onclick = () => run(false);
      if (explicit) {
        panel.querySelector("#discoveryAiToggle").click();
        return;
      }
      setTimeout(async () => {
        if ($2("#discoveryPanel") !== panel) return;
        let candidates;
        try {
          candidates = await discoveryCandidatesAsync(id);
        } catch (e) {
          if ($2("#discoveryPanel") === panel) {
            loadingCandidates = false;
            const empty = document.createElement("p");
            empty.className = "detail-empty";
            empty.textContent = "\u672C\u673A\u76F8\u5173\u8BB0\u5F55\u8BA1\u7B97\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u91CD\u8BD5\u3002";
            root.append(empty);
            update();
          }
          return;
        }
        if ($2("#discoveryPanel") !== panel) return;
        loadingCandidates = false;
        for (const entry of candidates) card(entry.memo, entry.reasons.map((reason) => reason === "\u8BED\u4E49\u76F8\u8FD1" ? "\u6587\u5B57\u76F8\u4F3C" : reason).join(" \xB7 "));
        if (!candidates.length) {
          const empty = document.createElement("p");
          empty.className = "detail-empty";
          empty.textContent = "\u6682\u672A\u53D1\u73B0\u8DB3\u591F\u76F8\u5173\u7684\u8BB0\u5F55\uFF0C\u7EE7\u7EED\u8BB0\u5F55\u5373\u53EF\u3002";
          root.append(empty);
        }
        update();
      }, 0);
    }
    function showSimilar(id) {
      openDetail(id, "similar");
    }
    function showRelated(id) {
      openDetail(id, "auto");
    }
    function chooseRelation() {
      api.modal("\u5173\u8054\u7B14\u8BB0", '<div class="relation-picker"><label class="relation-search" aria-label="\u641C\u7D22\u7B14\u8BB0"><span data-icon="search"></span><input id="relationSearch" placeholder="\u641C\u7D22\u7B14\u8BB0\u5185\u5BB9\u6216\u6807\u7B7E" autocomplete="off"></label><p id="relationCount" role="status"></p><div id="relationChoices" role="listbox" aria-label="\u53EF\u5173\u8054\u7684\u7B14\u8BB0"></div></div>');
      const draw = () => {
        const query = $2("#relationSearch").value.trim(), rows = api.state().memos.filter((m) => !m.deleted && m.id !== api.editingId() && MemoCore.matches(m.content, query)).sort((a, b) => Date.parse(b.created) - Date.parse(a.created)), root = $2("#relationChoices");
        root.replaceChildren();
        $2("#relationCount").textContent = rows.length > 100 ? `\u627E\u5230 ${rows.length} \u6761\uFF0C\u663E\u793A\u524D 100 \u6761\uFF1B\u7EE7\u7EED\u8F93\u5165\u53EF\u7F29\u5C0F\u8303\u56F4` : `\u627E\u5230 ${rows.length} \u6761\u7B14\u8BB0`;
        for (const m of rows.slice(0, 100)) {
          const item = row(m, { open: (id) => api.link(id) });
          item.setAttribute("role", "option");
          root.append(item);
        }
        if (!rows.length) root.innerHTML = '<p class="detail-empty">\u6CA1\u6709\u5339\u914D\u7684\u7B14\u8BB0\uFF0C\u8BD5\u8BD5\u5176\u4ED6\u5173\u952E\u8BCD\u3002</p>';
      };
      $2("#relationSearch").oninput = draw;
      $2("#relationSearch").onkeydown = (e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          $2("#relationChoices button")?.focus();
        }
      };
      draw();
      $2("#relationSearch").focus();
    }
    function historyWhen(value) {
      const d = new Date(value);
      if (!Number.isFinite(d.getTime())) return "";
      const day = (date2) => {
        const x = new Date(date2);
        return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
      };
      const days = Math.floor((day(Date.now()) - day(d)) / 864e5);
      const pad = (n) => String(n).padStart(2, "0"), clock = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      if (days === 0) return "\u4ECA\u65E5 " + clock;
      if (days === 1) return "\u6628\u65E5 " + clock;
      if (days >= 2 && days <= 6) return days + " \u5929\u524D " + clock;
      return historyFull(value);
    }
    function historyFull(value) {
      const d = new Date(value), pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }
    function showHistory(id) {
      const m = note(id);
      if (!m) return;
      const historyBase = MemoCore.clone(m), editingAtOpen = api.editingId() === id;
      const cutoff = Date.now() - 30 * 864e5, recent = (value) => {
        const time = Date.parse(value.created);
        return !Number.isFinite(time) || time >= cutoff;
      };
      const candidates = [...(m.history || []).map((value) => ({ kind: "saved", label: "\u6B63\u6587\u53D8\u5316", value })), ...api.draftVersions(id).map((value) => ({ kind: "draft", label: "\u672C\u5730\u8349\u7A3F", value }))].filter((item) => recent(item.value)).sort((a, b) => Date.parse(b.value.created) - Date.parse(a.value.created));
      const grouped = /* @__PURE__ */ new Map();
      for (const item of candidates) {
        const time = Date.parse(item.value.created);
        if (!Number.isFinite(time)) continue;
        const key = Math.floor(time / 6e4);
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(item);
      }
      const allVersions = [...grouped].sort((a, b) => b[0] - a[0]).map(([, entries]) => {
        entries.sort((a, b) => Date.parse(b.value.created) - Date.parse(a.value.created));
        return entries.find((item) => item.kind === "saved") || entries[0];
      });
      let chosen = null, loading = false;
      api.modal("\u5386\u53F2\u7248\u672C", `<section class="history-panel"><div class="history-layout"><aside class="history-sidebar"><nav id="historyVersions" aria-label="\u9009\u62E9\u5386\u53F2\u7248\u672C"></nav><p class="history-empty" id="historyEmpty" hidden>\u6682\u65E0\u5386\u53F2\u7248\u672C</p><p class="history-tip">\u7CFB\u7EDF\u4F1A\u81EA\u52A8\u4FDD\u5B58 30 \u5929\u5185\u7F16\u8F91\u8FC7\u7684\u5386\u53F2\u7248\u672C\uFF0C</p></aside><section class="history-document"><div class="history-document-head"><time id="historyLabel" role="status" aria-live="polite"></time><button id="loadHistory" type="button" disabled>\u6062\u590D</button></div><p class="history-restore-tip">\u8BE5\u65E7\u7248\u672C\u53EA\u80FD\u6062\u590D\u6B63\u6587\uFF0C\u5F53\u524D\u9644\u4EF6\u4F1A\u4FDD\u7559</p><article class="history-preview-card"><div id="historyPreview" class="memo-content"></div></article><p id="historyStatus" role="status"></p></section></div><div id="historyRestoreConfirm" class="history-restore-confirm" hidden><section class="history-restore-card" role="alertdialog" aria-modal="true" aria-labelledby="historyRestoreTitle" aria-describedby="historyRestoreText"><h3 id="historyRestoreTitle">\u6062\u590D</h3><p id="historyRestoreText"></p><div><button id="historyRestoreCancel" type="button">\u53D6\u6D88</button><button id="historyRestoreContinue" class="primary-button" type="button">\u6062\u590D</button></div></section></div></section>`);
      const panel = $2(".history-panel"), title2 = $2("#dialogTitle"), header = title2.parentElement, back = document.createElement("button"), narrow = matchMedia("(max-width:419px)");
      back.type = "button";
      back.className = "history-back";
      back.setAttribute("aria-label", "\u8FD4\u56DE\u5386\u53F2\u7248\u672C\u5217\u8868");
      back.textContent = "\u2039";
      header.insertBefore(back, title2);
      let mobileDetail = false;
      const syncHistoryLayout = () => {
        if (!panel.isConnected) return;
        panel.classList.toggle("history-mobile-detail", narrow.matches && mobileDetail);
        back.hidden = !(narrow.matches && mobileDetail);
        title2.textContent = narrow.matches && mobileDetail && chosen ? historyWhen(chosen.value.created) : "\u5386\u53F2\u7248\u672C";
      };
      back.onclick = () => {
        mobileDetail = false;
        syncHistoryLayout();
        $2("#historyVersions [aria-pressed=true]")?.focus({ preventScroll: true });
      };
      const onResize = () => {
        if (!narrow.matches) mobileDetail = false;
        syncHistoryLayout();
      };
      narrow.addEventListener("change", onResize);
      $2("#dialog").addEventListener("close", () => {
        narrow.removeEventListener("change", onResize);
        back.remove();
      }, { once: true });
      const preview = (item) => {
        if (loading) return;
        chosen = item;
        $2("#historyStatus").textContent = "";
        $2("#historyLabel").textContent = historyFull(item.value.created);
        $2("#historyLabel").dateTime = item.value.created;
        $2("#historyPreview").innerHTML = api.rich(item.value);
        $2("#loadHistory").disabled = m.deleted || editingAtOpen;
        if (editingAtOpen) $2("#historyStatus").textContent = "\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u5F53\u524D\u7F16\u8F91\uFF0C\u518D\u6062\u590D\u5386\u53F2\u7248\u672C";
        $2("#historyVersions").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.index) === allVersions.indexOf(item))));
        $2(".history-document").scrollTop = 0;
      };
      const draw = () => {
        const visible = allVersions;
        $2("#historyEmpty").hidden = visible.length > 0;
        const nav = $2("#historyVersions");
        nav.replaceChildren();
        visible.forEach((item) => {
          const index = allVersions.indexOf(item), b = document.createElement("button");
          b.type = "button";
          b.dataset.index = index;
          b.dataset.kind = item.kind;
          b.className = "history-version";
          b.setAttribute("aria-pressed", String(item === chosen));
          b.setAttribute("aria-controls", "historyPreview");
          b.innerHTML = `<time datetime="${item.value.created}">${esc(historyWhen(item.value.created))}</time><span>${esc(item.label || item.value.content.length + " \u5B57")}</span>`;
          b.onclick = () => {
            preview(item);
            if (narrow.matches) {
              mobileDetail = true;
              syncHistoryLayout();
              $2("#loadHistory").focus({ preventScroll: true });
            }
          };
          nav.append(b);
        });
        if (!chosen || !visible.includes(chosen)) chosen = visible[0] || null;
        if (chosen) preview(chosen);
        else {
          $2("#historyLabel").textContent = "";
          $2("#historyPreview").replaceChildren();
          $2("#loadHistory").disabled = true;
        }
      };
      $2("#historyVersions").onkeydown = (e) => {
        if (loading || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        const items = [...$2("#historyVersions").querySelectorAll("button")], index = items.indexOf(document.activeElement);
        e.preventDefault();
        const next = items[e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length];
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: "nearest" });
        next.click();
      };
      const restoreVersion = async () => {
        if (loading || api.busy() || !chosen || m.deleted) return;
        loading = true;
        $2("#loadHistory").disabled = true;
        $2("#historyVersions").querySelectorAll("button").forEach((b) => b.disabled = true);
        try {
          if (!await api.restoreHistoryCommit(id, chosen.value, historyBase) && $2("#historyStatus")) $2("#historyStatus").textContent = "\u6062\u590D\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5";
        } catch (error) {
          if ($2("#historyStatus")) $2("#historyStatus").textContent = error.message;
        } finally {
          loading = false;
          if ($2("#loadHistory")) {
            $2("#loadHistory").disabled = m.deleted || !chosen;
            $2("#historyVersions").querySelectorAll("button").forEach((b) => b.disabled = false);
          }
        }
      };
      const hideRestore = () => {
        const box = $2("#historyRestoreConfirm");
        if (!box || box.hidden) return;
        box.hidden = true;
        if ($2("#loadHistory")) $2("#loadHistory").focus({ preventScroll: true });
      };
      $2("#loadHistory").onclick = () => {
        if (loading || api.busy() || !chosen || m.deleted) return;
        const box = $2("#historyRestoreConfirm");
        $2("#historyRestoreText").textContent = `\u6062\u590D\u5230\u6B64\u7248\u672C\uFF1F${historyFull(chosen.value.created)} \xB7 ${chosen.value.content.length} \u5B57`;
        box.hidden = false;
        $2("#historyRestoreCancel").focus({ preventScroll: true });
      };
      $2("#historyRestoreCancel").onclick = hideRestore;
      $2("#historyRestoreContinue").onclick = async () => {
        const box = $2("#historyRestoreConfirm");
        box.hidden = true;
        await restoreVersion();
      };
      $2("#historyRestoreConfirm").onclick = (event) => {
        if (event.target.id === "historyRestoreConfirm") hideRestore();
      };
      $2("#historyRestoreConfirm").onkeydown = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          hideRestore();
        }
      };
      draw();
      syncHistoryLayout();
    }
    async function openWindow(id, floating) {
      try {
        await window.memoDesktop.openNote(id, floating);
      } catch (error) {
        const message = error && error.message || "";
        api.toast(message.startsWith("\u6D6E\u7A97\u5185\u7B14\u8BB0\u5DF2\u6EE1") ? message : "\u65E0\u6CD5\u6253\u5F00\u7B14\u8BB0\u7A97\u53E3\uFF1A" + message);
      }
    }
    function positionMenu(menu) {
      const rect = menu.closest(".memo").querySelector(".memo-menu-button").getBoundingClientRect();
      positionMenuAt(menu, rect.right - menu.getBoundingClientRect().width, rect.bottom + 5);
    }
    function positionMenuAt(menu, left, top) {
      if (!menu) return;
      menu.style.position = "fixed";
      menu.style.top = "0";
      menu.style.left = "0";
      menu.style.maxHeight = innerHeight - 16 + "px";
      const size = menu.getBoundingClientRect(), x = Math.max(8, Math.min(innerWidth - size.width - 8, left)), fab = document.querySelector("#aiFindFab"), r = fab?.getBoundingClientRect(), bottom = r && r.width && x + size.width > r.left - 6 && x < r.right + 6 ? Math.min(innerHeight - 8, r.top - 6) : innerHeight - 8;
      menu.style.left = x + "px";
      menu.style.maxHeight = Math.max(80, bottom - 8) + "px";
      menu.style.top = Math.max(8, Math.min(bottom - menu.getBoundingClientRect().height, top)) + "px";
      menu.style.overflowY = "auto";
      if (menu.querySelector(".memo-more-menu:not([hidden])")) toggleMore(menu, true);
    }
    function exitSelection() {
      selecting = false;
      selected.clear();
      selectionAnchor = "";
      drawSelection();
      ($2("#multiSelect").getClientRects().length ? $2("#multiSelect") : $2("#sortButton")).focus({ preventScroll: true });
    }
    function selectNote(id, checked, range = false) {
      const ids = api.filtered().map((m) => m.id), start = ids.indexOf(selectionAnchor), end = ids.indexOf(id);
      const targets = range && start >= 0 && end >= 0 ? ids.slice(Math.min(start, end), Math.max(start, end) + 1) : [id];
      for (const target of targets) checked ? selected.add(target) : selected.delete(target);
      selectionAnchor = id;
      drawSelection();
    }
    function drawSelection() {
      const selectable = api.view() !== "find";
      $2("#multiSelect").hidden = !selectable;
      if (!selectable) {
        selecting = false;
        selected.clear();
      }
      document.body.classList.toggle("selecting-notes", selecting);
      $2("#bulkBar").hidden = !selecting;
      $2("#multiSelect").setAttribute("aria-pressed", String(selecting));
      $2("#bulkCount").textContent = "\u5DF2\u9009\u62E9 " + selected.size + " \u6761";
      const count = api.filtered().length;
      $2("#bulkSelectAll").textContent = count && selected.size === count ? "\u53D6\u6D88\u5168\u9009" : "\u5168\u9009\u5F53\u524D\u7ED3\u679C\uFF08" + count + "\uFF09";
      const loaded = document.querySelectorAll("#memos>.memo").length;
      $2("#bulkScope").textContent = `\u5F53\u524D\u7ED3\u679C ${count} \u6761${count > loaded ? " \xB7 \u5DF2\u52A0\u8F7D " + loaded + " \u6761" : ""} \xB7 \u5168\u9009\u5305\u542B\u672A\u52A0\u8F7D\u7B14\u8BB0`;
      $2("#bulkSelectAll").disabled = !count || api.busy();
      for (const name of ["bulkTag", "bulkCopy", "bulkDelete"]) $2("#" + name).disabled = !selected.size || api.busy();
      let write = $2("#bulkMaterialWriting");
      if (!write) {
        write = document.createElement("button");
        write.id = "bulkMaterialWriting";
        write.type = "button";
        write.textContent = "\u5F00\u59CB\u5199\u4F5C";
        $2("#bulkCopy").after(write);
        write.onclick = async () => {
          if (await startMaterialWriting([...selected], true)) exitSelection();
        };
      }
      write.hidden = api.view() === "trash";
      write.disabled = !selected.size || api.busy();
      let aiButton = $2("#bulkDiscoveryAI");
      if (!aiButton) {
        aiButton = document.createElement("button");
        aiButton.id = "bulkDiscoveryAI";
        aiButton.type = "button";
        aiButton.textContent = "AI \u68B3\u7406";
        write.after(aiButton);
        aiButton.onclick = () => {
          const ids = selectedRows().map((m) => m.id);
          if (ids.length >= 2) showDiscovery(ids[0], ids);
        };
      }
      const aiRows = selectedRows();
      aiButton.hidden = api.view() === "trash" || !window.memoDesktop?.discoveryAIPreview;
      aiButton.disabled = api.busy() || aiRows.length < 2 || aiRows.length > 6 || aiRows.some((m) => m.deleted || MemoCore.isDocument(m) || !m.content?.trim()) || aiRows.reduce((sum, m) => sum + (m.content?.length || 0), 0) > 12e3;
      aiButton.title = "\u9009\u62E9 2\u20136 \u6761\u6587\u5B57\u7B14\u8BB0\uFF0C\u6700\u591A 12000 \u5B57";
      $2("#bulkTag").hidden = api.view() === "trash";
      $2("#bulkDelete").textContent = api.view() === "trash" ? "\u6279\u91CF\u6062\u590D" : "\u79FB\u5165\u56DE\u6536\u7AD9";
      document.querySelectorAll(".memo").forEach((article) => {
        const checked = selected.has(article.dataset.id);
        article.classList.toggle("is-selected", checked);
        const box = article.querySelector(".memo-selection");
        if (box) {
          box.hidden = !selecting;
          box.querySelector("input").checked = checked;
        }
      });
    }
    function beginSelection(id) {
      context = api.context();
      selecting = true;
      if (id) selected.add(id);
      api.closeMenu();
      api.render();
    }
    function batchTagDialog() {
      api.modal("\u6279\u91CF\u6DFB\u52A0\u6807\u7B7E", `<p>\u4E3A\u6240\u9009 ${selected.size} \u6761\u7B14\u8BB0\u6DFB\u52A0\u6807\u7B7E\u3002\u5DF2\u6709\u6807\u7B7E\u4E0D\u4F1A\u91CD\u590D\u6DFB\u52A0\u3002</p><label for="bulkTagInput">\u6807\u7B7E\u540D\u79F0</label><input id="bulkTagInput" list="bulkTagOptions" placeholder="\u4F8B\u5982\uFF1A\u9605\u8BFB/\u6458\u5F55 \u5DE5\u4F5C"><datalist id="bulkTagOptions"></datalist><p class="dialog-hint">\u591A\u4E2A\u6807\u7B7E\u7528\u7A7A\u683C\u6216\u9017\u53F7\u5206\u9694\u3002\u53EA\u6DFB\u52A0\u6240\u586B\u6807\u7B7E\uFF0C\u4E0D\u66FF\u6362\u539F\u6709\u6807\u7B7E\u3002</p><div id="bulkTagPreview" class="bulk-tag-preview" role="status" aria-live="polite"></div><p id="bulkStatus" role="status"></p><div class="dialog-actions"><button id="cancelBulkOperation">\u53D6\u6D88</button><button id="confirmBulkTag" class="primary-button">\u6DFB\u52A0\u6807\u7B7E</button></div>`);
      const parseTags = () => [...new Set($2("#bulkTagInput").value.split(/[\s,，]+/).filter(Boolean).map(MemoCore.normalizeTag))];
      $2("#cancelBulkOperation").onclick = () => $2("#dialog").close();
      $2("#bulkTagInput").oninput = () => {
        const tags2 = parseTags(), root = $2("#bulkTagPreview");
        root.replaceChildren();
        $2("#bulkStatus").textContent = "";
        if (!tags2.length || tags2.some((t) => !MemoCore.validTag(t))) return;
        for (const tag of tags2) {
          const count = selectedRows().filter((m) => !MemoCore.tagsOf(m.content).includes(tag)).length, p = document.createElement("p");
          p.textContent = "#" + tag + " \xB7 \u5C06\u6DFB\u52A0\u5230 " + count + " \u6761\u7B14\u8BB0" + (count < selected.size ? " \xB7 " + (selected.size - count) + " \u6761\u5DF2\u5305\u542B" : "");
          root.append(p);
        }
      };
      const tags = [.../* @__PURE__ */ new Set([...api.state().extraTags, ...api.state().memos.filter((m) => !m.deleted).flatMap((m) => MemoCore.tagsOf(m.content))])];
      for (const tag of tags) {
        const option = document.createElement("option");
        option.value = tag;
        $2("#bulkTagOptions").append(option);
      }
      $2("#confirmBulkTag").onclick = async () => {
        const tags2 = [...new Set($2("#bulkTagInput").value.split(/[\s,，]+/).filter(Boolean).map(MemoCore.normalizeTag))];
        if (!tags2.length || tags2.some((tag) => !MemoCore.validTag(tag))) {
          $2("#bulkStatus").textContent = "\u8BF7\u8F93\u5165\u6709\u6548\u6807\u7B7E\uFF0C\u4F8B\u5982 \u9605\u8BFB/\u6458\u5F55";
          return;
        }
        if (selectedRows().every((m) => tags2.every((tag) => MemoCore.tagsOf(m.content).includes(tag)))) {
          $2("#bulkStatus").textContent = "\u6240\u9009\u7B14\u8BB0\u5DF2\u5305\u542B\u8FD9\u4E9B\u6807\u7B7E\uFF0C\u65E0\u9700\u91CD\u590D\u6DFB\u52A0\u3002";
          return;
        }
        await commitBatch("tag", tags2);
      };
      $2("#bulkTagInput").focus();
    }
    function batchDeleteDialog() {
      const restore = api.view() === "trash";
      api.modal(restore ? "\u6279\u91CF\u6062\u590D" : "\u79FB\u5165\u56DE\u6536\u7AD9", `<p>${restore ? "\u6062\u590D" : "\u5C06"}\u6240\u9009 ${selected.size} \u6761\u7B14\u8BB0${restore ? "\u5230\u5168\u90E8\u7B14\u8BB0" : "\u79FB\u5165\u56DE\u6536\u7AD9"}\uFF1F${restore ? "" : "\u5185\u5BB9\u4ECD\u53EF\u5728\u56DE\u6536\u7AD9\u4E2D\u627E\u56DE\u3002"}</p><p id="bulkStatus" role="status"></p><div class="dialog-actions"><button id="cancelBulkOperation">\u53D6\u6D88</button><button id="confirmBulkDelete" class="${restore ? "primary-button" : "danger"}">${restore ? "\u6062\u590D" : "\u79FB\u5165\u56DE\u6536\u7AD9"}</button></div>`);
      $2("#cancelBulkOperation").onclick = () => $2("#dialog").close();
      $2("#confirmBulkDelete").onclick = () => commitBatch(restore ? "restore" : "delete");
    }
    async function commitBatch(operation, tags = []) {
      if (api.busy()) return;
      const ids = [...selected];
      if (ids.includes(api.editingId())) {
        $2("#bulkStatus").textContent = "\u6240\u9009\u7B14\u8BB0\u4E2D\u6709\u6B63\u5728\u7F16\u8F91\u7684\u8BB0\u5F55\uFF0C\u8BF7\u5148\u4FDD\u5B58\u6216\u53D6\u6D88\u7F16\u8F91\u3002";
        return;
      }
      const affected = operation === "tag" ? selectedRows().filter((m) => tags.some((tag) => !MemoCore.tagsOf(m.content).includes(tag))).length : ids.length;
      const before = MemoCore.clone(api.state()), controls = [...$2("#dialog").querySelectorAll("button,input")], block = (e) => e.preventDefault();
      controls.forEach((b) => b.disabled = true);
      $2("#dialog").addEventListener("cancel", block);
      $2("#bulkStatus").textContent = "\u6B63\u5728\u4FDD\u5B58\u2026";
      try {
        let desired = before;
        if (operation === "tag") for (const tag of tags) desired = MemoCore.batch(desired, ids, "tag", tag);
        else desired = MemoCore.batch(desired, ids, operation);
        if (!await api.commit(desired)) {
          $2("#bulkStatus").textContent = "\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u6240\u9009\u7B14\u8BB0\u4FDD\u7559\u3002\u53EF\u5237\u65B0\u540E\u91CD\u8BD5\u3002";
          return;
        }
        const after = MemoCore.clone(api.state());
        $2("#dialog").close();
        exitSelection();
        api.toast(operation === "tag" ? "\u5DF2\u4E3A " + affected + " \u6761\u7B14\u8BB0\u6DFB\u52A0\u6807\u7B7E" + (affected < ids.length ? "\uFF0C\u5176\u4F59\u7B14\u8BB0\u5DF2\u5305\u542B" : "") : operation === "delete" ? "\u5DF2\u5C06 " + ids.length + " \u6761\u7B14\u8BB0\u79FB\u5165\u56DE\u6536\u7AD9" : "\u5DF2\u6062\u590D " + ids.length + " \u6761\u7B14\u8BB0", () => api.undo(before, after));
      } catch (error) {
        $2("#bulkStatus").textContent = error.message;
      } finally {
        controls.forEach((b) => b.disabled = false);
        $2("#dialog").removeEventListener("cancel", block);
        drawSelection();
      }
    }
    async function copySelected() {
      const rows = selectedRows(), text = rows.map((m) => m.content).join("\n\n---\n\n");
      if (!rows.length) return;
      try {
        if (window.ClipboardItem && navigator.clipboard?.write) {
          const html = rows.map((m) => api.rich(m)).join("<hr>");
          await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
        } else await navigator.clipboard.writeText(text);
        exitSelection();
        api.toast("\u5DF2\u590D\u5236 " + rows.length + " \u6761\u7B14\u8BB0");
      } catch {
        api.modal("\u590D\u5236\u6240\u9009\u7B14\u8BB0", '<p>\u8BF7\u9009\u62E9\u4E0B\u65B9\u5185\u5BB9\u5E76\u590D\u5236\u3002</p><textarea id="bulkCopyText" readonly rows="12"></textarea>');
        $2("#bulkCopyText").value = text;
        $2("#bulkCopyText").focus();
        $2("#bulkCopyText").select();
      }
    }
    window.MemoInteractions = {
      walk: openWalk,
      topicMap: openTopicMap,
      shareInsightReport(report, onClose) {
        const m = { created: report.created, content: report.content, html: report.html, images: [] };
        openShareImage(m, { ...api, rich: (note2) => note2.html || "<p>" + MemoMarkup.escape(note2.content) + "</p>" }, { kind: "insight", onClose });
      },
      init(handlers) {
        api = handlers;
        context = api.context();
        $2("#linkMemo").onclick = chooseRelation;
        renderFloat();
        const toggle = document.createElement("button");
        toggle.id = "multiSelect";
        toggle.type = "button";
        toggle.className = "multi-select-toggle";
        toggle.textContent = "\u591A\u9009";
        toggle.setAttribute("aria-pressed", "false");
        toggle.onclick = () => selecting ? exitSelection() : beginSelection();
        $2(".title-row").append(toggle);
        const bar = document.createElement("section");
        bar.id = "bulkBar";
        bar.hidden = true;
        bar.className = "bulk-bar";
        bar.setAttribute("aria-label", "\u6279\u91CF\u64CD\u4F5C");
        bar.innerHTML = '<span id="bulkCount" role="status"></span><span id="bulkScope" class="bulk-scope"></span><button id="bulkSelectAll">\u5168\u9009\u5F53\u524D\u7ED3\u679C</button><button id="bulkTag">\u6DFB\u52A0\u6807\u7B7E</button><button id="bulkCopy">\u590D\u5236</button><button id="bulkDelete">\u79FB\u5165\u56DE\u6536\u7AD9</button><button id="bulkExit" aria-label="\u9000\u51FA\u591A\u9009">\u9000\u51FA</button>';
        $2("#memos").before(bar);
        $2("#bulkExit").onclick = exitSelection;
        $2("#bulkSelectAll").onclick = () => {
          const ids = api.filtered().map((m) => m.id);
          selected = selected.size === ids.length ? /* @__PURE__ */ new Set() : new Set(ids);
          selectionAnchor = "";
          drawSelection();
        };
        $2("#bulkTag").onclick = batchTagDialog;
        $2("#bulkDelete").onclick = batchDeleteDialog;
        $2("#bulkCopy").onclick = copySelected;
        document.addEventListener("pointerdown", (e) => {
          if (!e.target.closest(".memo-menu,.memo-menu-button") && $2(".memo-menu")) api.closeMenu();
        });
        document.addEventListener("click", (e) => {
          const link = e.target.closest("[data-memo-id]");
          if (link && !link.closest("#editor")) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const target = note(link.dataset.memoId);
            if (!target || target.deleted) {
              api.toast("\u5173\u8054\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528");
              return;
            }
            openDetail(target.id, "quoted");
            return;
          }
          const article = e.target.closest(".memo");
          if (selecting && article && !e.target.closest("button,a,input,label") && getSelection().isCollapsed) {
            e.preventDefault();
            e.stopImmediatePropagation();
            selectNote(article.dataset.id, !selected.has(article.dataset.id), e.shiftKey);
          }
        }, true);
        document.addEventListener("keydown", (e) => {
          const menu = e.target.closest?.(".memo-menu");
          if (menu) {
            const scope = e.target.closest(".memo-more-menu") || menu, items = [...scope.querySelectorAll("button")].filter((b) => b.getClientRects().length && (scope !== menu || !b.closest(".memo-more-menu"))), index = items.indexOf(document.activeElement);
            if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
              e.preventDefault();
              items[e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
            }
            if (e.key === "ArrowRight" && e.target.dataset.action === "more") {
              e.preventDefault();
              toggleMore(menu, true);
              menu.querySelector(".memo-more-menu button")?.focus();
            }
            if (e.key === "ArrowLeft" && scope !== menu) {
              e.preventDefault();
              toggleMore(menu, false);
              menu.querySelector("[data-action=more]").focus();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopImmediatePropagation();
              if (scope !== menu) {
                toggleMore(menu, false);
                menu.querySelector("[data-action=more]")?.focus({ preventScroll: true });
                return;
              }
              const id = menu.closest(".memo").dataset.id;
              api.closeMenu();
              document.querySelector(`[data-id="${id}"] .memo-menu-button`)?.focus({ preventScroll: true });
            }
            return;
          }
          if (!selecting || $2("#dialog").open || $2("#lightbox").open || e.isComposing) return;
          const editable = e.target.isContentEditable || e.target.closest("input,textarea,select");
          if (editable) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopImmediatePropagation();
            exitSelection();
          }
          if ((e.key === "Delete" || e.key === "Backspace") && selected.size) {
            e.preventDefault();
            e.stopImmediatePropagation();
            batchDeleteDialog();
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && selecting) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const ids = api.filtered().map((m) => m.id);
            selected = selected.size === ids.length ? /* @__PURE__ */ new Set() : new Set(ids);
            selectionAnchor = "";
            drawSelection();
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && selected.size) {
            e.preventDefault();
            copySelected();
          }
        }, true);
        $2("#dialog").addEventListener("close", restoreDetailOrigin);
        $2("#memos").addEventListener("scroll", () => {
          const menu = $2(".memo-menu");
          if (menu) positionMenu(menu);
        });
        window.addEventListener("resize", () => api.closeMenu());
        if (window.memoDesktop) {
          window.memoDesktop.onOpenMemo(async (id) => {
            await api.refresh();
            const m = note(id);
            if (m && !m.deleted) {
              openDetail(id);
            } else api.toast("\u539F\u7B14\u8BB0\u5DF2\u79FB\u9664");
          });
          window.memoDesktop.onOpenMemoLinkError?.(() => api.toast("\u7B14\u8BB0\u94FE\u63A5\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u590D\u5236\u5B8C\u6574\u94FE\u63A5"));
        }
      },
      finishDetailEdit,
      openDetail,
      openDatePicker,
      showRelated,
      showSimilar,
      chooseRelation,
      showHistory,
      positionMenu,
      positionMenuAt,
      toggleMore,
      isSelecting: () => selecting,
      async menuAction(action, m) {
        if (action === "share") {
          openShareImage(m, api);
          return true;
        }
        if (action === "copy-link") {
          await copyReference(m);
          return true;
        }
        if (action === "related") {
          showRelated(m.id);
          return true;
        }
        if (action === "ask-ai") {
          api.closeMenu();
          window.MemoShell?.askAbout(m.id);
          return true;
        }
        if (action === "discover") {
          showDiscovery(m.id);
          return true;
        }
        if (action === "similar") {
          api.modal("\u76F8\u5173\u7B14\u8BB0", '<div id="similarNotes"></div>');
          const list = MemoCore.related(api.state().memos, m.id), root = $2("#similarNotes");
          for (const item of list) root.append(row(item.memo));
          if (!list.length) root.textContent = "\u6682\u65E0\u76F8\u5173\u7B14\u8BB0\uFF0C\u53EF\u901A\u8FC7\u5171\u540C\u6807\u7B7E\u6216\u5F15\u7528\u5173\u8054\u8BB0\u5F55\u3002";
          return true;
        }
        return false;
      },
      async action(action, m) {
        if (action === "ask-ai") {
          api.closeMenu();
          window.MemoShell?.askAbout(m.id);
          return true;
        }
        if (action === "detail") {
          openDetail(m.id);
          return true;
        }
        if (action === "annotate") {
          api.annotate(m.id);
          return true;
        }
        if (action === "history") {
          showHistory(m.id);
          return true;
        }
        if (action === "select") {
          beginSelection(m.id);
          return true;
        }
        if (action === "window") {
          await openWindow(m.id, false);
          return true;
        }
        if (action === "float") {
          addFloat(m.id);
          return true;
        }
        if (action === "related") {
          showRelated(m.id);
          return true;
        }
        if (action === "discover") {
          showDiscovery(m.id);
          return true;
        }
        return false;
      },
      render() {
        if (!api) return;
        const referenceCollapse = api.state().display?.collapseReferences !== false;
        if (lastReferenceCollapse !== null && lastReferenceCollapse !== referenceCollapse) relatedExpanded.clear();
        lastReferenceCollapse = referenceCollapse;
        if (context !== api.context()) {
          selected.clear();
          selectionAnchor = "";
          selecting = false;
          context = api.context();
        }
        const visible = new Set(api.filtered().map((m) => m.id));
        selected = new Set([...selected].filter((id) => visible.has(id)));
        document.querySelectorAll(".memo").forEach((article) => {
          if (article.classList.contains("inline-edit-card")) return;
          const m = note(article.dataset.id);
          if (!m) return;
          if (api.view() === "review") discoveryHint(article.querySelector(".review-actions [data-action=discover]"), m.id, "\u76F8\u5173\u8BB0\u5F55");
          MemoMarkup.highlight(article.querySelector(".memo-content"), api.query());
          const menu = article.querySelector(".memo-menu");
          if (menu && !menu.dataset.refined) {
            buildNoteMenu(menu, m);
          }
          if (menu) {
            menu.setAttribute("role", "menu");
            menu.setAttribute("aria-label", "\u7B14\u8BB0\u64CD\u4F5C");
            menu.querySelectorAll("button").forEach((b) => b.setAttribute("role", "menuitem"));
            positionMenu(menu);
          }
          const head = article.querySelector(".memo-head");
          if (head && !article.querySelector(".memo-selection")) {
            const label = document.createElement("label");
            label.className = "memo-selection";
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.setAttribute("aria-label", "\u9009\u62E9\u7B14\u8BB0\uFF1A" + title(m));
            checkbox.onclick = (e) => selectNote(m.id, checkbox.checked, e.shiftKey);
            label.append(checkbox);
            head.prepend(label);
          }
          article.querySelector(".source-link")?.remove();
          article.querySelector(".reference-summary")?.remove();
          article.querySelector(".related-memos")?.remove();
          const links = MemoCore.relationships(api.state().memos, m.id), related = relatedMarkup(m, links);
          if (related) {
            article.insertAdjacentHTML("beforeend", related);
            const toggle = article.querySelector("[data-related-toggle]");
            if (toggle) toggle.onclick = (e) => {
              e.stopPropagation();
              if (relatedExpanded.has(m.id)) relatedExpanded.delete(m.id);
              else relatedExpanded.add(m.id);
              window.MemoInteractions.render();
              article.querySelector("[data-related-toggle]")?.focus({ preventScroll: true });
            };
            for (const button of article.querySelectorAll("[data-related-open]")) {
              button.onclick = (e) => {
                e.stopPropagation();
                const id = button.dataset.relatedOpen;
                if (!id) return;
                openDetail(button.dataset.relatedKind === "incoming" ? m.id : id, "quoted");
              };
            }
          }
        });
        drawSelection();
      },
      focusMenu(keyboard = true) {
        const focus = () => {
          const menu = $2(".memo-menu");
          if (!menu) return false;
          menu.tabIndex = -1;
          (keyboard ? menu.querySelector("button") : menu)?.focus({ preventScroll: true });
          return true;
        };
        queueMicrotask(focus);
        setTimeout(focus, 0);
      },
      isBusy() {
        return api.busy();
      }
    };
  })();
})();
