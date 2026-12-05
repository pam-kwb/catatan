/******************************************************************
 * PROJECT      : JKS - Jimmy Knowledge System (Frontend)
 * MODULE       : EDITOR
 * FILE         : assets/js/editor.js
 * VERSION      : 0.4.0
 * AUTHOR       : Jimmy
 * CREATED      : 2026-11-24
 * LAST UPDATE  : 2026-12-02
 *
 * DESCRIPTION
 * ----------------------------------------------------------------
 * Editor teks kaya tanpa pustaka luar (contenteditable). Isi dokumen
 * disimpan sebagai JSON berbentuk ProseMirror/Tiptap:
 *   {type:"doc", content:[paragraph, heading, bulletList, ...]}
 * sesuai format yang diharapkan backend. Juga menyediakan render
 * baca-saja dari JSON yang sama.
 *
 * VERSION HISTORY
 * ----------------------------------------------------------------
 * 0.1.0 - Rangka awal.
 * 0.4.0 - Editor sungguhan: bilah alat, konversi JSON <-> DOM,
 *         tempel sebagai teks biasa, render mode baca.
 *
 * DEPENDENCIES
 * ----------------------------------------------------------------
 * Required
 * - config.js
 * - ui.js
 * Used By
 * - dokumen-detail.html
 ******************************************************************/

(function (root) {
  "use strict";

  const JKS = root.JKS = root.JKS || {};

  // ============================================================
  // 1. KONSTANTA
  // ============================================================
  const MARK_TAGS = {
    STRONG: "bold", B: "bold",
    EM: "italic", I: "italic",
    U: "underline",
    S: "strike", STRIKE: "strike", DEL: "strike",
    CODE: "code"
  };
  const INLINE_TAGS = ["STRONG", "B", "EM", "I", "U", "S", "STRIKE", "DEL", "CODE", "A", "SPAN", "BR", "FONT", "SUB", "SUP", "MARK", "SMALL", "ABBR"];
  const MARK_ORDER = ["link", "bold", "italic", "underline", "strike", "code"];
  const SAFE_LINK = /^(https?:|mailto:)/i;

  // ============================================================
  // 2. JSON -> DOM
  // ============================================================
  function node(tag, parent) {
    const created = document.createElement(tag);
    if (parent) { parent.appendChild(created); }
    return created;
  }

  function wrapMarks(textNode, marks) {
    let current = textNode;
    const sorted = (marks || []).slice().sort(function (a, b) {
      return MARK_ORDER.indexOf(b.type) - MARK_ORDER.indexOf(a.type);
    });

    sorted.forEach(function (mark) {
      let wrapper = null;
      if (mark.type === "bold") { wrapper = document.createElement("strong"); }
      else if (mark.type === "italic") { wrapper = document.createElement("em"); }
      else if (mark.type === "underline") { wrapper = document.createElement("u"); }
      else if (mark.type === "strike") { wrapper = document.createElement("s"); }
      else if (mark.type === "code") { wrapper = document.createElement("code"); }
      else if (mark.type === "link" && mark.attrs && SAFE_LINK.test(String(mark.attrs.href || ""))) {
        wrapper = document.createElement("a");
        wrapper.setAttribute("href", mark.attrs.href);
        wrapper.setAttribute("target", "_blank");
        wrapper.setAttribute("rel", "noopener noreferrer");
      }
      if (wrapper) { wrapper.appendChild(current); current = wrapper; }
    });

    return current;
  }

  function renderInline(items, parent) {
    (items || []).forEach(function (item) {
      if (!item) { return; }
      if (item.type === "hardBreak") { parent.appendChild(document.createElement("br")); }
      else if (item.type === "text" && typeof item.text === "string" && item.text !== "") {
        parent.appendChild(wrapMarks(document.createTextNode(item.text), item.marks));
      }
    });
  }

  function renderBlock(block, parent) {
    if (!block || typeof block !== "object") { return; }

    const kids = Array.isArray(block.content) ? block.content : [];
    let out = null;

    switch (block.type) {
      case "paragraph":
        out = node("p", parent);
        renderInline(kids, out);
        if (!out.firstChild) { out.appendChild(document.createElement("br")); }
        break;
      case "heading": {
        const level = Math.min(4, Math.max(1, Number(block.attrs && block.attrs.level) || 2));
        out = node("h" + level, parent);
        renderInline(kids, out);
        if (!out.firstChild) { out.appendChild(document.createElement("br")); }
        break;
      }
      case "bulletList":
      case "orderedList":
        out = node(block.type === "bulletList" ? "ul" : "ol", parent);
        kids.forEach(function (child) { renderBlock(child, out); });
        break;
      case "listItem":
        out = node("li", parent);
        kids.forEach(function (child) { renderBlock(child, out); });
        if (!out.firstChild) { out.appendChild(document.createElement("br")); }
        break;
      case "blockquote":
        out = node("blockquote", parent);
        kids.forEach(function (child) { renderBlock(child, out); });
        break;
      case "codeBlock": {
        out = node("pre", parent);
        const code = node("code", out);
        code.textContent = kids.map(function (k) { return k && k.text ? k.text : ""; }).join("");
        if (!code.textContent) { code.appendChild(document.createElement("br")); }
        break;
      }
      case "horizontalRule":
        node("hr", parent);
        break;
      default:
        // Jenis tidak dikenal: tampilkan teksnya saja agar tidak hilang.
        out = node("p", parent);
        renderInline(kids.filter(function (k) { return k && k.type === "text"; }), out);
        if (!out.firstChild) { parent.removeChild(out); }
    }
  }

  function renderDoc(json, container) {
    container.textContent = "";
    const blocks = json && Array.isArray(json.content) ? json.content : [];
    blocks.forEach(function (block) { renderBlock(block, container); });
    if (!container.firstChild) { renderBlock({ type: "paragraph" }, container); }
  }

  // ============================================================
  // 3. DOM -> JSON
  // ============================================================
  function sameMarks(a, b) { return JSON.stringify(a || []) === JSON.stringify(b || []); }

  function pushText(list, text, marks) {
    const clean = String(text).replace(/\u00a0/g, " ").replace(/\u200b/g, "");
    if (clean === "") { return; }
    const last = list[list.length - 1];
    if (last && last.type === "text" && sameMarks(last.marks, marks)) { last.text += clean; return; }
    const item = { type: "text", text: clean };
    if (marks.length) { item.marks = marks.map(function (m) { return Object.assign({}, m); }); }
    list.push(item);
  }

  function parseInline(domNode, marks, list) {
    if (domNode.nodeType === 3) { pushText(list, domNode.nodeValue, marks); return; }
    if (domNode.nodeType !== 1) { return; }

    const tag = domNode.tagName;

    if (tag === "BR") { list.push({ type: "hardBreak" }); return; }

    let next = marks;
    if (MARK_TAGS[tag] && !marks.some(function (m) { return m.type === MARK_TAGS[tag]; })) {
      next = marks.concat([{ type: MARK_TAGS[tag] }]);
    } else if (tag === "A") {
      const href = domNode.getAttribute("href") || "";
      if (SAFE_LINK.test(href)) { next = marks.concat([{ type: "link", attrs: { href: href } }]); }
    } else if (domNode.style && (domNode.style.fontWeight === "bold" || Number(domNode.style.fontWeight) >= 600)) {
      next = marks.concat([{ type: "bold" }]);
    } else if (domNode.style && domNode.style.fontStyle === "italic") {
      next = marks.concat([{ type: "italic" }]);
    }

    Array.prototype.forEach.call(domNode.childNodes, function (child) { parseInline(child, next, list); });
  }

  function trimBreaks(list) {
    while (list.length && list[list.length - 1].type === "hardBreak") { list.pop(); }
    return list;
  }

  function parseBlocks(parent, out) {
    let inline = [];

    function flush() {
      const content = trimBreaks(inline);
      if (content.length) { out.push({ type: "paragraph", content: content }); }
      inline = [];
    }

    Array.prototype.forEach.call(parent.childNodes, function (child) {
      if (child.nodeType === 3) { parseInline(child, [], inline); return; }
      if (child.nodeType !== 1) { return; }

      const tag = child.tagName;

      if (INLINE_TAGS.indexOf(tag) !== -1) { parseInline(child, [], inline); return; }

      flush();

      if (tag === "P" || tag === "DIV") {
        const hasBlock = Array.prototype.some.call(child.children, function (c) { return INLINE_TAGS.indexOf(c.tagName) === -1; });
        if (hasBlock) { parseBlocks(child, out); return; }
        const list = [];
        Array.prototype.forEach.call(child.childNodes, function (c) { parseInline(c, [], list); });
        const content = trimBreaks(list);
        out.push(content.length ? { type: "paragraph", content: content } : { type: "paragraph" });
      } else if (/^H[1-6]$/.test(tag)) {
        const list = [];
        Array.prototype.forEach.call(child.childNodes, function (c) { parseInline(c, [], list); });
        const level = Math.min(4, Number(tag.charAt(1)));
        const item = { type: "heading", attrs: { level: level } };
        const content = trimBreaks(list);
        if (content.length) { item.content = content; }
        out.push(item);
      } else if (tag === "UL" || tag === "OL") {
        const items = [];
        Array.prototype.forEach.call(child.children, function (li) {
          if (li.tagName !== "LI") { return; }
          const blocks = [];
          parseBlocks(li, blocks);
          items.push({ type: "listItem", content: blocks.length ? blocks : [{ type: "paragraph" }] });
        });
        if (items.length) { out.push({ type: tag === "UL" ? "bulletList" : "orderedList", content: items }); }
      } else if (tag === "BLOCKQUOTE") {
        const blocks = [];
        parseBlocks(child, blocks);
        out.push({ type: "blockquote", content: blocks.length ? blocks : [{ type: "paragraph" }] });
      } else if (tag === "PRE") {
        const text = (child.textContent || "").replace(/\u00a0/g, " ").replace(/\n$/, "");
        out.push(text ? { type: "codeBlock", content: [{ type: "text", text: text }] } : { type: "codeBlock" });
      } else if (tag === "HR") {
        out.push({ type: "horizontalRule" });
      } else {
        parseBlocks(child, out);
      }
    });

    flush();
  }

  function domToJson(container) {
    const blocks = [];
    parseBlocks(container, blocks);
    return { type: "doc", content: blocks.length ? blocks : [{ type: "paragraph" }] };
  }

  function jsonToText(json) {
    const parts = [];
    (function walk(item) {
      if (!item) { return; }
      if (item.type === "text") { parts.push(item.text || ""); return; }
      if (item.type === "hardBreak") { parts.push("\n"); return; }
      (item.content || []).forEach(walk);
      if (["paragraph", "heading", "listItem", "codeBlock", "blockquote"].indexOf(item.type) !== -1) { parts.push("\n"); }
    })(json);
    return parts.join("").trim();
  }

  // ============================================================
  // 4. EDITOR
  // ============================================================
  const TOOLS = [
    { label: "B", title: "Tebal (Ctrl+B)", cmd: "bold", cls: "tb-bold" },
    { label: "I", title: "Miring (Ctrl+I)", cmd: "italic", cls: "tb-italic" },
    { label: "U", title: "Garis bawah (Ctrl+U)", cmd: "underline", cls: "tb-underline" },
    { label: "S", title: "Coret", cmd: "strikeThrough", cls: "tb-strike" },
    { sep: true },
    { label: "H2", title: "Judul besar", block: "h2" },
    { label: "H3", title: "Judul kecil", block: "h3" },
    { sep: true },
    { label: "\u2022 Daftar", title: "Daftar poin", cmd: "insertUnorderedList" },
    { label: "1. Daftar", title: "Daftar bernomor", cmd: "insertOrderedList" },
    { label: "\u275D", title: "Kutipan", block: "blockquote" },
    { label: "</>", title: "Blok kode", block: "pre" },
    { sep: true },
    { label: "Tautan", title: "Pasang tautan", link: true },
    { label: "\u2015", title: "Garis pemisah", cmd: "insertHorizontalRule" },
    { sep: true },
    { label: "\u21B6", title: "Urungkan (Ctrl+Z)", cmd: "undo" },
    { label: "\u21B7", title: "Ulangi (Ctrl+Y)", cmd: "redo" }
  ];

  function create(host, options) {
    const opts = options || {};
    const toolbar = document.createElement("div");
    toolbar.className = "editor-toolbar";
    toolbar.setAttribute("role", "toolbar");

    const surface = document.createElement("div");
    surface.className = "editor-surface doc-body";
    surface.setAttribute("contenteditable", "true");
    surface.setAttribute("role", "textbox");
    surface.setAttribute("aria-multiline", "true");
    surface.setAttribute("aria-label", "Isi dokumen");
    surface.spellcheck = true;

    let editable = true;
    let changeHandler = opts.onChange || function () {};

    function ensureContent() {
      if (!surface.firstChild) { renderBlock({ type: "paragraph" }, surface); }
    }

    function runCommand(tool) {
      if (!editable) { return; }
      surface.focus();

      if (tool.block) {
        const current = String(document.queryCommandValue("formatBlock") || "").toLowerCase().replace(/[<>]/g, "");
        document.execCommand("formatBlock", false, current === tool.block ? "p" : tool.block);
      } else if (tool.link) {
        const selection = root.getSelection();
        if (!selection || selection.isCollapsed) {
          if (JKS.ui) { JKS.ui.toast("Blok dulu teks yang akan dijadikan tautan.", "info"); }
          return;
        }
        const url = root.prompt("Alamat tautan (https://...)", "https://");
        if (url && SAFE_LINK.test(url.trim())) { document.execCommand("createLink", false, url.trim()); }
        else if (url) { if (JKS.ui) { JKS.ui.toast("Tautan harus diawali http://, https://, atau mailto:.", "warning"); } }
      } else if (tool.cmd) {
        document.execCommand(tool.cmd, false, null);
      }

      ensureContent();
      changeHandler();
    }

    TOOLS.forEach(function (tool) {
      if (tool.sep) {
        const sep = document.createElement("span");
        sep.className = "tb-sep";
        toolbar.appendChild(sep);
        return;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tb-btn" + (tool.cls ? " " + tool.cls : "");
      button.textContent = tool.label;
      button.title = tool.title;
      button.setAttribute("aria-label", tool.title);
      button.addEventListener("mousedown", function (event) { event.preventDefault(); });
      button.addEventListener("click", function () { runCommand(tool); });
      toolbar.appendChild(button);
    });

    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (error) { /* abaikan */ }

    surface.addEventListener("input", function () { ensureContent(); changeHandler(); });

    surface.addEventListener("paste", function (event) {
      if (!editable) { return; }
      const text = event.clipboardData ? event.clipboardData.getData("text/plain") : "";
      if (!text) { return; }
      event.preventDefault();
      const lines = text.replace(/\r\n?/g, "\n").split("\n");
      lines.forEach(function (line, index) {
        if (line) { document.execCommand("insertText", false, line); }
        if (index < lines.length - 1) { document.execCommand("insertParagraph", false, null); }
      });
    });

    surface.addEventListener("keydown", function (event) {
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === "s") {
        event.preventDefault();
        if (opts.onSave) { opts.onSave(); }
      }
    });

    host.textContent = "";
    host.appendChild(toolbar);
    host.appendChild(surface);
    ensureContent();

    return {
      surface: surface,
      getJSON: function () { return domToJson(surface); },
      setJSON: function (json) { renderDoc(json, surface); },
      getText: function () { return surface.textContent || ""; },
      focus: function () { surface.focus(); },
      onChange: function (handler) { changeHandler = handler || function () {}; },
      setEditable: function (value) {
        editable = !!value;
        surface.setAttribute("contenteditable", editable ? "true" : "false");
        toolbar.hidden = !editable;
        host.classList.toggle("is-readonly", !editable);
      }
    };
  }

  JKS.editor = {
    create: create,
    render: renderDoc,
    toJSON: domToJson,
    toText: jsonToText,
    emptyDoc: function () { return { type: "doc", content: [{ type: "paragraph" }] }; }
  };
})(window);
