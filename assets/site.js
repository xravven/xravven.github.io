// writeups site: small enhancements for the static pages.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Copy on terminal blocks: copy only the commands, never the prompt, line numbers or output
  $$(".term .cp").forEach((b) => b.addEventListener("click", async () => {
    const text = $$(".cmdtext", b.closest(".term")).map((s) => s.innerText).join("\n");
    try { await navigator.clipboard.writeText(text); } catch (_) {}
    const l = $("span", b); l.textContent = "Copied"; b.classList.add("done");
    setTimeout(() => { l.textContent = "Copy"; b.classList.remove("done"); }, 1400);
  }));

  // Click a screenshot to see it larger
  const box = document.createElement("div"); box.className = "lightbox"; document.body.appendChild(box);
  $$("[data-zoom]").forEach((s) => s.addEventListener("click", () => {
    box.innerHTML = ""; box.appendChild($("img", s).cloneNode()); requestAnimationFrame(() => box.classList.add("on"));
  }));
  box.addEventListener("click", () => box.classList.remove("on"));
  box.addEventListener("transitionend", () => { if (!box.classList.contains("on")) box.innerHTML = ""; });

  // Back: return to the list where you were, if you came from it
  const back = $(".back");
  if (back && document.referrer.startsWith(location.origin) && history.length > 1)
    back.addEventListener("click", (e) => { e.preventDefault(); history.back(); });

  // Header line after scrolling, reading progress, "On this page" highlight
  const hdr = $("header"), art = $("article"), bar = $(".progress");
  const onScroll = () => {
    hdr.classList.toggle("scrolled", scrollY > 8);
    if (!art || !bar) return;
    const r = art.getBoundingClientRect(), total = art.offsetHeight - innerHeight;
    bar.style.width = Math.max(0, Math.min(100, (-r.top + 60) / Math.max(1, total) * 100)) + "%";
    let cur = null; $$("article h2[id]").forEach((h) => { if (h.getBoundingClientRect().top < 120) cur = h.id; });
    $$(".toc a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + cur));
  };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // Home: show one platform when the CTF menu sends ?p=
  const plat = new URLSearchParams(location.search).get("p");
  if (plat && $(".cards")) {
    let n = 0; $$(".card").forEach((c) => { c.hidden = c.dataset.platform !== plat; if (!c.hidden) n++; });
    $("#cnt").textContent = n; const pl = $(".hero .plats"); if (pl) pl.textContent = plat; $("#empty").hidden = n > 0;
  }

  // CTF menu: hover opens it (CSS); click toggles it; outside click / Escape closes it
  const dd = $(".dd");
  if (dd) {
    $(".ddb", dd).addEventListener("click", (e) => { e.stopPropagation(); dd.classList.toggle("open"); });
    addEventListener("click", () => dd.classList.remove("open"));
  }

  // Search: opens over the page (button or "/"), arrows + Enter to pick
  const S = $(".search"), q = $("#sq"), res = $(".sres");
  const data = JSON.parse($("#sdata").textContent);
  let sel = 0;
  const draw = () => {
    const s = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const hits = data.filter((d) => s.every((w) => d.k.includes(w)));
    sel = Math.min(sel, Math.max(0, hits.length - 1));
    res.innerHTML = hits.length ? hits.map((d, i) => `<li><a href="${d.u}"${i === sel ? ' class="on"' : ""}>${d.t}<span>${d.p} · ${d.d}</span></a></li>`).join("")
      : `<li class="none">Nothing matches that.</li>`;
  };
  const open = () => { S.hidden = false; q.value = ""; sel = 0; draw(); q.focus(); };
  const close = () => { S.hidden = true; };
  $(".sbtn").addEventListener("click", open);
  S.addEventListener("click", (e) => { if (e.target === S) close(); });
  q.addEventListener("input", () => { sel = 0; draw(); });
  q.addEventListener("keydown", (e) => {
    const n = $$("a", res).length;
    if (e.key === "ArrowDown") { sel = Math.min(n - 1, sel + 1); draw(); e.preventDefault(); }
    if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    if (e.key === "Enter") { const a = $$("a", res)[sel]; if (a) location.href = a.href; }
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") { close(); box.classList.remove("on"); if (dd) dd.classList.remove("open"); }
    if (e.key === "/" && S.hidden && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); open(); }
  });

  // Moving background: slow grey mist with a faint warm glow (WebGL). Paused in hidden tabs; one still frame if reduced motion.
  (() => {
    const cv = $(".bg"); if (!cv) return;
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false }); if (!gl) return cv.remove();
    const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    const fs = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r;uniform float t;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float v=0.,a=.5;for(int k=0;k<5;k++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){vec2 u=gl_FragCoord.xy/r.y;
float q=fb(u*1.3+vec2(t*.018,-t*.012));
float f=fb(u*1.9+q*1.7+vec2(-t*.024,t*.016));
vec3 c=vec3(.031)+vec3(.11,.12,.125)*smoothstep(.34,.98,f)+vec3(.93,.42,.30)*.06*smoothstep(.5,.95,q*f*1.7);
vec2 v=gl_FragCoord.xy/r-.5;c*=1.-.45*dot(v,v);
c+=(h(gl_FragCoord.xy+fract(t)*97.)-.5)/255.;gl_FragColor=vec4(c,1.);}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return cv.remove();
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(pr, "r"), uT = gl.getUniformLocation(pr, "t");
    const size = () => { const k = 0.5; cv.width = Math.ceil(innerWidth * k); cv.height = Math.ceil(innerHeight * k); gl.viewport(0, 0, cv.width, cv.height); };
    size(); addEventListener("resize", size);
    const t0 = performance.now() - 60000; let last = 0, raf = 0;
    const draw = (now) => { gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, ((now - t0) / 1000) % 3000); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const loop = (now) => { raf = requestAnimationFrame(loop); if (now - last < 33) return; last = now; draw(now); };
    if (still) { draw(performance.now()); addEventListener("resize", () => draw(performance.now())); return; }
    raf = requestAnimationFrame(loop);
    document.addEventListener("visibilitychange", () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(loop); });
  })();

  // Jump smoothly to a section or step, then flash it
  const flash = (el) => { if (!el) return; el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); };
  const go = (id, push) => {
    const el = document.getElementById(id); if (!el) return;
    if (push) history.replaceState(null, "", "#" + id);
    el.scrollIntoView({ behavior: still ? "instant" : "smooth", block: "start" });
    setTimeout(() => flash(el), still ? 0 : 500);
  };
  $$('.toc a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); go(a.getAttribute("href").slice(1), true); }));
  if (location.hash) setTimeout(() => go(decodeURIComponent(location.hash.slice(1)), false), 300);

  // Copy a link to one step
  const toast = document.createElement("div"); toast.className = "toast"; document.body.appendChild(toast);
  let tt;
  $$(".slink").forEach((a) => a.addEventListener("click", async (e) => {
    e.preventDefault();
    const id = a.getAttribute("href").slice(1), url = location.origin + location.pathname + "#" + id;
    let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch (_) {}
    toast.textContent = ok ? "Link to this step copied" : url;
    history.replaceState(null, "", "#" + id); flash(document.getElementById(id));
    toast.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove("on"), 1800);
  }));
})();
