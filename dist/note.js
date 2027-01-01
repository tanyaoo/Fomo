(() => {
  // src/writing-images.js
  var MB = 1024 * 1024;
  function previewWritingImage(src, origin = document.activeElement, selectedImage = null) {
    if (!src) return false;
    const pictures = origin?.querySelectorAll?.("img.editor-inline-image,img.note-inline-image") || [];
    const ready = [...pictures].filter((image) => image.getAttribute("src"));
    const sources = ready.map((image) => image.getAttribute("src"));
    const index = selectedImage ? ready.indexOf(selectedImage) : sources.indexOf(src);
    const scroller = origin?.closest?.(".note-window-content") || origin;
    window.MemoLightbox?.open(index >= 0 ? sources : [src], Math.max(index, 0), origin, scroller);
    return true;
  }

  // src/writing-navigation.js
  function createReadingSearch(root, scroller) {
    let query = "", caseSensitive = false, matches = [], active = -1, truncated = false;
    const paint = () => {
      CSS.highlights.set("writing-reading-hits", new Highlight(...matches));
      CSS.highlights.set("writing-reading-current", new Highlight(...active >= 0 ? [matches[active]] : []));
    };
    return {
      searchState: () => ({ query, caseSensitive, count: matches.length, active, truncated }),
      setSearch(value, sensitive = false) {
        query = value;
        caseSensitive = sensitive;
        matches = [];
        active = -1;
        truncated = false;
        if (query) {
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (node2) => node2.parentElement.closest("button,script,style,.katex-mathml") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
          const nodes = [];
          let text = "", node, previousBlock;
          while (node = walker.nextNode()) {
            const block = node.parentElement.closest("p,h1,h2,h3,h4,h5,h6,pre,li,td,th");
            if (previousBlock && block !== previousBlock) text += "\n";
            previousBlock = block;
            nodes.push({ node, start: text.length });
            text += node.textContent;
          }
          const escaped = Array.from(query, (character) => "\\^$.*+?()[]{}|".includes(character) ? "\\" + character : character).join("");
          const pattern = new RegExp(escaped, sensitive ? "gu" : "giu");
          let firstIndex = 0, lastIndex = 0;
          for (const match of text.matchAll(pattern)) {
            if (matches.length === 2e3) {
              truncated = true;
              break;
            }
            const from = match.index, to = from + match[0].length;
            while (firstIndex + 1 < nodes.length && nodes[firstIndex + 1].start <= from) firstIndex++;
            lastIndex = Math.max(firstIndex, lastIndex);
            while (lastIndex + 1 < nodes.length && nodes[lastIndex + 1].start < to) lastIndex++;
            const first = nodes[firstIndex], last = nodes[lastIndex];
            if (!first || !last) continue;
            const range = document.createRange();
            range.setStart(first.node, from - first.start);
            range.setEnd(last.node, to - last.start);
            matches.push(range);
          }
          active = matches.length ? 0 : -1;
        }
        paint();
        return this.searchState();
      },
      nextSearch(direction = 1) {
        if (!matches.length) return false;
        active = (active + direction + matches.length) % matches.length;
        paint();
        scroller.scrollTop += matches[active].getBoundingClientRect().top - scroller.getBoundingClientRect().top - 32;
        return true;
      },
      getSelection: () => null,
      restoreSelection: () => {
      },
      selectedText: () => getSelection()?.toString() || "",
      focus() {
        root.setAttribute("tabindex", "-1");
        root.focus({ preventScroll: true });
      }
    };
  }
  function captureWritingPosition(scroller, root) {
    const top = scroller.getBoundingClientRect().top;
    const blocks = root?.children || [];
    let index = -1, block, rect;
    for (const node of blocks) {
      const bounds = node.getBoundingClientRect();
      if (!bounds.height) continue;
      index++;
      if (bounds.bottom > top + 1) {
        block = node;
        rect = bounds;
        break;
      }
    }
    if (!block) index = -1;
    return { block, index, offset: rect ? (top - rect.top) / rect.height : 0, scrollTop: scroller.scrollTop };
  }
  function restoreWritingPosition(scroller, root, position) {
    const block = position.block?.parentElement === root ? position.block : [...root?.children || []].filter((node) => node.getBoundingClientRect().height > 0)[position.index];
    if (!block) {
      scroller.scrollTop = position.scrollTop;
      return;
    }
    const rect = block.getBoundingClientRect();
    scroller.scrollTop += rect.top - scroller.getBoundingClientRect().top + rect.height * position.offset;
  }

  // src/note-metadata.js
  function absoluteNoteDate(value) {
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

  // src/note-viewer.js
  installMediaFeedback();
  (() => {
    "use strict";
    document.querySelectorAll("[data-icon]").forEach((el) => {
      el.innerHTML = window.memoIcons[el.dataset.icon] || "";
    });
    const $ = (selector) => document.querySelector(selector);
    let lastOpenedId, transferredRefs, promote = false, floating = false, activeTheme = "light", loadRevision = 0, currentMemo = null, editing = false, saving = false, reading = false, editRevision = 0, editImages = [], dirty = false;
    let draftReady = false, draftTimer = null, draftWrites = Promise.resolve(), draftError = null, lastDraft = null, draftRevision = 0;
    let materialIds = [];
    const materialMatch = () => JSON.stringify(materialIds) === JSON.stringify(currentMemo?.materialIds || []);
    let savedStatusTimer, previewReloading = false, autoTimer = null, autoBlocked = false, autoPending = null, autoSaving = false;
    async function leaveWriting() {
      if (!editing || !dirty) return true;
      const document2 = MemoEditor.imageDocument(memoEditor, editImages);
      if (!promote && memoEditor.getText().trim() === currentMemo.content.trim() && document2.html === currentMemo.html && JSON.stringify(document2.images) === JSON.stringify(currentMemo.images) && materialMatch()) {
        clearTimeout(draftTimer);
        await draftWrites;
        if (lastDraft && !await window.memoNote.discardDraft(lastDraft)) throw Error("\u6062\u590D\u8BB0\u5F55\u5DF2\u53D8\u5316");
        lastDraft = null;
        draftError = null;
        dirty = false;
        syncNativeState();
        setNoteSaveStatus("");
        return true;
      }
      const action = await MemoEditor.chooseUnsavedAction();
      if (action === "cancel") return false;
      if (action === "save") {
        await saveEditing({ keepEditing: true });
        return !dirty;
      }
      await cancelEditing(true);
      return !dirty;
    }
    function setNoteSaveStatus(state) {
      clearTimeout(savedStatusTimer);
      const button = $("#noteSaveStatus");
      MemoEditor.setWritingSaveStatus(button, state, { visible: longMode && editing, action: ["error", "saveError"].includes(state) ? "\u70B9\u51FB\u91CD\u8BD5" : state === "unsaved" ? "\u4FDD\u5B58\u6587\u7A3F\uFF08Ctrl+S\uFF09" : "" });
      if (state === "saved" || state === "committed") savedStatusTimer = setTimeout(() => {
        if (button.dataset.state === state) button.hidden = true;
      }, 2200);
    }
    const inFile = () => !!$("#noteEditor").writingFiles?.active;
    function queueDraft() {
      if (inFile()) return;
      clearTimeout(draftTimer);
      draftTimer = null;
      if (!editing || !dirty || !draftReady) return;
      const revision = draftRevision, doc = MemoEditor.imageDocument(memoEditor, editImages), value = { base: currentMemo, references: transferredRefs, materialIds: [...materialIds], ...promote ? { promote: true } : {}, content: memoEditor.getText(), html: doc.html, images: doc.images, selection: memoEditor.getSelection(), scrollTop: noteScroller.scrollTop, longMode };
      value.edit = memoEditor.editContext();
      if (longMode) value.viewport = $("#noteEditor").writingViewport.capture();
      draftWrites = draftWrites.then(() => window.memoNote.writeDraft(value)).then((saved) => {
        lastDraft = saved;
        if (draftError && $("#noteWindowStatus").textContent === "\u6062\u590D\u8349\u7A3F\u4FDD\u5B58\u5931\u8D25\uFF1A" + draftError.message) $("#noteWindowStatus").textContent = "";
        draftError = null;
        if (revision === draftRevision && !draftTimer && !autoBlocked) setNoteSaveStatus(longMode ? "unsaved" : "saved");
      }).catch((error) => {
        draftError = error;
        setNoteSaveStatus("error");
        $("#noteWindowStatus").textContent = "\u6062\u590D\u8349\u7A3F\u4FDD\u5B58\u5931\u8D25\uFF1A" + error.message;
      });
    }
    function scheduleDraft() {
      if (inFile()) return;
      if (previewReloading || !editing || !dirty || !draftReady || saving) return;
      clearTimeout(draftTimer);
      draftTimer = setTimeout(queueDraft, 300);
    }
    async function flushDraft() {
      queueDraft();
      await draftWrites;
      if (draftError) throw draftError;
    }
    let noteCloseInFlight = null;
    function requestClose() {
      if (noteCloseInFlight) return noteCloseInFlight;
      const task = performNoteClose();
      noteCloseInFlight = task;
      task.then(() => {
        if (noteCloseInFlight === task) noteCloseInFlight = null;
      }, () => {
        if (noteCloseInFlight === task) noteCloseInFlight = null;
      });
      return task;
    }
    async function performNoteClose() {
      if (document.activeElement?.matches(".writing-caption-input")) document.activeElement.blur();
      if (autoPending) await autoPending;
      if (saving || reading) return;
      if ($("#noteEditor").writingFiles && !await $("#noteEditor").writingFiles.leave()) return;
      rememberReadingView();
      try {
        if ($("#noteEditor").flushWritingAIChat && !await $("#noteEditor").flushWritingAIChat()) {
          $("#noteWindowStatus").textContent = "AI \u5BF9\u8BDD\u5C1A\u672A\u4FDD\u5B58\uFF0C\u8BF7\u6253\u5F00 AI \u4FA7\u680F\u91CD\u8BD5\u540E\u5173\u95ED\u3002";
          return;
        }
        if (longMode && !await leaveWriting()) return;
        await flushDraft();
        await window.memoNote.close();
      } catch (error) {
        $("#noteWindowStatus").textContent = "\u5173\u95ED\u5931\u8D25\uFF0C\u5185\u5BB9\u4ECD\u4FDD\u7559\uFF1A" + error.message;
      } finally {
        $("#noteEditor").cancelWritingAIChatClose?.();
      }
    }
    function compactReferences(root, links) {
      const rows = Object.values(links || {}).flat(), map = new Map(rows.flatMap((item) => [[item.id, item], ...item.sourceSlug ? [[item.sourceSlug, item]] : []]));
      root.querySelectorAll("a[data-memo-id]").forEach((link) => {
        const source = map.get(link.dataset.memoId);
        if (!source) return;
        const stamp = typeof source.created === "string" ? source.created.slice(0, 16).replace("T", " ") : "";
        link.className = "memo-reference-link";
        link.textContent = "";
        const label = "\u67E5\u770B\u5173\u8054\u7B14\u8BB0\uFF1A" + (source.content || "").replace(/\s+/g, " ").slice(0, 80);
        link.setAttribute("aria-label", label);
        link.title = label;
      });
      root.querySelectorAll('a[href^="http"]:not([data-memo-id])').forEach((link) => {
        if (!/^https?:\/\//i.test(link.textContent.trim())) return;
        try {
          link.textContent = new URL(link.href).hostname + "...";
          link.className = "blank-memo-link";
        } catch {
        }
      });
    }
    const memoEditor = window.MemoEditor?.create($("#noteEditor"), { preserveTablesOnPaste: true, imageSource: (index) => editImages[index] || "", imageCollection: () => editImages, canPasteImages: () => editing && !saving && !reading && draftReady, onMessage: (message) => {
      $("#noteWindowStatus").textContent = message;
    }, onFiles: (files) => addImages(files), onChange: () => {
      if (editing) {
        if ($("#noteWindowStatus").textContent === "\u5DF2\u4FDD\u5B58") $("#noteWindowStatus").textContent = "";
        dirty = true;
        draftRevision++;
        if (!autoBlocked) setNoteSaveStatus("unsaved");
        if (longMode) $("#noteWindowTitle").textContent = longDocumentTitle();
        syncNativeState();
        $("#noteCharCount").textContent = String(memoEditor.getDisplayText().length);
        scheduleDraft();
      }
    }, onSelection: scheduleDraft });
    $("#noteEditor").addEventListener("writing-message", (e) => {
      $("#noteWindowStatus").textContent = e.detail;
    });
    $("#noteEditor").addEventListener("writing-insert-image", () => $("#noteImageInput").click());
    const readingHeadings = () => [...$("#noteContent").querySelectorAll("h1,h2,h3,h4,h5,h6")];
    const outlineEditor = {
      headings: () => editing || inFile() ? memoEditor.headings() : readingHeadings().map((node, pos) => ({ pos, level: Number(node.tagName[1]), text: node.textContent })),
      goToHeading(pos) {
        if (editing || inFile()) return memoEditor.goToHeading(pos);
        const heading = readingHeadings()[pos];
        if (!heading) return false;
        noteScroller.scrollTop += heading.getBoundingClientRect().top - noteScroller.getBoundingClientRect().top - 24;
        return true;
      },
      visibleHeading(headings) {
        if (editing || inFile()) return memoEditor.visibleHeading(headings);
        const top = noteScroller.getBoundingClientRect().top + 28;
        const nodes = readingHeadings();
        let left = 0, right = nodes.length - 1, active = 0;
        while (left <= right) {
          const middle = left + right >> 1;
          if (nodes[middle].getBoundingClientRect().top <= top) {
            active = middle;
            left = middle + 1;
          } else right = middle - 1;
        }
        return active;
      }
    };
    const readingSearch = createReadingSearch($("#noteContent"), document.querySelector(".note-window-content"));
    const searchEditor = new Proxy(memoEditor, { get(target, key) {
      const owner = editing || inFile() ? target : readingSearch;
      const value = owner[key];
      return typeof value === "function" ? value.bind(owner) : value;
    } });
    const formatting = MemoEditor.createFormatMenu($("#noteEditor"), memoEditor, { getImages: () => editImages, documentKey: () => currentMemo?.id || null, getSourceDocumentId: () => inFile() ? null : currentMemo?.id, getMaterialIds: () => materialIds, setMaterialIds: (ids) => {
      if (inFile() || !currentMemo || saving || reading) return false;
      if (!editing) startEditing();
      if (!editing) return false;
      materialIds = MemoCore.materialIds(ids, currentMemo.id);
      dirty = true;
      draftRevision++;
      syncNativeState();
      setNoteSaveStatus("unsaved");
      scheduleDraft();
      return true;
    }, getDocument: () => editing ? MemoEditor.imageDocument(memoEditor, editImages) : { html: currentMemo.html || MemoEditor.plainHTML(currentMemo.content), images: currentMemo.images, title: longDocumentTitle() }, onMarkdown: (parsed) => {
      editImages = parsed.images;
      memoEditor.insertHTML(parsed.html);
      renderEditImages();
    }, enabled: () => (editing || inFile()) && (!saving || autoSaving) && !reading, outlineEditor, searchEditor, onRename: () => {
      if (saving && !autoSaving || reading) return null;
      startEditing();
      return memoEditor;
    }, beforeOpenWriting: leaveWriting, navigationEnabled: () => longMode && (!saving || autoSaving) && !reading, onClipboard: (action) => window.memoNote.editClipboard(action), onFormat: () => {
      if (inFile()) return;
      $("#noteCharCount").textContent = String(memoEditor.getDisplayText().length);
    }, onCopyAs: (action) => window.memoNote.writeClipboard(action), onReadClipboardText: () => window.memoNote.readClipboardText() });
    const finishEditing = document.createElement("button");
    finishEditing.id = "finishNoteEditing";
    finishEditing.type = "button";
    finishEditing.hidden = true;
    const readingToggle = document.createElement("button");
    readingToggle.id = "writingReadEdit";
    readingToggle.type = "button";
    readingToggle.onclick = () => {
      if (editing) finishEditing.click();
      else startEditing();
    };
    $("#noteWritingMode").before(readingToggle);
    $("#closeNote").before(finishEditing);
    function expandWriting() {
      if (!currentMemo || currentMemo.deleted || reading || saving) return;
      promote = !MemoCore.isDocument(currentMemo);
      if (!editing) {
        startEditing();
        memoEditor.focusEnd();
      }
      updateWritingMode();
      if (promote) {
        dirty = true;
        draftRevision++;
        syncNativeState();
      }
      scheduleDraft();
    }
    MemoEditor.installWritingWindowControls(window.memoNote, {
      available: () => currentMemo && !currentMemo.deleted && !promote && !MemoCore.isDocument(currentMemo),
      run: expandWriting
    });
    const writingMenu = $(".writing-window-tools"), documentMeta = document.createElement("div");
    documentMeta.className = "writing-document-meta";
    documentMeta.hidden = true;
    documentMeta.setAttribute("aria-label", "\u6587\u7A3F\u65F6\u95F4");
    const dateRows = [["\u521B\u5EFA\u4E8E", "created"], ["\u6700\u540E\u4FEE\u6539", "updated"]].map(([label, key]) => {
      const row = document.createElement("div"), caption = document.createElement("span"), time = document.createElement("time");
      caption.textContent = label;
      time.dataset.documentTime = key;
      row.append(caption, time);
      documentMeta.append(row);
      return { row, time, key };
    });
    writingMenu?.querySelector(":scope > div")?.append(documentMeta);
    function syncDocumentMeta() {
      documentMeta.hidden = !currentMemo || inFile() || !document.body.classList.contains("long-writing");
      for (const { row, time, key } of dateRows) {
        const value = currentMemo?.[key], formatted = absoluteNoteDate(value);
        row.hidden = !formatted;
        time.textContent = formatted;
        if (formatted) time.dateTime = value;
        else time.removeAttribute("datetime");
      }
    }
    writingMenu?.addEventListener("toggle", () => {
      if (writingMenu.open) syncDocumentMeta();
    });
    const fontZoom = MemoEditor.createFontZoom();
    MemoEditor.installReadingSettings(fontZoom);
    document.addEventListener("keydown", (event) => {
      if (!memoEditor.isComposing()) fontZoom.handle(event);
    }, true);
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => document.body.classList.toggle("dark", activeTheme === "dark" || activeTheme === "system" && systemTheme.matches);
    systemTheme.addEventListener("change", () => {
      if (activeTheme === "system") applyTheme();
    });
    async function open(id) {
      try {
        if (longMode && !await leaveWriting()) return;
        await window.memoNote.open(id);
      } catch (error) {
        $("#noteWindowStatus").textContent = error.message;
      }
    }
    async function load() {
      const revision = ++loadRevision;
      try {
        const info = await window.memoNote.read();
        if (revision !== loadRevision) return;
        activeTheme = info.theme;
        applyTheme();
        window.MemoAccent?.apply(info.display?.accentTheme);
        if (inFile()) return;
        floating = info.floating;
        applyDisplayPreferences(info.display);
        fontZoom.setBase(MemoCore.displayPreferences(info.display).fontSize);
        document.dispatchEvent(new Event("writing-preferences-applied"));
        $("#floatNote").setAttribute("aria-pressed", String(floating));
        $("#floatNote").title = floating ? "\u53D6\u6D88\u7A97\u53E3\u7F6E\u9876" : "\u7A97\u53E3\u7F6E\u9876";
        $("#floatNote").setAttribute("aria-label", $("#floatNote").title);
        if (editing) {
          if (info.expand && !saving && !reading) {
            promote = !MemoCore.isDocument(currentMemo);
            longMode = await window.memoNote.writingMode(true);
            updateWritingMode();
            memoEditor.focus();
            if (promote) {
              dirty = true;
              draftRevision++;
              syncNativeState();
            }
            scheduleDraft();
          }
          return;
        }
        const opening = lastOpenedId !== info.memo?.id;
        if (opening) classificationNotice.hidden = true;
        lastOpenedId = info.memo?.id;
        const previousPosition = currentMemo?.id === info.memo?.id && longMode ? captureWritingPosition(noteScroller, $("#noteContent")) : null;
        $("#noteImages").replaceChildren();
        $("#noteAnnotations").replaceChildren();
        if (!info.memo) {
          $("#editNoteHere").hidden = true;
          $("#noteDate").textContent = "";
          $("#noteContent").textContent = "\u8FD9\u6761\u7B14\u8BB0\u6682\u4E0D\u53EF\u7528\u3002";
          $("#noteWindowStatus").textContent = "";
          $("#editNote").disabled = true;
          return;
        }
        if (editing) return;
        const m = MemoCore.validate({ memos: [info.memo] }).memos[0];
        currentMemo = m;
        materialIds = [...m.materialIds || []];
        $("#editNoteHere").hidden = editing;
        $("#noteDate").textContent = absoluteNoteDate(m.created);
        $("#noteWindowTitle").textContent = "";
        $("#noteDate").dateTime = m.created;
        document.title = "Fomo \xB7 " + absoluteNoteDate(m.created);
        const html = MemoEditor.prepareImages(m.html || MemoEditor.plainHTML(m.content), m.images);
        $("#noteContent").innerHTML = MemoMarkup.rich({ ...m, html }, { images: true });
        $("#noteContent").querySelectorAll("img[data-image-index]").forEach((image) => {
          const index = Number(image.dataset.imageIndex), src = m.images[index];
          if (!src) {
            image.remove();
            return;
          }
          image.src = src;
          if (!image.alt) image.alt = "";
          image.className = "note-inline-image";
        });
        compactReferences($("#noteContent"), info.links);
        MemoEditor.renderReadingStructures($("#noteContent"));
        document.querySelector(".note-origin")?.remove();
        const origin = document.createElement("span");
        origin.className = "note-origin";
        origin.textContent = sourceLabel(m);
        $("#noteDate").after(origin);
        if (m.audio) {
          const audio = document.createElement("audio");
          audio.controls = true;
          audio.preload = "metadata";
          audio.src = m.audio;
          audio.setAttribute("aria-label", "\u7B14\u8BB0\u8BED\u97F3");
          $("#noteImages").append(audio);
        }
        if (m.video) {
          const video = document.createElement("video");
          video.controls = true;
          video.preload = "metadata";
          video.src = m.video;
          video.setAttribute("aria-label", "\u7B14\u8BB0\u89C6\u9891");
          $("#noteImages").append(video);
        }
        const groups = relationGroups(info.links);
        for (const [key, label] of [["annotations", "\u6279\u6CE8"], ["outgoing", "\u5F15\u7528\u7684\u7B14\u8BB0"], ["incoming", "\u5F15\u7528\u6B64\u7B14\u8BB0"]]) {
          if (key === "annotations") continue;
          const rows = key === "incoming" ? [...new Map([...groups.annotations, ...groups.incoming].map((n) => [n.id, n])).values()] : groups[key];
          if (!rows.length) continue;
          const root = referenceGroup($("#noteAnnotations"), label + " " + rows.length, key !== "annotations" && info.display?.collapseReferences);
          const heading = document.createElement("h3");
          heading.textContent = label + " " + rows.length;
          root.append(heading);
          for (const item of rows) {
            const b = document.createElement("button");
            b.className = "related-choice";
            b.textContent = (item.content.trim().replace(/\s+/g, " ").slice(0, 160) || "\u56FE\u7247\u7B14\u8BB0") + (item.deleted ? " \xB7 \u5728\u56DE\u6536\u7AD9\u4E2D" : "");
            b.disabled = !!item.missing;
            b.onclick = () => open(item.id);
            root.append(b);
          }
        }
        $("#editNote").disabled = m.deleted;
        $("#noteWindowStatus").textContent = m.deleted ? "\u539F\u7B14\u8BB0\u5728\u56DE\u6536\u7AD9\u4E2D\uFF0C\u53EF\u56DE\u4E3B\u7A97\u53E3\u6062\u590D\u3002" : info.draftError ? "\u6062\u590D\u8349\u7A3F\u8BFB\u53D6\u5931\u8D25\uFF0C\u539F\u6587\u4EF6\u5DF2\u4FDD\u7559\uFF1A" + info.draftError : "";
        const candidate = readingViews[m.id];
        const remembered = candidate && Number.isInteger(candidate.index) && Number.isFinite(candidate.offset) && Number.isFinite(candidate.scrollTop) ? candidate : null;
        if (!longMode && (info.expand || opening && (MemoCore.isDocument(m) || remembered?.longMode))) {
          longMode = await window.memoNote.writingMode(true);
          updateWritingMode();
        }
        if (longMode) updateWritingMode();
        const readingPosition = previousPosition || remembered;
        if (longMode && readingPosition && !info.draft) {
          restoreWritingPosition(noteScroller, $("#noteContent"), readingPosition);
          const restoredTop = noteScroller.scrollTop;
          for (const image of $("#noteContent").querySelectorAll("img")) {
            image.addEventListener("load", () => {
              if (revision === loadRevision && !editing && Math.abs(noteScroller.scrollTop - restoredTop) <= 2) restoreWritingPosition(noteScroller, $("#noteContent"), readingPosition);
            }, { once: true });
          }
        }
        if (info.draft && !m.deleted) {
          const recovered = info.draft;
          transferredRefs = recovered.references;
          promote = !MemoCore.isDocument(m) && (info.expand || !!recovered.promote);
          if (!promote && !info.expand && !transferredRefs && recovered.content === m.content && recovered.html === (m.html || "") && JSON.stringify(recovered.images) === JSON.stringify(m.images) && JSON.stringify(recovered.materialIds ?? m.materialIds ?? []) === JSON.stringify(m.materialIds || [])) {
            await window.memoNote.discardDraft(recovered);
            if (longMode) startEditing();
            return;
          }
          currentMemo = recovered.base;
          materialIds = [...recovered.materialIds ?? currentMemo.materialIds ?? []];
          lastDraft = recovered;
          draftReady = false;
          editImages = [...recovered.images];
          showEditing(true);
          memoEditor.setHTML(MemoEditor.prepareImages(recovered.html || MemoEditor.plainHTML(recovered.content), editImages));
          memoEditor.restoreEdit(recovered.edit);
          memoEditor.restoreSelection(recovered.selection);
          memoEditor.focus();
          dirty = true;
          syncNativeState();
          if (recovered.longMode && !longMode) {
            longMode = await window.memoNote.writingMode(true);
            updateWritingMode();
          }
          $("#noteWindowStatus").textContent = JSON.stringify(recovered.base) === JSON.stringify(m) ? "\u5DF2\u6062\u590D\u672A\u63D0\u4EA4\u7684\u4FEE\u6539" : "\u5DF2\u6062\u590D\u672A\u63D0\u4EA4\u7684\u4FEE\u6539\uFF1B\u539F\u7B14\u8BB0\u5DF2\u66F4\u65B0\uFF0C\u63D0\u4EA4\u65F6\u5C06\u68C0\u67E5\u51B2\u7A81";
          $("#noteEditor").writingViewport.restoreDraft(recovered);
          draftReady = true;
          autoBlocked = JSON.stringify(recovered.base) !== JSON.stringify(m);
          setNoteSaveStatus(autoBlocked ? "conflict" : "saved");
          if (autoBlocked) saveFailure.show(Error("\u539F\u7B14\u8BB0\u5DF2\u5728\u5176\u4ED6\u7A97\u53E3\u4FEE\u6539\uFF0C\u6062\u590D\u8349\u7A3F\u5DF2\u4FDD\u7559"));
        } else if (info.expand && !m.deleted && !info.draftError) {
          expandWriting();
        } else if (longMode && !m.deleted && !info.draftError) {
          startEditing();
          if (remembered?.selection && remembered.updated === m.updated) {
            memoEditor.restoreSelection(remembered.selection);
            restoreWritingPosition(noteScroller, $("#noteEditor .ProseMirror"), remembered);
          }
        }
      } catch (error) {
        if (revision === loadRevision) $("#noteWindowStatus").textContent = "\u65E0\u6CD5\u8BFB\u53D6\uFF1A" + error.message;
      }
    }
    function showEditing(on) {
      memoEditor.setEditable(on && !saving && !reading);
      readingSearch.setSearch("");
      memoEditor.setSearch("");
      editing = on;
      if (!on) {
        promote = false;
        transferredRefs = void 0;
      }
      syncReadEdit();
      finishEditing.hidden = true;
      if (!on) {
        dirty = false;
        draftReady = false;
        clearTimeout(draftTimer);
        clearTimeout(autoTimer);
      }
      syncNativeState();
      $("#editNoteHere").hidden = on || !currentMemo;
      $("#noteContent").hidden = on;
      $("#noteImages").hidden = on;
      $("#noteAnnotations").hidden = on;
      $("#noteEditor").hidden = !on;
      $("#noteEditImages").hidden = !on;
      $("#noteFormatBar").hidden = !on;
      $("#editNote").hidden = on;
      document.body.classList.toggle("note-editing", on);
      placeSaveActions();
      $("#noteEditor").dispatchEvent(new Event("writing-document-change"));
      if (on) $("#noteCharCount").textContent = String(memoEditor.getDisplayText().length);
      else setNoteSaveStatus("");
    }
    function textblockPosition(event, content) {
      const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
      if (!range || !content?.contains(range.startContainer)) return null;
      const element = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
      const selector = "p,h1,h2,h3,h4,h5,h6,pre,li:not(:has(p,h1,h2,h3,h4,h5,h6,pre))", block = element?.closest(selector);
      if (!block || !content.contains(block)) return null;
      const blocks = [...content.querySelectorAll(selector)].filter((node) => !node.closest(".annotation-parent")), index = blocks.indexOf(block);
      if (index < 0) return null;
      const selected = document.createRange();
      selected.selectNodeContents(block);
      selected.setEnd(range.startContainer, range.startOffset);
      const fragment = selected.cloneContents();
      fragment.querySelectorAll("a[data-memo-id]").forEach((link) => link.textContent = "fomo://note/" + link.dataset.memoId);
      return { index, offset: fragment.textContent.length };
    }
    let retainedEdit = null;
    function startEditing(position = null) {
      if (inFile()) return;
      if (!currentMemo || currentMemo.deleted || !memoEditor) return;
      if (editing || saving) return;
      const explicitPosition = !!position;
      const anchor = longMode ? captureWritingPosition(noteScroller, $("#noteContent")) : null;
      if (!position && anchor?.block) {
        const selector = "p,h1,h2,h3,h4,h5,h6,pre,li:not(:has(p,h1,h2,h3,h4,h5,h6,pre))";
        const block = anchor.block.matches(selector) ? anchor.block : anchor.block.querySelector(selector);
        const index = [...$("#noteContent").querySelectorAll(selector)].filter((node) => !node.closest(".annotation-parent")).indexOf(block);
        if (index >= 0) position = { index, offset: 0 };
      }
      let sourceLine = 0;
      if (position && currentMemo.annotationOf) {
        const normalized = window.MemoMarkup.referenceBody(currentMemo);
        if (normalized.content !== currentMemo.content) {
          if (!currentMemo.html) sourceLine = 1;
          else {
            const template = document.createElement("template");
            template.innerHTML = window.MemoMarkup.clean(currentMemo.html);
            const first = template.content.firstElementChild;
            if (first?.matches("p,div")) {
              const clone = first.cloneNode(true);
              clone.querySelectorAll("a[data-memo-id]").forEach((link) => link.remove());
              const text = clone.textContent.trim(), token = text.replace(/^关联自：\s*/, "");
              if (/^关联自：\s*$/.test(text) || text.startsWith("\u5173\u8054\u81EA\uFF1A") && MemoCore.memoIdFromToken(token) === currentMemo.annotationOf) sourceLine = 1;
            }
          }
        }
      }
      draftReady = false;
      editRevision++;
      editImages = [...currentMemo.images];
      memoEditor.setEditable(true);
      showEditing(true);
      renderEditImages();
      const resume = retainedEdit && retainedEdit.id === currentMemo.id && retainedEdit.html === (currentMemo.html || "");
      if (!resume) memoEditor.setHTML(MemoEditor.prepareImages(currentMemo.html || MemoEditor.plainHTML(currentMemo.content), editImages));
      dirty = false;
      autoBlocked = false;
      draftReady = true;
      setNoteSaveStatus("");
      syncNativeState();
      memoEditor.focusTextBlock((position?.index ?? 0) + sourceLine, position?.offset ?? 0);
      if (resume && !explicitPosition) memoEditor.restoreSelection(retainedEdit.selection);
      if (anchor) restoreWritingPosition(noteScroller, $("#noteEditor").querySelector(".ProseMirror") || $("#noteEditor"), anchor);
    }
    const noteScroller = $(".note-window-content");
    let readingViews = {};
    try {
      const value = JSON.parse(localStorage.getItem("fomo-writing-views") || "{}");
      if (value && typeof value === "object" && !Array.isArray(value)) readingViews = value;
    } catch {
    }
    function rememberReadingView() {
      if (!longMode || !currentMemo) return;
      const { index, offset, scrollTop } = captureWritingPosition(noteScroller, editing ? $("#noteEditor .ProseMirror") : $("#noteContent"));
      delete readingViews[currentMemo.id];
      readingViews[currentMemo.id] = { index, offset, scrollTop, longMode: true, ...editing ? { selection: memoEditor.getSelection(), updated: currentMemo.updated } : {} };
      const ids = Object.keys(readingViews);
      for (const id of ids.slice(0, Math.max(0, ids.length - 100))) delete readingViews[id];
      try {
        localStorage.setItem("fomo-writing-views", JSON.stringify(readingViews));
      } catch {
      }
    }
    window.addEventListener("beforeunload", rememberReadingView);
    let readingViewTimer;
    noteScroller.addEventListener("scroll", () => {
      clearTimeout(readingViewTimer);
      readingViewTimer = setTimeout(rememberReadingView, 180);
    }, { passive: true });
    async function returnToReading(scrollTop) {
      const anchor = longMode ? captureWritingPosition(noteScroller, $("#noteEditor").querySelector(".ProseMirror") || $("#noteEditor")) : null;
      retainedEdit = currentMemo && MemoEditor.imageDocument(memoEditor, editImages).html === (currentMemo.html || "") ? { id: currentMemo.id, html: currentMemo.html || "", selection: memoEditor.getSelection() } : null;
      showEditing(false);
      currentMemo = null;
      await load();
      if (editing || !currentMemo) return;
      updateWritingMode();
      if (anchor) restoreWritingPosition(noteScroller, $("#noteContent"), anchor);
      else noteScroller.scrollTop = scrollTop;
      $("#noteEditor").dispatchEvent(new Event("writing-document-change"));
      $("#noteWritingMode").focus({ preventScroll: true });
    }
    const saveFailure = MemoEditor.createSaveFailure($("#noteWindowStatus"), {
      retry: () => saveEditing({ keepEditing: true }),
      copy: async () => {
        await flushDraft();
        const document2 = MemoEditor.imageDocument(memoEditor, editImages);
        const result = await window.memoNote.save({ content: memoEditor.getText(), html: document2.html, images: document2.images, base: currentMemo, draft: lastDraft, materialIds, asCopy: true });
        $("#noteWindowStatus").textContent = "\u5DF2\u4FDD\u7559\u4E3A\u65B0\u6587\u7A3F\uFF0C\u539F\u6062\u590D\u8349\u7A3F\u4ECD\u4FDD\u7559";
        saveFailure.hide();
        await window.memoNote.openWriting("note", result.memo.id, true);
      },
      view: async () => {
        await flushDraft();
        const info = await window.memoNote.read();
        const dialog = document.createElement("dialog");
        dialog.className = "writing-link-dialog";
        dialog.setAttribute("aria-label", "\u5DF2\u4FDD\u5B58\u7248\u672C");
        const body = document.createElement("pre");
        body.style.whiteSpace = "pre-wrap";
        body.textContent = info.memo?.content || "\u539F\u6587\u7A3F\u5DF2\u4E0D\u53EF\u7528";
        const close = document.createElement("button");
        close.textContent = "\u8FD4\u56DE\u7F16\u8F91";
        close.onclick = () => dialog.close();
        dialog.append(body, close);
        dialog.onclose = () => dialog.remove();
        document.body.append(dialog);
        dialog.showModal();
      }
    });
    const classificationNotice = $("#classificationNotice"), undoClassification = $("#undoClassification");
    let noticeTimer;
    function showClassification(message, undoable) {
      clearTimeout(noticeTimer);
      classificationNotice.hidden = false;
      classificationNotice.querySelector("span").textContent = message;
      undoClassification.hidden = !undoable;
      noticeTimer = setTimeout(() => {
        classificationNotice.hidden = true;
      }, undoable ? 15e3 : 3500);
    }
    undoClassification.onclick = async () => {
      if (saving || reading || inFile() || !currentMemo || memoEditor.isComposing()) return;
      clearTimeout(noticeTimer);
      saving = true;
      syncEditControls();
      memoEditor.setEditable(false);
      try {
        if (dirty) await flushDraft();
        const restored = await window.memoNote.undoPromotion();
        if (!restored) {
          classificationNotice.hidden = true;
          $("#noteWindowStatus").textContent = "\u6587\u7A3F\u5DF2\u53D8\u5316\uFF0C\u672A\u64A4\u9500\u5206\u7C7B\u3002\u53EF\u5728\u6587\u7A3F\u5217\u8868\u4E2D\u79FB\u56DE\u77ED\u7B14\u8BB0\u3002";
          return;
        }
        currentMemo = restored;
        materialIds = [...restored.materialIds || []];
        showClassification("\u5DF2\u79FB\u56DE\u77ED\u7B14\u8BB0\uFF0C\u6269\u5199\u5185\u5BB9\u5DF2\u4FDD\u7559", false);
        if (dirty) await flushDraft();
      } catch (error) {
        classificationNotice.hidden = true;
        $("#noteWindowStatus").textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, "");
      } finally {
        saving = false;
        syncEditControls();
        memoEditor.setEditable(editing);
        if (editing) memoEditor.focus();
        else $("#noteWritingMode").focus({ preventScroll: true });
      }
    };
    async function saveEditing({ keepEditing = false, auto = false } = {}) {
      if (inFile()) return;
      if (!memoEditor || !currentMemo || !editing || saving || reading) return;
      keepEditing = keepEditing || longMode;
      clearTimeout(autoTimer);
      if (!auto) autoBlocked = false;
      const version = draftRevision;
      const scrollTop = noteScroller.scrollTop;
      const content = memoEditor.getText(), document2 = MemoEditor.imageDocument(memoEditor, editImages), html = document2.html;
      if (!content.trim() && !document2.images.length && !currentMemo.audio && !currentMemo.video) {
        if (auto) {
          await flushDraft();
          setNoteSaveStatus("saved");
        } else $("#noteWindowStatus").textContent = "\u8FD9\u91CC\u8FD8\u6CA1\u6709\u5185\u5BB9\uFF0C\u5199\u4E0B\u4E00\u70B9\u518D\u4FDD\u5B58\u3002";
        return;
      }
      try {
        const moving = promote && !MemoCore.isDocument(currentMemo);
        saving = true;
        autoSaving = auto;
        saveFailure.hide();
        syncEditControls();
        if (!auto) memoEditor.setEditable(false);
        if (!auto) $("#noteWindowStatus").textContent = "\u6B63\u5728\u4FDD\u5B58\u2026";
        await flushDraft();
        if (auto && version !== draftRevision) return;
        const result = await window.memoNote.save({ content, html, images: document2.images, base: currentMemo, draft: lastDraft, promote, references: transferredRefs, materialIds: [...materialIds] });
        lastDraft = null;
        promote = false;
        transferredRefs = void 0;
        if (keepEditing) {
          currentMemo = result.memo;
          syncDocumentMeta();
          dirty = version !== draftRevision;
          syncNativeState();
          rememberReadingView();
        } else await returnToReading(scrollTop);
        if (moving) showClassification("\u5DF2\u79FB\u5165\u6587\u7A3F", true);
        else classificationNotice.hidden = true;
        $("#noteWindowStatus").textContent = result?.draftCleared === false ? "\u5DF2\u4FDD\u5B58\uFF1B\u6062\u590D\u8349\u7A3F\u6682\u672A\u6E05\u7406" : moving || longMode && keepEditing ? "" : "\u5DF2\u4FDD\u5B58";
        setNoteSaveStatus(moving ? "" : "committed");
        setTimeout(() => {
          if (!editing && $("#noteWindowStatus").textContent === "\u5DF2\u4FDD\u5B58") $("#noteWindowStatus").textContent = "";
        }, 1800);
      } catch (error) {
        autoBlocked = true;
        $("#noteWindowStatus").textContent = "\u4FDD\u5B58\u5931\u8D25\uFF1A" + error.message;
        setNoteSaveStatus(/原笔记已在其他窗口修改/.test(error.message) ? "conflict" : "saveError");
        saveFailure.show(error);
      } finally {
        saving = false;
        autoSaving = false;
        if (!auto) memoEditor.setEditable(editing);
        syncEditControls();
        if (dirty) {
          scheduleDraft();
        }
        if (keepEditing && !auto) memoEditor.focus();
      }
    }
    let confirmingDiscard = false;
    async function cancelEditing(confirmed = false) {
      if (saving || confirmingDiscard) return;
      if (dirty && confirmed !== true) {
        confirmingDiscard = true;
        try {
          if (!await MemoEditor.confirmDiscard()) {
            memoEditor.focus();
            return;
          }
        } finally {
          confirmingDiscard = false;
        }
      }
      const scrollTop = noteScroller.scrollTop;
      saving = true;
      memoEditor.setEditable(false);
      syncEditControls();
      clearTimeout(draftTimer);
      try {
        await draftWrites;
        if (lastDraft && !await window.memoNote.discardDraft(lastDraft)) throw Error("\u6062\u590D\u8349\u7A3F\u5DF2\u53D8\u5316");
        lastDraft = null;
        draftError = null;
        editRevision++;
        await returnToReading(scrollTop);
      } catch (error) {
        $("#noteWindowStatus").textContent = "\u672A\u80FD\u653E\u5F03\u4FEE\u6539\uFF1A" + error.message;
      } finally {
        saving = false;
        memoEditor.setEditable(editing);
        syncEditControls();
      }
    }
    $("#editNoteHere").onclick = () => startEditing();
    $("#noteContent").ondblclick = (event) => {
      const image = event.target.closest("img.note-inline-image");
      if (image) {
        event.preventDefault();
        event.stopPropagation();
        previewWritingImage(image.src, $("#noteContent"), image);
        return;
      }
      if (event.target.closest("a,button,input,textarea")) return;
      startEditing(textblockPosition(event, $("#noteContent")));
    };
    $("#noteContent").onclick = (event) => {
      const link = event.target.closest("a[data-memo-id]");
      if (link) {
        event.preventDefault();
        open(link.dataset.memoId);
      }
    };
    $("#floatNote").onclick = async () => {
      try {
        await window.memoNote.setFloating(!floating);
        await load();
      } catch (error) {
        $("#noteWindowStatus").textContent = error.message;
      }
    };
    let longMode = false;
    function placeSaveActions() {
      const actions = $("#noteSaveActions");
      if (longMode) {
        document.querySelector(".note-window-toolbar>div").insertBefore(actions, document.getElementById("noteWritingMode"));
        actions.hidden = true;
        formatting.hide();
      } else {
        $("#noteFormatBar").append(actions);
        actions.hidden = false;
      }
    }
    function longDocumentTitle() {
      return MemoCore.documentTitle(editing ? { headingText: memoEditor.getTitle(), content: memoEditor.getText() } : currentMemo || {});
    }
    function syncReadEdit() {
      const save = $("#saveNote");
      save.classList.toggle("save-as-document", editing && promote);
      save.title = promote ? "\u4FDD\u5B58\u4E3A\u6587\u7A3F" : MemoCore.isDocument(currentMemo) ? "\u4FDD\u5B58\u6587\u7A3F" : "\u4FDD\u5B58\u77ED\u7B14\u8BB0";
      save.setAttribute("aria-label", save.title);
      readingToggle.hidden = true;
      readingToggle.disabled = saving || reading || !!currentMemo?.deleted;
      readingToggle.title = editing ? "\u5B8C\u6210\u7F16\u8F91\u5E76\u9605\u8BFB" : "\u7F16\u8F91\u6587\u7A3F";
      readingToggle.setAttribute("aria-label", readingToggle.title);
      readingToggle.innerHTML = MemoEditor.writingHeaderIcon(editing ? "read" : "edit");
    }
    function updateWritingMode() {
      syncReadEdit();
      finishEditing.hidden = true;
      placeSaveActions();
      const button = $("#noteWritingMode");
      document.body.classList.toggle("long-writing", longMode);
      button.innerHTML = MemoEditor.writingHeaderIcon(longMode ? "compactWriting" : "expandWriting");
      button.title = longMode ? "\u5207\u6362\u7F16\u8F91\u5E03\u5C40\u4E3A\u77ED\u7B14\u8BB0\uFF0C\u5206\u7C7B\u4E0D\u53D8" : "\u5207\u6362\u7F16\u8F91\u5E03\u5C40\u4E3A\u957F\u6587\uFF0C\u5206\u7C7B\u4E0D\u53D8";
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-pressed", String(longMode));
      $("#noteWindowTitle").textContent = longMode ? longDocumentTitle() : "";
      syncDocumentMeta();
      setNoteSaveStatus(editing ? draftError ? "error" : dirty ? "unsaved" : "" : "");
    }
    $("#noteSaveStatus").onclick = () => {
      if (draftError) {
        setNoteSaveStatus("saving");
        queueDraft();
      } else void saveEditing({ keepEditing: true });
    };
    $("#noteWritingMode").onclick = async () => {
      const button = $("#noteWritingMode");
      if (autoPending) await autoPending;
      if (saving || reading) return;
      button.disabled = true;
      try {
        longMode = await window.memoNote.writingMode(!longMode);
        if (!longMode && currentMemo) {
          delete readingViews[currentMemo.id];
          try {
            localStorage.setItem("fomo-writing-views", JSON.stringify(readingViews));
          } catch {
          }
        }
        updateWritingMode();
        if (longMode && !editing) startEditing();
        if (editing) memoEditor.focus();
        scheduleDraft();
      } catch (error) {
        $("#noteWindowStatus").textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    $("#composeNote").onclick = () => window.memoNote.compose().catch((e) => $("#noteWindowStatus").textContent = e.message);
    $("#closeNote").onclick = requestClose;
    window.memoNote.onRequestClose(requestClose);
    document.querySelector(".note-window-content").addEventListener("scroll", scheduleDraft);
    window.addEventListener("blur", () => {
      if (!previewReloading && !saving) flushDraft().catch(() => {
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || document.querySelector("dialog[open]") || e.isComposing || e.keyCode === 229 || memoEditor.isComposing()) return;
      if (editing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveEditing({ keepEditing: true });
        return;
      }
      if (editing && (e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        saveEditing({ keepEditing: longMode });
        return;
      }
      if (editing && e.key === "Escape") {
        formatting.hide();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        $("#editNote").click();
      }
    });
    $("#editNote").onclick = async () => {
      try {
        await window.memoNote.edit();
      } catch (error) {
        $("#noteWindowStatus").textContent = error.message;
      }
    };
    finishEditing.onclick = () => {
      if (saving || reading || !editing) return;
      if (promote && dirty && !window.confirm("\u4FDD\u5B58\u4E3A\u6587\u7A3F\u5E76\u8FDB\u5165\u9605\u8BFB\uFF1F\u53D6\u6D88\u5C06\u7EE7\u7EED\u7F16\u8F91\u3002")) return;
      if (dirty) void saveEditing();
      else void returnToReading(noteScroller.scrollTop);
    };
    $("#saveNote").onclick = () => saveEditing({ keepEditing: longMode });
    $("#cancelNote").onclick = cancelEditing;
    $("#noteTag").onclick = () => memoEditor.insertText("#");
    $("#noteBold").setAttribute("aria-label", "\u6587\u5B57\u683C\u5F0F");
    $("#noteBold").title = "\u6587\u5B57\u683C\u5F0F";
    $("#noteBold").onclick = () => {
      const r = $("#noteBold").getBoundingClientRect();
      formatting.show(r.left, r.top - 130);
    };
    $("#noteList").onclick = () => memoEditor.command("list");
    $("#noteNumber").onclick = () => memoEditor.command("number");
    function syncNativeState() {
      window.memoNote.editState({ dirty: editing && (dirty || reading), saving: saving || reading }).catch(() => {
      });
    }
    function syncEditControls() {
      syncNativeState();
      syncReadEdit();
      undoClassification.disabled = saving || reading;
      $("#saveNote").disabled = saving || reading;
      $("#cancelNote").disabled = saving;
      $("#noteImage").disabled = saving || reading;
      $("#noteEditor").setAttribute("aria-busy", String(saving || reading));
      for (const id of ["noteTag", "noteBold", "noteList", "noteNumber"]) $("#" + id).disabled = saving && !autoSaving;
    }
    function renderEditImages() {
      const root = $("#noteEditImages");
      root.replaceChildren();
      root.hidden = !editing;
    }
    async function addImages(files) {
      if (!editing || saving || reading) return;
      const revision = editRevision, list = Array.from(files), status = $("#noteWindowStatus");
      if (list.reduce((n, f) => n + f.size, 0) > 32 * 1024 * 1024) {
        status.textContent = "\u5355\u6B21\u56FE\u7247\u603B\u5927\u5C0F\u8BF7\u4E0D\u8D85\u8FC7 32 MB";
        return;
      }
      reading = true;
      syncEditControls();
      renderEditImages();
      let added = 0, failed = 0;
      try {
        for (let i = 0; i < list.length; i++) {
          if (revision !== editRevision || !editing) break;
          const file = list[i];
          if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
            failed++;
            continue;
          }
          try {
            const src = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onprogress = (e) => {
                if (revision === editRevision && editing) status.textContent = "\u56FE\u7247\u8BFB\u53D6\u4E2D " + (i + 1) + "/" + list.length + (e.lengthComputable ? " \xB7 " + Math.round(e.loaded / e.total * 100) + "%" : "");
              };
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(Error("\u56FE\u7247\u8BFB\u53D6\u5931\u8D25"));
              reader.onabort = () => reject(Error("\u56FE\u7247\u8BFB\u53D6\u5DF2\u53D6\u6D88"));
              reader.readAsDataURL(file);
            });
            if (revision !== editRevision || !editing) break;
            const decoded = new Image();
            decoded.src = src;
            await decoded.decode();
            if (revision !== editRevision || !editing) break;
            editImages.push(src);
            memoEditor.insertImage(editImages.length - 1);
            dirty = true;
            syncNativeState();
            added++;
          } catch {
            failed++;
          }
        }
        if (revision === editRevision && editing) status.textContent = failed ? "\u5DF2\u6DFB\u52A0 " + added + " \u5F20\uFF0C" + failed + " \u5F20\u672A\u6DFB\u52A0\uFF08\u683C\u5F0F\u3001\u5927\u5C0F\u6216\u8BFB\u53D6\u5931\u8D25\uFF09\uFF1B\u539F\u5185\u5BB9\u4FDD\u7559\u3002" : "";
      } finally {
        reading = false;
        syncEditControls();
        renderEditImages();
      }
    }
    $("#noteImage").onclick = () => $("#noteImageInput").click();
    $("#noteImageInput").onchange = (event) => {
      addImages(event.target.files);
      event.target.value = "";
    };
    window.memoNote.onWritingSwitch?.(() => {
      rememberReadingView();
      showEditing(false);
      retainedEdit = null;
      currentMemo = null;
      lastDraft = null;
      draftError = null;
      draftReady = false;
      saveFailure.hide();
      void load();
    });
    window.memoNote.onChange(load);
    load();
    const reloadPreview = async () => {
      if (previewReloading) return;
      if ($("#noteEditor").writingFiles && !await $("#noteEditor").writingFiles.leave()) return;
      if (saving || reading || editing && !draftReady || memoEditor.isComposing()) {
        setTimeout(reloadPreview, 300);
        return;
      }
      previewReloading = true;
      if (editing) memoEditor.setEditable(false);
      try {
        if (editing) {
          queueDraft();
          await draftWrites;
          if (draftError) throw draftError;
        }
        location.reload();
      } catch (error) {
        previewReloading = false;
        memoEditor.setEditable(true);
        $("#noteWindowStatus").textContent = "\u9884\u89C8\u5237\u65B0\u524D\u4FDD\u5B58\u8349\u7A3F\u5931\u8D25\uFF1A" + error.message;
      }
    };
    window.memoNote.onPreviewReload?.(reloadPreview);
  })();
})();
