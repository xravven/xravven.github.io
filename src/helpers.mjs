// Building blocks used by the writeup content files (src/content/*.js).
// They return HTML strings; build.mjs turns them into static pages.

import { readFileSync, existsSync } from "node:fs";

// Text read from each screenshot (tools/ocr.py). Used to avoid showing a command twice:
// if my screenshot in the same step already shows the command, the typed command box is dropped.
const OCR = existsSync("src/ocr.json") ? JSON.parse(readFileSync("src/ocr.json", "utf8")) : {};
const norm = (s) => s.toLowerCase().replace(/[o]/g, "0").replace(/[li|]/g, "1").replace(/s/g, "5");
const decode = (s) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
export const dropped = [];
function dedupe(n, h, b) {
  const srcs = [...b.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
  if (!srcs.length) return b;
  const seen = norm(srcs.map((s) => OCR[s] || "").join(" ")).replace(/\s+/g, "");
  return b.replace(/<div class="term [^"]*">[\s\S]*?<\/pre><\/div>/g, (blk) => {
    if (blk.includes('data-keep')) return blk;
    const cmds = [...blk.matchAll(/<span class="cmdtext">([\s\S]*?)<\/span>/g)].map((m) => decode(m[1]));
    if (!cmds.length) return blk;
    const toks = norm(cmds.join(" ")).match(/[a-z0-9]{3,}/g) || [];
    const hit = toks.filter((k) => seen.includes(k)).length;
    const covered = toks.length ? hit / toks.length >= 0.75 : true;
    if (covered) { dropped.push(`${h} | ${cmds.join(" ; ").slice(0, 70)}`); return ""; }
    return blk;
  });
}

const copyIcon = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

// ---------- terminal blocks ----------
// A bash-style box: a header strip with a label, line numbers, coloured commands, long output folded.
// who: "kali" = my machine, "shell" = a shell on the target, "panel" = a web form that runs commands
const PROMPT = {
  kali: () => `<span class="pp">❯</span> `,
  shell: (o) => `<span class="ps">${o.user || "www-data"}@${o.host || "target"}</span><span class="pk">:</span><span class="pd">${o.cwd || "/"}</span><span class="pk">$</span> `,
  panel: () => `<span class="pp">❯</span> `,
};
const LABEL = {
  kali: (o) => /(^|[\s;|&])nmap\s/.test(" " + [].concat(o.cmds || []).map((c) => typeof c === "object" && !Array.isArray(c) ? c.c : [].concat(c)[0]).join(" ")) ? "recon" : "bash",
  shell: (o) => "shell",
  panel: () => "web",
};

// colour one command, like a code highlighter: program, flags, strings, numbers, operators
function paint(html) {
  return html.split(/(<[^>]+>)/).map((part, i) => {
    if (i % 2) return part;                       // an HTML tag: leave it
    let first = true;
    return part.replace(/(&quot;[^&]*?&quot;|"[^"]*"|'[^']*')|(&amp;&amp;|&&|\|\||\||;|&gt;&gt;|&gt;|&lt;|>>|>|<)|(\s--?[A-Za-z][\w-]*)|(\b\d+(?:\.\d+)*\b)|([^\s]+)/g,
      (m, str, op, flag, num, word) => {
        if (str) return `<span class="s">${str}</span>`;
        if (op) { first = !/^(&gt;|&lt;|>|<)/.test(op); return `<span class="op">${op}</span>`; }
        if (flag) return ` <span class="f">${flag.trim()}</span>`;
        if (num) return `<span class="m">${num}</span>`;
        if (first) { first = false; return `<span class="pg">${word}</span>`; }
        return word;
      });
  }).join("");
}

// split HTML into lines, closing open <span>s at each line end and reopening them on the next line
function lines(html) {
  const out = []; let open = [], cur = "";
  for (const part of html.split(/(<[^>]+>|\n)/)) {
    if (part === "\n") { out.push(cur + "</span>".repeat(open.length)); cur = open.join(""); continue; }
    if (/^<span\b/.test(part)) open.push(part); else if (part === "</span>") open.pop();
    cur += part;
  }
  out.push(cur);
  return out;
}

const FOLD_AT = 24, KEEP_HEAD = 8, KEEP_TAIL = 6;   // outputs longer than FOLD_AT lines fold their middle

// colour common tool output: HTTP status codes, [+] / [-] / [!] markers
const paintOut = (h) => h
  .replace(/\(Status: (\d{3})\)/g, (m, c) => `<span class="st s${c[0]}">${m}</span>`)
  .replace(/^(\s*)\[\+\]/gm, '$1<span class="ok">[+]</span>')
  .replace(/^(\s*)\[(-|!)\]/gm, '$1<span class="bad">[$2]</span>');

// term({ who, cwd, user, host, prompt, cmds, out, mark, wrap, title, keep })
//   cmds: "cmd" | ["cmd", "cwd"] | { c: "cmd", cwd, out: "output of this command" }
//   out: output after all commands; mark: line numbers (in the box) to highlight
//   prompt: a plain prompt like "$" or "msf >" (for other shells), instead of the usual one; "" = none
export function term(o) {
  const who = o.who || "kali";
  const cmds = [].concat(o.cmds || []).map((c) => typeof c === "string" ? { c } : Array.isArray(c) ? { c: c[0], cwd: c[1] } : c);
  const all = [];
  for (const { c, cwd, out, prompt } of cmds) {
    const pt = prompt !== undefined ? prompt : o.prompt;                 // a command can set its own prompt ("" = none)
    const pr = pt !== undefined ? (pt ? `<span class="ps">${pt}</span> ` : "") : PROMPT[who]({ ...o, cwd: cwd || o.cwd });
    all.push(pr + `<span class="cmdtext">${paint(c)}</span>`);
    if (out) all.push(...lines(`<span class="o">${paintOut(out)}</span>`));
  }
  const nCmd = all.length;
  if (o.out) all.push(...lines(`<span class="o">${paintOut(o.out)}</span>`));
  // mark: line numbers, or text that a line contains (first line that contains it)
  const plain = all.map((l) => l.replace(/<[^>]+>/g, "").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&"));
  const marks = new Set((o.mark || []).map((m) => typeof m === "number" ? m : plain.findIndex((t) => t.includes(m)) + 1));
  if (marks.has(0)) throw new Error(`term mark not found: ${(o.mark || []).filter((m) => typeof m === "string" && !plain.some((t) => t.includes(m))).join(", ")}`);
  const w = String(all.length).length;
  const row = (l, n) => `<span class="row${marks.has(n) ? " mk" : ""}"><span class="ln">${String(n).padStart(w)}</span><span class="cl">${l || " "}</span></span>`;
  const rows = (from, to) => all.slice(from, to).map((l, i) => row(l, from + i + 1)).join("");
  const pre = (body) => `<pre${o.wrap ? ' class="wrap"' : ""}>${body}</pre>`;
  let body;
  if (o.fold !== false && all.length - nCmd > FOLD_AT && ![...marks].some((n) => n > nCmd + KEEP_HEAD && n <= all.length - KEEP_TAIL)) {
    const a = nCmd + KEEP_HEAD, b = all.length - KEEP_TAIL;
    body = pre(rows(0, a)) + `<details class="fold"><summary><span class="more">${b - a} collapsed lines</span><span class="less">Collapse ${b - a} lines</span></summary>${pre(rows(a, b))}</details>` + pre(rows(b, all.length));
  } else body = pre(rows(0, all.length));
  const copy = cmds.length ? `<button class="cp" type="button">${copyIcon}<span>Copy</span></button>` : "";
  return `<div class="term ${who}"${o.keep ? " data-keep" : ""}><div class="tbar"><span class="tt">${o.title || LABEL[who](o)}</span>${copy}</div>${body}</div>`;
}

export const fig = (src, cap, alt) =>
  `<figure><button class="shot" type="button" data-zoom aria-label="Enlarge screenshot"><img src="${src}" alt="${(alt || cap || "").replace(/"/g, "&quot;")}" loading="lazy"></button>${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;

export const why = (t) => `<div class="why"><b>Why it works</b><p>${t}</p></div>`;

export const step = (n, h, b) => `<div class="step"><h3><span class="n">${n}</span>${h}</h3>${dedupe(n, h, b)}</div>`;

export const hidden = (n = 8) => "&bull;".repeat(n) + '   <span class="hl">(answer hidden)</span>';

// a flag shown masked, like THM{••••••••••••••} (dots in the answer colour, no label)
export const flag = (n = 14, pre = "THM") => `${pre}{<span class="hl">${"&bull;".repeat(n)}</span>}`;
