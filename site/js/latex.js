/* Part 8: draws a LaTeX resume as pages, in the browser. Nothing is uploaded and no PDF is stored.
   It reads the layout from the file itself (margins, sizes, spacing, your own \newcommand macros).
   It covers what resumes use. A command it doesn't know is skipped, its text is kept, and the page says so. */
import { el, webLink } from "./core.js";

const PT = 72 / 72.27; // a TeX point is slightly smaller than a CSS point
const UNIT = { pt: 1, bp: 1.00375, in: 72.27, cm: 28.4528, mm: 2.84528, px: .75, pc: 12 };
const SIZES = { // size and line height for each document size
  10: { tiny: [5, 6], scriptsize: [7, 8], footnotesize: [8, 9.5], small: [9, 11], normalsize: [10, 12], large: [12, 14], Large: [14.4, 18], LARGE: [17.28, 22], huge: [20.74, 25], Huge: [24.88, 30] },
  11: { tiny: [6, 7], scriptsize: [8, 9.5], footnotesize: [9, 11], small: [10, 12], normalsize: [10.95, 13.6], large: [12, 14], Large: [14.4, 18], LARGE: [17.28, 22], huge: [20.74, 25], Huge: [24.88, 30] },
  12: { tiny: [6, 7], scriptsize: [8, 9.5], footnotesize: [10, 12], small: [10.95, 13.6], normalsize: [12, 14.5], large: [14.4, 18], Large: [17.28, 22], LARGE: [20.74, 25], huge: [24.88, 30], Huge: [24.88, 30] },
};
const SYMBOLS = { textbar: "|", textbullet: "•", bullet: "•", textasciitilde: "~", textless: "<", textgreater: ">", textbackslash: "\\", textendash: "–", textemdash: "—", ldots: "…", dots: "…", textellipsis: "…", textquoteright: "’", textquoteleft: "‘",
  textdegree: "°", degree: "°", pounds: "£", textsterling: "£", euro: "€", texteuro: "€", copyright: "©", textregistered: "®", texttrademark: "™", textperiodcentered: "·", cdot: "·", times: "×", sim: "~", approx: "≈", rightarrow: "→", to: "→", leq: "≤", geq: "≥", le: "≤", ge: "≥", pm: "±",
  ss: "ß", ae: "æ", o: "ø", aa: "å", LaTeX: "LaTeX", TeX: "TeX", slash: "/", S: "§", vert: "|", mid: "|", diamond: "◇", star: "★", checkmark: "✓", textunderscore: "_", nobreakspace: "\u00a0", space: " ", quad: "\u2003", qquad: "\u2003\u2003", enspace: "\u2002", thinspace: "\u2009" };
const ACCENTS = { "'": "\u0301", "`": "\u0300", "^": "\u0302", '"': "\u0308", "~": "\u0303", "=": "\u0304", ".": "\u0307", c: "\u0327", v: "\u030c", u: "\u0306", H: "\u030b", r: "\u030a", k: "\u0328" };
const QUIET = new Set("relax selectfont normalfont raggedright sloppy centering noindent indent nopagebreak pagebreak clearpage leavevmode strut protect null samepage ignorespaces unskip allowbreak phantomsection hfil vfil vfill bigskip medskip smallskip maketitle thispagestyle pagestyle input include pdfgentounicode pdfglyphtounicode setlength addtolength setcounter renewcommand providecommand hypersetup urlstyle label vspace addvspace hspace titlerule hrule hline".split(" "));
const NO_ARGS = new Set("relax selectfont raggedright sloppy centering noindent indent leavevmode strut protect null samepage ignorespaces unskip allowbreak phantomsection hfil vfil vfill maketitle hline clearpage".split(" "));

// ---- 8a. Reading TeX text -------------------------------------------------------
class Reader {
  constructor(text) { this.text = text; this.at = 0; this.budget = 50000; }
  get done() { return this.at >= this.text.length; }
  peek() { return this.text[this.at]; }
  space() { while (/\s/.test(this.peek() || "")) this.at++; }
  /** Puts an expanded macro back in front of what is still to be read. */
  insert(text) { if (--this.budget < 0) throw new Error("This file expands without end"); this.text = text + this.text.slice(this.at); this.at = 0; }
  command() {
    const match = /^\\([a-zA-Z@]+)(\*?)[ \t]*(\n(?!\s*\n))?[ \t]*|^\\([\s\S])/.exec(this.text.slice(this.at, this.at + 80)); if (!match) { this.at++; return ["", ""]; }
    this.at += match[0].length;
    return match[1] ? [match[1], match[2]] : [match[4], ""];
  }
  /** One {argument}, or the next single token. */
  arg() {
    this.space();
    if (this.peek() !== "{") { if (this.peek() === "\\") { const from = this.at; this.command(); return this.text.slice(from, this.at); } return this.done ? "" : this.text[this.at++]; }
    return this.balanced("{", "}");
  }
  optional() { const from = this.at; this.space(); if (this.peek() === "[") return this.balanced("[", "]"); this.at = from; return null; }
  balanced(open, close) {
    let depth = 0, from = this.at + 1;
    for (; this.at < this.text.length; this.at++) {
      const c = this.text[this.at];
      if (c === "\\") { this.at++; continue; }
      if (c === "{" && open !== "{") { this.balanced("{", "}"); this.at--; continue; }
      if (c === open) depth++; else if (c === close && --depth === 0) return this.text.slice(from, this.at++);
    }
    return this.text.slice(from);
  }
}
const noComments = (text) => text.replace(/\r\n?/g, "\n").replace(/(^|[^\\])((?:\\\\)*)%[^\n]*(\n[ \t]*)?/gm, (all, before, slashes, line) => before + slashes + (before === "\n" || !before ? "" : ""));
/** "0.80\linewidth", "1.1em" or "-5pt" in TeX points. */
function length(text, { size = 10, width = 500 } = {}) {
  const match = /(-?\s*\d*\.?\d+)\s*(\\[a-zA-Z]+|[a-z]{2})?/.exec(text || ""); if (!match) return /\\(line|text|column)width/.test(text || "") ? width : 0;
  const value = parseFloat(match[1].replace(/\s/g, "")), unit = match[2] || "pt";
  return unit.startsWith("\\") ? (/width/.test(unit) ? value * width : unit === "\\baselineskip" ? value * size * 1.2 : 0) : unit === "em" ? value * size : unit === "ex" ? value * size * .45 : value * (UNIT[unit] || 1);
}
function keys(text) { // "label=\textbullet, leftmargin=1.1em"
  const out = {}, reader = new Reader(text); let key = "", value = null;
  const keep = () => { if (key.trim()) out[key.trim()] = (value ?? "").trim(); key = ""; value = null; };
  while (!reader.done) {
    const c = reader.peek();
    if (c === "{") { const inner = reader.balanced("{", "}"); if (value === null) key += inner; else value += `{${inner}}`; continue; }
    if (c === "\\") { const from = reader.at; reader.command(); const raw = reader.text.slice(from, reader.at); if (value === null) key += raw; else value += raw; continue; }
    reader.at++;
    if (c === ",") keep(); else if (c === "=" && value === null) value = ""; else if (value === null) key += c; else value += c;
  }
  keep(); return out;
}

// ---- 8b. The set-up part of the file ----------------------------------------------
function setup(preamble) {
  const doc = { size: 10, macros: new Map(), paper: [597.5, 845.05], margin: { top: 72, bottom: 72, left: 72, right: 72 }, lists: {}, titles: {}, indent: 15, skip: 0, font: "serif" };
  const option = /\\documentclass\s*(?:\[([^\]]*)\])?/.exec(preamble)?.[1] || "";
  doc.size = Number(/(1[012])pt/.exec(option)?.[1] || 10); if (!/a4paper/.test(preamble)) doc.paper = [614.3, 794.97];
  const sides = (text) => {
    for (const [key, value] of Object.entries(keys(text))) {
      const at = length(value, doc), set = (...names) => names.forEach((name) => { doc.margin[name] = at; });
      if (key === "margin") set("top", "bottom", "left", "right"); else if (key === "hmargin") set("left", "right"); else if (key === "vmargin") set("top", "bottom");
      else if (/^(top|tmargin)$/.test(key)) set("top"); else if (/^(bottom|bmargin)$/.test(key)) set("bottom"); else if (/^(left|lmargin|inner)$/.test(key)) set("left"); else if (/^(right|rmargin|outer)$/.test(key)) set("right");
    }
  };
  const reader = new Reader(preamble);
  while (!reader.done) {
    if (reader.peek() !== "\\") { reader.at++; continue; }
    const [name, star] = reader.command();
    if (/^(newcommand|renewcommand|providecommand|DeclareRobustCommand)$/.test(name)) {
      const macro = reader.arg().trim().replace(/^\\/, ""), count = Number(reader.optional() || 0), first = reader.optional(); doc.macros.set(macro, { count, first, body: reader.arg() });
    } else if (name === "def") {
      const match = /^\s*\\([a-zA-Z]+)((?:#\d)*)/.exec(reader.text.slice(reader.at)); if (match) { reader.at += match[0].length; doc.macros.set(match[1], { count: match[2].length / 2, first: null, body: reader.arg() }); }
    } else if (name === "usepackage") { const given = reader.optional(), which = reader.arg(); if (/geometry/.test(which) && given) sides(given); if (/helvet|sourcesans|roboto|lato|opensans|raleway|carlito|arial/i.test(which)) doc.font = "sans"; }
    else if (name === "geometry") sides(reader.arg());
    else if (name === "setlist") { const which = reader.optional() || "itemize,enumerate", given = keys(reader.arg()), level = /\d/.exec(which)?.[0] || ""; for (const kind of ["itemize", "enumerate"]) if (which.includes(kind) || /^\s*\d?\s*$/.test(which)) doc.lists[kind + level] = { ...doc.lists[kind + level], ...given }; }
    else if (name === "setlength") { const which = reader.arg(), value = length(reader.arg(), doc); if (/parindent/.test(which)) doc.indent = value; if (/parskip/.test(which)) doc.skip = value; }
    else if (name === "titleformat") { const which = reader.arg().replace(/\W/g, ""); doc.titles[which] = { ...doc.titles[which], ...(star ? { format: reader.arg() } : (reader.optional(), { format: reader.arg(), label: reader.arg(), sep: reader.arg(), before: reader.arg(), after: reader.optional() || "" })) }; }
    else if (name === "titlespacing") { const which = reader.arg().replace(/\W/g, ""); doc.titles[which] = { ...doc.titles[which], spacing: [reader.arg(), reader.arg(), reader.arg()].map((text) => length(text, doc)) }; }
  }
  doc.width = doc.paper[0] - doc.margin.left - doc.margin.right; doc.height = doc.paper[1] - doc.margin.top - doc.margin.bottom;
  doc.sizes = SIZES[doc.size];
  return doc;
}

// ---- 8c. The body, as a list of blocks with the space above each one ------------------
function read(source) {
  const text = noComments(source), start = text.indexOf("\\begin{document}"), end = text.indexOf("\\end{document}");
  const doc = setup(start < 0 ? "" : text.slice(0, start)), blocks = [], unknown = new Set();
  const reader = new Reader(text.slice(start < 0 ? 0 : start + 16, end < 0 ? undefined : end));
  const base = { font: doc.sizes.normalsize, bold: false, italic: false };
  let style = { ...base }, gap = 0, keep = false, block = null, label = null, indent = 0, center = false, pad = 0, titled = false;
  const saved = [], lists = [];

  // Space above the next block. \addvspace takes the larger one, \vspace adds.
  const space = (amount, larger) => { if (larger && !titled) gap = gap < 0 ? gap + amount : Math.max(gap, amount); else gap += amount; titled = false; };
  const close = () => {
    if (block) { block.leading = style.font[1]; while (block.lines.length && !block.lines.at(-1).cells.some((cell) => cell.length) ) block.lines.pop(); if (block.lines.length) { blocks.push(block); keep = false; } else gap += block.gap; }
    block = null; indent = 0;
  };
  const open = () => {
    if (block) return block;
    const list = lists.at(-1);
    block = { gap: gap + (blocks.length ? doc.skip : 0), lines: [{ cells: [[]], gap: 0 }], left: pad + lists.reduce((sum, one) => sum + one.left, 0), label, labelGap: list?.labelGap || 0, center, first: indent, keep: false, leading: style.font[1] };
    gap = 0; label = null; titled = false;
    return block;
  };
  const line = () => open().lines.at(-1);
  const write = (value, link) => {
    const run = line().cells.at(-1), last = run.at(-1);
    if (!value.trim() && !/[\u00a0\u2002-\u200a]/.test(value) && (!run.length || /\s$/.test(last.text))) return; // spaces at the start of a line, or doubled
    const look = { ...style, link: link ?? style.link };
    if (last && ["bold", "italic", "under", "caps", "mono", "colour", "link"].every((key) => last.style[key] === look[key]) && last.style.font === look.font) last.text += value; else run.push({ text: value, style: look });
  };
  const sizeNow = () => ({ size: style.font[0], width: doc.width });
  const group = (body, changes) => reader.insert(`{\\vethukustyle{${changes}}${body}}`);

  function title(name, body) {
    const given = doc.titles[name] || {}, plain = { section: ["Large", 15, 10], subsection: ["large", 14, 6], subsubsection: ["normalsize", 14, 6] }[name], [, before, after] = given.spacing || [0, plain[1], plain[2]];
    close(); space(before, true); saved.push([style, center]); style = { ...base };
    reader.insert(`${given.format ?? `\\${plain[0]}\\bfseries`} ${given.before || ""} ${body}\\vethukuendtitle{${/titlerule/.test(given.after || "") ? given.after : ""}}{${after}}`);
  }
  function table(name, spec, body) {
    close();
    const columns = []; for (const match of spec.replace(/[@!>]\{(?:[^{}]|\{[^{}]*\})*\}/g, "").matchAll(/([lrcX])|[pmb]\{([^{}]*)\}/g)) columns.push({ align: match[1] === "r" ? "right" : match[1] === "c" ? "center" : "left", width: match[2] ? length(match[2], sizeNow()) : 0 });
    const rows = [], inner = new Reader(body); let cells = [""];
    while (!inner.done) {
      const c = inner.peek();
      if (c === "{") { cells[cells.length - 1] += `{${inner.balanced("{", "}")}}`; continue; }
      if (c === "&") { inner.at++; cells.push(""); continue; }
      if (c === "\\") { const from = inner.at, [command] = inner.command(); if (command === "\\" || command === "tabularnewline") { inner.optional(); rows.push(cells); cells = [""]; } else if (command !== "hline" && command !== "toprule" && command !== "midrule" && command !== "bottomrule") cells[cells.length - 1] += inner.text.slice(from, inner.at); continue; }
      cells[cells.length - 1] += c; inner.at++;
    }
    if (cells.some((cell) => cell.trim())) rows.push(cells);
    for (const row of rows) {
      const made = open(); made.columns = columns; made.stretch = /\*|X$/.test(name) || /\\fill/.test(spec);
      made.lines = [{ cells: row.map((cell) => { const part = inline(cell, style); return part; }), gap: 0 }]; made.leading = style.font[1];
      close();
    }
  }
  /** Text inside a table cell, read on its own with the same rules. */
  function inline(text, look) {
    const outer = { reader: [reader.text, reader.at], block, style, gap, blocks: blocks.length, indent };
    block = { gap: 0, lines: [{ cells: [[]], gap: 0 }], left: 0 }; style = { ...look }; reader.text = text.trim(); reader.at = 0; run();
    const made = block ? block.lines.flatMap((one, n) => [...(n ? [{ text: "\n", style: look }] : []), ...one.cells.flat()]) : [];
    [reader.text, reader.at] = outer.reader; ({ block, style, gap, indent } = outer); blocks.length = outer.blocks;
    return made;
  }

  const begin = {
    itemize: () => list("itemize"), enumerate: () => list("enumerate"), description: () => list("itemize"),
    center: () => { close(); center = true; }, flushleft: () => close(), flushright: () => close(), document: () => {}, minipage: () => { reader.optional(); reader.arg(); }, multicols: () => reader.arg(), quote: () => close(),
  };
  function list(kind) {
    const given = { ...doc.lists[kind], ...(lists.length ? doc.lists[kind + (lists.length + 1)] : doc.lists[kind + 1]), ...keys(reader.optional() || "") }, at = sizeNow(), tight = "nosep" in given || "noitemsep" in given;
    const number = (key, fallback) => (key in given && given[key] !== "*" ? length(given[key], at) : fallback);
    const one = { kind, left: number("leftmargin", lists.length ? 22 : 25), labelGap: number("labelsep", 5), item: number("itemsep", tight ? 0 : 4) + number("parsep", tight ? 0 : 4), top: number("topsep", "nosep" in given ? 0 : 8) + number("partopsep", 0), label: given.label ?? (kind === "enumerate" ? null : ["•", "–", "∗", "·"][lists.length] || "•"), count: 0 };
    close(); titled = false; space(one.top, true); lists.push(one);
  }

  function run() {
    while (!reader.done) {
      const c = reader.peek();
      if (c === "\\") { const [name, star] = reader.command(); command(name, star); continue; }
      reader.at++;
      if (c === "{") saved.push([style, center]);
      else if (c === "}") { if (saved.length) { [style] = saved.pop(); } }
      else if (c === "$") { if (reader.peek() === "$") reader.at++; const stop = reader.text.indexOf("$", reader.at); if (stop > 0) { const math = reader.text.slice(reader.at, stop); reader.at = stop + 1; reader.insert(math.replace(/\\(?:text|mathrm|mathbf)\b/g, "").replace(/[_^]\{?([^{}\s])\}?/g, "$1")); } }
      else if (c === "~") write("\u00a0");
      else if (c === "&") { line().cells.push([]); }
      else if (/\s/.test(c)) { const from = reader.at - 1; reader.space(); if (/\n\s*\n/.test(reader.text.slice(from, reader.at))) close(); else if (block) write(" "); }
      else {
        const from = reader.at - 1; while (!reader.done && !/[\\{}$~&\s]/.test(reader.peek())) reader.at++;
        write(reader.text.slice(from, reader.at).replace(/---/g, "—").replace(/--/g, "–").replace(/``/g, "“").replace(/''/g, "”").replace(/`/g, "‘").replace(/'/g, "’"));
      }
    }
  }
  function command(name, star) {
    const macro = doc.macros.get(name);
    if (macro) { const args = []; if (macro.count && macro.first !== null) args.push(reader.optional() ?? macro.first); while (args.length < macro.count) args.push(reader.arg()); return reader.insert(macro.body.replace(/(\\[a-zA-Z]+)?#(\d)/g, (_, before = "", n) => before + (before && /^[a-zA-Z]/.test(args[n - 1] || "") ? " " : "") + (args[n - 1] ?? ""))); }
    if (name in doc.sizes) { style = { ...style, font: doc.sizes[name] }; return; }
    const look = { bfseries: { bold: true }, itshape: { italic: true }, slshape: { italic: true }, em: { italic: true }, mdseries: { bold: false }, upshape: { italic: false }, normalfont: { bold: false, italic: false }, scshape: { caps: true }, ttfamily: { mono: true }, sffamily: {}, rmfamily: {} }[name];
    if (look) { style = { ...style, ...look }; return; }
    const wrap = { textbf: "bfseries", textit: "itshape", emph: "itshape", textsl: "itshape", textsc: "scshape", texttt: "ttfamily", textmd: "mdseries", textup: "upshape", textnormal: "normalfont", textrm: "", textsf: "", text: "", mbox: "", makebox: "", underline: "vethukuunder", uline: "vethukuunder" }[name];
    if (wrap !== undefined) { if (name === "makebox") { reader.optional(); reader.optional(); } return reader.insert(`{${wrap && "\\" + wrap + " "}${reader.arg()}}`); }
    if (name in SYMBOLS) return write(SYMBOLS[name]);
    if (name === "\\" || name === "newline") { const extra = length(reader.optional() || "0pt", sizeNow()); reader.space(); if (block) block.lines.push({ cells: [[]], gap: extra }); return; }
    if (/^[%&#_{}$]$/.test(name)) return write(name);
    if (/^[\s,;:!]$/.test(name)) return name === "!" ? undefined : write(/\s/.test(name) ? " " : "\u2009");
    if (/^[-/@]$/.test(name)) return;
    if (name in ACCENTS) { const letter = reader.arg(); return write((letter.replace(/^\\/, "").replace("ı", "i").slice(0, 1) + ACCENTS[name]).normalize("NFC") + letter.replace(/^\\/, "").slice(1)); }
    switch (name) {
      case "par": return close();
      case "item": { close(); const one = lists.at(-1), own = reader.optional(); if (!one) return; if (one.count++) space(one.item); reader.space(); label = inline(own ?? one.label?.replace(/\\arabic\*/g, one.count).replace(/\\alph\*/g, String.fromCharCode(96 + one.count)) ?? `${one.count}.`, style); if (block) return; open(); return; }
      case "begin": { const what = reader.arg(); if (/^(tabular|tabularx|tabular\*|longtable)$/.test(what)) { if (/[*x]$/.test(what)) reader.arg(); reader.optional(); const spec = reader.arg(), stop = reader.text.indexOf(`\\end{${what}}`, reader.at), body = reader.text.slice(reader.at, stop < 0 ? undefined : stop); reader.at = stop < 0 ? reader.text.length : stop + what.length + 6; return table(what, spec, body); }
        saved.push([style, center]); if (begin[what]) begin[what](); else unknown.add(`\\begin{${what}}`); return; }
      case "end": { const what = reader.arg(); if (/^(itemize|enumerate|description)$/.test(what)) { close(); const one = lists.pop(); if (one) space(one.top, true); } else if (what === "center") close(); if (saved.length) [style, center] = saved.pop(); return; }
      case "section": case "subsection": case "subsubsection": reader.optional(); return title(name, reader.arg());
      case "vethukuendtitle": { const after = reader.arg(), space_ = Number(reader.arg()); const made = block; close(); if (made) { made.keep = true; made.heading = true; if (after) { const move = /\\vspace\*?\{([^}]*)\}/.exec(after); made.rule = { gap: move ? length(move[1], sizeNow()) : 0, thick: length(/titlerule\*?\[([^\]]*)\]/.exec(after)?.[1] || "0.4pt", sizeNow()) }; } } [style, center] = saved.pop(); gap = space_; titled = true; return; }
      case "vspace": case "addvspace": { const amount = length(reader.arg(), sizeNow()); if (block && name === "vspace") block.after = (block.after || 0) + amount; else { close(); space(amount, name === "addvspace"); } return; }
      case "hspace": { const amount = length(reader.arg(), sizeNow()); if (!block) indent += amount; else write(amount > 4 ? "\u2003" : " "); return; }
      case "hfill": case "dotfill": line().cells.push([]); block.stretch = true; return;
      case "fontsize": { const size = length(reader.arg(), sizeNow()), high = length(reader.arg(), sizeNow()); style = { ...style, font: [size, high || size * 1.2] }; return; }
      case "href": { const to = reader.arg(), body = reader.arg(); saved.push([style, center]); style = { ...style, link: to.replace(/\\([%#_&~])/g, "$1") }; return reader.insert(body + "}"); }
      case "url": { const to = reader.arg(); return write(to, to); }
      case "color": reader.optional(); style = { ...style, colour: reader.arg() }; return;
      case "textcolor": reader.optional(); reader.arg(); return reader.insert(`{${reader.arg()}}`);
      case "vethukuunder": style = { ...style, under: true }; return;
      case "nopagebreak": reader.optional(); (block || blocks.at(-1) || {}).keep = true; return;
      case "newpage": close(); if (blocks.length) blocks.at(-1).last = true; return;
      case "centering": center = true; return;
      case "rule": { reader.optional(); const wide = length(reader.arg(), sizeNow()), thick = length(reader.arg(), sizeNow()); if (wide > doc.width * .5) { close(); blocks.push({ gap, lines: [], rule: { gap: 0, thick }, left: 0 }); gap = 0; } return; }
      case "hrule": case "titlerule": reader.optional(); close(); blocks.push({ gap, lines: [], rule: { gap: 0, thick: .4 }, left: 0 }); gap = 0; return;
      case "smallskip": case "medskip": case "bigskip": close(); return space({ smallskip: 3, medskip: 6, bigskip: 12 }[name]);
      case "": return;
    }
    if (!QUIET.has(name)) unknown.add("\\" + name);
    else if (!NO_ARGS.has(name)) { while (reader.optional() !== null); const many = { setlength: 2, addtolength: 2, setcounter: 2, renewcommand: 2, providecommand: 2 }[name] || (/^(thispagestyle|pagestyle|input|include|hypersetup|urlstyle|label)$/.test(name) ? 1 : 0); for (let n = 0; n < many; n++) reader.arg(); }
  }
  run(); close();
  return { doc, blocks, unknown: [...unknown] };
}

// ---- 8d. Drawing ----------------------------------------------------------------
// Small corrections, measured against real pdflatex output, so lines break and sit where they do in the PDF.
const RULE_DROP = 2.5, RULE_LIFT = 3.9;
const set = (node, styles) => { for (const [name, value] of Object.entries(styles)) if (value != null) node.style.setProperty(name, typeof value === "number" ? `${(value * PT).toFixed(3)}pt` : value); return node; };
function drawRun(run) {
  return run.map(({ text, style }, n) => {
    const to = style.link && (/^mailto:[^\s]+$|^tel:[+\d\s-]+$/i.test(style.link) ? style.link : webLink(style.link)), words = n === run.length - 1 ? text.replace(/[ \n]+$/, "") : text;
    const node = el(to ? "a" : "span", to ? { href: to, target: "_blank", rel: "noopener noreferrer" } : {}, words);
    return set(node, { "font-size": style.font[0], "font-weight": style.bold ? "700" : null, "letter-spacing": style.mono ? null : style.font[0] * (style.bold ? -.0165 : -.0105), "font-style": style.italic ? "italic" : null, "font-variant": style.caps ? "small-caps" : null, "text-decoration": style.under ? "underline" : null, "font-family": style.mono ? "monospace" : null });
  });
}
function drawBlock(block) {
  const node = el("div", { class: "tex-block" + (block.heading ? " tex-title" : "") });
  for (const [n, { cells, gap }] of block.lines.entries()) {
    const line = el("div", { class: "tex-line" }), tallest = Math.max(0, ...cells.flat().map((part) => part.style.font[0]));
    set(line, { "line-height": Math.max(block.leading, tallest * .95), "margin-top": gap || null, "text-align": block.center ? "center" : null });
    if (cells.length > 1) {
      line.classList.add("tex-cells"); if (block.stretch) line.classList.add("tex-stretch");
      line.append(...cells.map((cell, i) => { const column = block.columns?.[i] || {}; return set(el("span", {}, drawRun(cell)), { width: column.width || null, "text-align": column.align || null }); }));
    } else line.append(...drawRun(cells[0]));
    if (!n && block.label) line.prepend(set(el("span", { class: "tex-label" }, drawRun(block.label)), { "margin-right": block.labelGap }));
    node.append(line);
  }
  if (block.rule) node.append(set(el("div", { class: "tex-rule" }), { "margin-top": block.rule.gap + RULE_DROP, "margin-bottom": -RULE_LIFT, "border-top-width": Math.max(.5, block.rule.thick) }));
  return set(node, { "padding-left": block.left || null, "text-indent": block.first || null, "padding-bottom": block.after > 0 ? block.after : null, "margin-bottom": block.after < 0 ? block.after : null });
}
const fonts = () => Promise.all(["400", "700", "italic 400", "italic 700"].map((face) => document.fonts.load(`${face} 10pt "Resume Serif"`))).catch(() => {});

/** Returns { pages, flow, text, unknown }: real pages, one continuous version for small screens, and plain text. */
export async function drawResume(source) {
  const { doc, blocks, unknown } = read(source);
  if (!blocks.length) throw new Error("This file has no text to show");
  await fonts();
  const drawn = blocks.map(drawBlock), sheet = () => { const page = el("div", { class: "tex-page" + (doc.font === "sans" ? " tex-sans" : "") }); return set(page, { width: doc.paper[0], height: doc.paper[1], "padding-top": doc.margin.top, "padding-bottom": doc.margin.bottom, "padding-left": doc.margin.left, "padding-right": doc.margin.right }); };
  // Measured off screen at full size, then shared out over pages. A title never ends up alone at the foot of one.
  const bench = sheet(); bench.classList.add("tex-bench"); bench.append(...drawn); document.body.append(bench);
  const unit = 96 / 72 * PT, heights = drawn.map((node) => node.getBoundingClientRect().height / unit); bench.remove();
  const pages = []; let page = null, used = 0;
  const turn = () => { page = sheet(); pages.push(page); used = 0; }; turn();
  for (let n = 0; n < blocks.length; n++) {
    let need = heights[n], last = n; while (blocks[last].keep && last + 1 < blocks.length) { last++; need += blocks[last].gap + heights[last]; }
    if (used && used + blocks[n].gap + need > doc.height + 1) turn();
    const gap = used ? blocks[n].gap : 0; set(drawn[n], { "margin-top": gap || null }); page.append(drawn[n]); used += gap + heights[n] + Math.min(0, blocks[n].after || 0);
    if (blocks[n].last && n + 1 < blocks.length) turn();
  }
  const flow = el("div", { class: "tex-flow" + (doc.font === "sans" ? " tex-sans" : "") }, blocks.map((block) => set(drawBlock(block), { "margin-top": Math.max(0, block.gap) || null })));
  const words = (run) => run.map((part) => part.text).join("");
  const text = blocks.map((block) => (block.heading ? "\n" : "") + (block.label ? "- " : "") + block.lines.map((line) => line.cells.map(words).join("  ").trim()).join("\n")).join("\n").replace(/[\u2002\u2003\u2009]+/g, " ").replace(/\u00a0/g, " ").trim();
  return { pages, flow, text, unknown };
}
