// Builds the static site from src/content/*.js
//   node build.mjs
// Output: index.html, writeups/<slug>/index.html, 404.html, sitemap.xml, robots.txt
import { readdir, mkdir, writeFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
// version of each asset = short hash of its content (changes only when the file changes)
const V = (f) => createHash("sha1").update(readFileSync(f)).digest("hex").slice(0, 8);

const SITE = "https://xravven.github.io";
const NAME = "ravven";          // site name shown in the header, titles and footer
const GITHUB = "https://github.com/xravven";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const md = (d) => { const [, m, dd] = d.split("-"); return `${MONTHS[+m - 1]} ${+dd}`; };
const longDate = (d) => { const [y, m, dd] = d.split("-"); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };
const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const strip = (s) => s.replace(/<[^>]+>/g, "");

// small platform marks shown in the list and on each page
const PLATFORM = {
  TryHackMe: { short: "THM", bg: "#212c42", fg: "#ff4545", icon: "/assets/platforms/tryhackme.svg" },
  HackTheBox: { short: "HTB", bg: "#141d2b", fg: "#9fef00" },
  PortSwigger: { short: "PS", bg: "#1f1f1f", fg: "#ff6633" },
  PicoCTF: { short: "pico", bg: "#1b1b2f", fg: "#e0e0e0" },
  "OffSec PG": { short: "PG", bg: "#1a1a2e", fg: "#e0e0e0" },
  VulnHub: { short: "VH", bg: "#1b1f24", fg: "#e0e0e0" },
  CTFtime: { short: "CTF", bg: "#1b1f24", fg: "#e0e0e0" },
  // a new platform: add a line here; its logo goes in assets/platforms/<name>.svg (icon: "/assets/platforms/<name>.svg")
};
const mark = (p, big) => { const m = PLATFORM[p] || { short: p.slice(0, 3), bg: "#151d2c", fg: "#b3bdd0" };
  const inner = m.icon ? `<i style="--pi:url(${m.icon})"></i>` : m.short;
  return `<span class="pmark${m.icon ? " icon" : ""}${big ? " big" : ""}" style="--pb:${m.bg};--pf:${m.fg}" title="${p}" aria-label="${p}">${inner}</span>`; };
// room thumbnail: images/<slug>/thumb.webp; if missing, the platform logo is used instead (and the build says so)
// cover: images/<slug>/cover.webp (platform logo + room image, made by _site-tools/make_cover.py); falls back to the thumbnail
const coverOf = (w) => existsSync(`images/${w.slug}/cover.webp`) ? `/images/${w.slug}/cover.webp?v=${V(`images/${w.slug}/cover.webp`)}` : thumbOf(w);
const thumbOf = (w) => w.thumb || (existsSync(`images/${w.slug}/thumb.webp`) ? `/images/${w.slug}/thumb.webp`
  : (PLATFORM[w.platform]?.icon || "/assets/favicon.svg"));

// ---------- load writeups ----------
const files = (await readdir("src/content")).filter((f) => f.endsWith(".js")).sort();
const W = [];
for (const f of files) W.push((await import(pathToFileURL(`src/content/${f}`).href + `?v=${Date.now()}`)).default);
W.sort((a, b) => b.date.localeCompare(a.date));
for (const w of W) { if (!w.thumb && !existsSync(`images/${w.slug}/thumb.webp`)) console.log(`note: ${w.slug} has no thumbnail yet`); if (!PLATFORM[w.platform]) console.log(`note: platform "${w.platform}" has no logo yet (text mark used)`); }
for (const w of W) for (const k of ["slug", "title", "platform", "diff", "date", "tags", "path", "summary", "sections"])
  if (!w[k]) throw new Error(`${w.slug || "?"}: missing ${k}`);

// ---------- shared layout ----------
const ICON = {
  search: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  down: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  back: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
  out: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
};
const PLATS = [...new Set(W.map((w) => w.platform))];
const SEARCH = JSON.stringify(W.map((w) => ({ t: w.title, p: w.platform, d: longDate(w.date), u: `/writeups/${w.slug}/`,
  k: [w.title, w.platform, w.os, w.path.join(" "), w.tags.join(" "), (w.tools || []).join(" ")].join(" ").toLowerCase() }))).replace(/</g, "\\u003c");

function page({ title, description, url, body, home = false }) {
  const full = title === NAME ? `${NAME} · writeups` : title;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${attr(full)}</title>
<meta name="description" content="${attr(description)}">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:type" content="${home ? "website" : "article"}">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${attr(full)}">
<meta property="og:description" content="${attr(description)}">
<meta property="og:url" content="${SITE}${url}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${attr(full)}">
<meta name="twitter:description" content="${attr(description)}">
<meta name="theme-color" content="#080808">
<link rel="icon" href="/assets/favicon.svg?v=${V("assets/favicon.svg")}" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/jetbrains-mono-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=${V("assets/site.css")}">
<script>document.documentElement.classList.add("js")</script>
</head>
<body>
<canvas class="bg" aria-hidden="true"></canvas>
<header><div class="in">
  <a class="me" href="/" aria-label="${NAME}, home"><img src="/assets/logo.svg?v=${V("assets/logo.svg")}" alt="" width="22" height="33"><span>${NAME}</span></a>
  <nav class="links">
    <div class="dd"><button type="button" class="ddb" aria-haspopup="true">CTF${ICON.down}</button>
      <div class="menu" role="menu"><a href="/" role="menuitem">All writeups<span class="n">${W.length}</span></a>${PLATS.map((p) => `<a href="/?p=${encodeURIComponent(p)}" role="menuitem">${p}<span class="n">${W.filter((w) => w.platform === p).length}</span></a>`).join("")}</div></div>
    <button type="button" class="sbtn" aria-label="Search writeups" title="Search ( / )">${ICON.search}</button>
  </nav>
  <div class="progress"></div>
</div></header>
${body}
<footer><div class="in"><span>© ${new Date().getFullYear()} ${NAME}</span><a href="${GITHUB}" target="_blank" rel="noopener">GitHub</a></div></footer>
<div class="search" hidden><div class="sbox"><label>${ICON.search}<input id="sq" placeholder="Search writeups, tools, techniques" autocomplete="off" aria-label="Search"></label><kbd>Esc</kbd><ul class="sres"></ul></div></div>
<script id="sdata" type="application/json">${SEARCH}</script>
<script src="/assets/site.js?v=${V("assets/site.js")}" defer></script>
</body>
</html>
`;
}

const card = (w) => `<li class="card" data-platform="${attr(w.platform)}">
  <a href="/writeups/${w.slug}/">
    <img class="cover" src="${coverOf(w)}" alt="" loading="lazy">
    <div class="cbody">
      <h2>${w.title}</h2>
      <p>${strip(w.summary)}</p>
      <div class="cmeta"><span>${w.platform}</span><i>·</i><time datetime="${w.date}">${longDate(w.date)}</time></div>
    </div>
  </a>
</li>`;

// ---------- home ----------
const home = page({
  title: NAME, home: true, url: "/",
  description: `Writeups by ${NAME}: rooms, machines and challenges solved step by step.`,
  body: `<main class="wrap">
  <section class="hero">
    <h1>Every box tells a story.</h1>
    <p class="plats">${PLATS.join(" · ")}</p>
    <p class="count"><span id="cnt">${W.length}</span> writeups</p>
  </section>
  <ul class="cards">${W.map(card).join("")}</ul>
  <p class="empty" id="empty" hidden>No writeup on that platform yet.</p>
</main>`,
});

// ---------- writeup pages ----------
const writeupPage = (w) => {
  const linkIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
  // every step gets its own id (section-stepnumber) and a "copy link" button
  const withIds = (s) => s.body.replace(/<div class="step"><h3><span class="n">(\d+)<\/span>([\s\S]*?)<\/h3>/g,
    (m, n, h) => `<div class="step" id="${s.id}-${n}"><h3><span class="n">${n}</span>${h}<a class="slink" href="#${s.id}-${n}" aria-label="Copy a link to this step" title="Copy link to this step">${linkIcon}</a></h3>`);
  const sections = w.sections.map((s) => `<h2 id="${s.id}">${s.h}</h2>${withIds(s)}`).join("\n");
  return page({
    title: `${w.title} · ${w.platform} writeup`, url: `/writeups/${w.slug}/`,
    description: w.description || strip(w.summary),
    body: `<main class="page">
  <article>
    <a class="back" href="/">${ICON.back}All writeups</a>
    <img class="hero-cover" src="${coverOf(w)}" alt="${attr(w.title)} on ${attr(w.platform)}">
    <h1>${w.title}</h1>
    <div class="meta"><span>${w.platform}</span><i>·</i><span>${cap(w.diff)}</span>${w.os ? `<i>·</i><span>${w.os}</span>` : ""}<i>·</i><time datetime="${w.date}">${longDate(w.date)}</time></div>
    <p class="summary">${w.summary}</p>
    <div class="facts">${w.room ? `<a class="openroom" href="${w.room}" target="_blank" rel="noopener">Open room${ICON.out}</a>` : ""}${w.tools ? `<div class="toolsline">${w.tools.map((t) => `<code>${t}</code>`).join("")}</div>` : ""}</div>
    ${sections}
  </article>
  <aside class="toc"><b>On this page</b>${w.sections.map((s) => `<a href="#${s.id}">${s.h}</a>`).join("")}</aside>
</main>`,
  });
};

// ---------- write ----------
await rm("writeups", { recursive: true, force: true });
await rm("tags", { recursive: true, force: true });
await writeFile("index.html", home);
for (const [i, w] of W.entries()) { await mkdir(`writeups/${w.slug}`, { recursive: true }); await writeFile(`writeups/${w.slug}/index.html`, writeupPage(w)); }
await writeFile("404.html", page({ title: "Not found", url: "/404.html", description: "Page not found.", body: `<main class="wrap"><section class="hero"><h1>Not found</h1><p class="plats">That page does not exist. <a class="inline" href="/">Back to the writeups</a>.</p></section></main>` }));
await writeFile("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  ["/", ...W.map((w) => `/writeups/${w.slug}/`)].map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join("\n") + "\n</urlset>\n");
await writeFile("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
const { dropped } = await import("./src/helpers.mjs");
if (process.env.SHOW_DROPPED) console.log(dropped.join("\n"));
console.log(`built: ${W.length} writeup(s), ${dropped.length} duplicate command box(es) left out`);
