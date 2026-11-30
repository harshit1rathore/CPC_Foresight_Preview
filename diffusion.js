/* Knowledge diffusion views for a CPC subclass: subclass-level versions of
   ripple_viewer.html (radial rings), year_timeline_tree.html (timeline) and
   citation_network_viewer.html (where ideas came from / where they went).
   Node = a CPC subclass. Link = one field cites another more than expected.
   Colour: hue fixed per CPC section, shade by subclass (patent_colors_1.py). */
"use strict";

const DIFF = { view: "ripple", layout: "free" };
const SECTION_ORDER = ["A", "B", "C", "D", "E", "F", "G", "H", "Y"];
const SECTION_NAMES = {
  A: "Human necessities", B: "Operations, transport", C: "Chemistry, metallurgy", D: "Textiles, paper",
  E: "Fixed constructions", F: "Mechanical engineering", G: "Physics", H: "Electricity", Y: "Emerging cross-sectional",
};
const HOP_NAMES = { 1: "build on it directly", 2: "second generation", 3: "third generation" };

function cssv(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function escH(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
const pctD = (x, d = 1) => (x === null || x === undefined || !isFinite(x)) ? "–" : (x * 100).toFixed(d) + "%";
const sectionOf = (n) => (SECTION_ORDER.includes(n.section) ? n.section : "?");

function renderDiffusion() {
  const d = S.data && S.data.diffusion;
  const wrap = document.getElementById("diff-canvas");
  if (!wrap) return;
  const svgEl = document.getElementById("diff-svg");
  d3.select(svgEl).selectAll("*").remove();
  document.getElementById("diff-legend").replaceChildren();
  if (!d || !d.forward) {
    document.getElementById("diff-takeaway").textContent = "Diffusion data not built yet (re-run 06_build_insights.py).";
    return;
  }
  document.getElementById("diff-takeaway").replaceChildren(...takeaway(d));
  document.querySelectorAll("#diff-layout button").forEach((b) => b.classList.toggle("on", b.dataset.l === DIFF.layout));
  document.querySelectorAll("#diff-view button").forEach((b) => b.classList.toggle("on", b.dataset.v === DIFF.view));
  document.getElementById("diff-layout").style.visibility = DIFF.view === "flow" ? "hidden" : "visible";
  if (DIFF.view === "ripple") drawRipple(svgEl, d);
  else if (DIFF.view === "timeline") drawTimeline(svgEl, d);
  else drawFlow(svgEl, d);
  drawDiffLegend(d);
}

function takeaway(d) {
  const s = d.summary, code = d.seed.id;
  const fc = (S.data.forecast.filing_share || []).find((r) => r.h === 4);
  const b = (t) => { const e = document.createElement("b"); e.textContent = t; return e; };
  const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const parts = [b(code), ` is built on directly by ${pl(s.direct_users, "field")}, and its knowledge reaches `,
    b(`${s.fields_reached} fields across ${s.sections_reached} CPC sections`), ". "];
  if (s.rising || s.falling) parts.push(`By ${fc ? fc.quarter : "next year"}, `, b(`${s.rising} of its direct users`),
    ` are forecast to rely on it more and ${s.falling} less. `);
  if (s.recent_arrivals) parts.push(`${pl(s.recent_arrivals, "field")} started building on it in the last five years. `);
  parts.push(`${pl(s.threats, "possible threat")} and ${pl(s.white_spaces, "white space")} are marked.`);
  return parts;
}

// ------------------------------------------------------------------ shared
function nodeTip(n, d) {
  const lines = [`<div class="t-title">${escH(n.id)} · ${escH(n.title)}</div>`,
    `<div class="t-meta">${escH(n.section)} — ${escH(SECTION_NAMES[n.section] || "")}</div>`];
  if (n.role === "seed") lines.push(`<div class="t-meta">The subclass you are viewing</div>`);
  else if (n.kind === "white_space") lines.push(`<div class="t-meta">White space: not linked today; ${pctD(n.p, 0)} chance of a new link by ${escH(n.quarter)}</div>`);
  else if (n.kind === "rising_pull") lines.push(`<div class="t-meta">Forecast to start relying on ${escH(d.seed.id)}: ${pctD(n.share_now, 2)} → ${pctD(n.share_forecast, 2)} of its citations by ${escH(n.quarter)}</div>`);
  else {
    const since = n.arrival_before_window ? `${d.years[0]} or earlier` : (n.arrival_year ?? "?");
    const verb = n.side === "backward" ? `${escH(n.parent)} builds on it` : `builds on ${escH(n.parent)}`;
    lines.push(`<div class="t-meta">${verb} since ${since} · ${HOP_NAMES[n.hop] || "hop " + n.hop}</div>`);
    lines.push(`<div class="t-meta">${pctD(n.share)} of ${n.side === "backward" ? escH(n.parent) + "'s" : "its"} citations go there (${num(n.rca, 1)}× expected)</div>`);
    if (n.share_trend_h4 !== null && n.share_trend_h4 !== undefined) lines.push(`<div class="t-meta">Forecast for that link: ${n.share_trend_h4 >= 0 ? "+" : ""}${pctD(n.share_trend_h4, 0)} by the end of next year</div>`);
  }
  if (n.disruptive_share !== null && n.disruptive_share !== undefined) lines.push(`<div class="t-meta">Highly disruptive share: ${pctD(n.disruptive_share)} (field average 10%)</div>`);
  if (n.growth_h4 !== null && n.growth_h4 !== undefined) lines.push(`<div class="t-meta">Filing share forecast: ${n.growth_h4 >= 0 ? "+" : ""}${pctD(n.growth_h4, 0)} in a year</div>`);
  if (n.threat) lines.push(`<div class="t-meta"><b>Marked as a possible threat</b></div>`);
  if (n.opportunity) lines.push(`<div class="t-meta"><b>Marked as an opportunity</b></div>`);
  return lines.join("");
}

function attachTip(sel, d) {
  const tip = document.getElementById("diff-tip"), wrap = document.getElementById("diff-canvas");
  sel.style("cursor", (n) => (n.role === "seed" ? "default" : "pointer"))
    .on("mouseenter", (ev, n) => { tip.innerHTML = nodeTip(n.data || n, d); tip.hidden = false; })
    .on("mousemove", (ev) => {
      const r = wrap.getBoundingClientRect();
      tip.style.left = Math.min(ev.clientX - r.left + 14, r.width - 260) + "px";
      tip.style.top = (ev.clientY - r.top + 10) + "px";
    })
    .on("mouseleave", () => { tip.hidden = true; })
    .on("click", (ev, n) => { const x = n.data || n; if (x.role !== "seed" && x.id) go(x.id); });
}

function nodeStyle(sel) {
  sel.attr("fill", (n) => (n.data || n).color)
    .attr("stroke", (n) => { const x = n.data || n; return x.role === "seed" ? cssv("--ink") : x.threat ? cssv("--s2") : x.opportunity ? cssv("--s3") : cssv("--surface"); })
    .attr("stroke-width", (n) => { const x = n.data || n; return x.role === "seed" ? 3 : (x.threat || x.opportunity) ? 3 : 1.5; })
    .attr("stroke-dasharray", (n) => ((n.data || n).kind ? "3 2" : null))
    .attr("fill-opacity", (n) => ((n.data || n).kind ? 0.55 : 1));
}

// Size within each ring: direct links naturally carry a small share of a big
// field's citations, so a single scale would make the most important ring tiny.
function sizeScale(d) {
  const nodes = [...d.forward.nodes, ...d.backward.nodes];
  const maxBy = new Map();
  nodes.forEach((n) => maxBy.set(n.side + n.hop, Math.max(maxBy.get(n.side + n.hop) || 0, n.share || 0)));
  const sc = d3.scaleSqrt().domain([0, 1]).range([5, 17]).clamp(true);
  return (n) => sc((n.share || 0) / (maxBy.get(n.side + n.hop) || 1));
}

function trendGlyph(n) {
  if (n.hop !== 1 || n.share_trend_h4 === null || n.share_trend_h4 === undefined) return "";
  return n.share_trend_h4 > 0.05 ? " ▲" : n.share_trend_h4 < -0.05 ? " ▼" : "";
}

function zoomable(svg, g, tx = 0, ty = 0) {
  svg.call(d3.zoom().scaleExtent([0.4, 4]).on("zoom", (ev) =>
    g.attr("transform", `translate(${tx + ev.transform.x},${ty + ev.transform.y}) scale(${ev.transform.k})`)));
}

// ------------------------------------------------------------------ ripple
function drawRipple(svgEl, d) {
  const W = 1100, H = 760, cx = W / 2, cy = H / 2;
  const svg = d3.select(svgEl).attr("viewBox", [0, 0, W, H]);
  const g = svg.append("g").attr("transform", `translate(${cx},${cy})`);
  zoomable(svg, g, cx, cy);
  const nodes = d.forward.nodes, fc = d.forecast || [];
  const maxHop = Math.max(1, d3.max(nodes, (n) => n.hop) || 1);
  const rings = maxHop + (fc.length ? 1 : 0);
  const outer = Math.min(W, H) / 2 - 70;
  // the first ring gets the most room: it holds the fields that matter most
  const ringR = (h) => (h <= 0 ? 0 : rings === 1 ? outer : outer * (0.40 + (h - 1) * 0.60 / (rings - 1)));
  const size = sizeScale(d);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (let h = 1; h <= rings; h++) {
    const isFc = fc.length && h === rings;
    g.append("circle").attr("r", ringR(h)).attr("fill", "none").attr("stroke", cssv("--grid"))
      .attr("stroke-dasharray", isFc ? "4 4" : null);
    if (!reduce) g.append("circle").attr("class", "ripple-ring").attr("r", ringR(h)).attr("fill", "none")
      .attr("stroke", cssv("--axis")).attr("stroke-width", 1.2).style("animation-delay", `${(h / rings) * 1.2}s`);
    const ang = -Math.PI / 2 - 0.42;
    g.append("text").attr("class", "ring-label halo").attr("text-anchor", "end")
      .attr("x", ringR(h) * Math.cos(ang)).attr("y", ringR(h) * Math.sin(ang) - 4)
      .text(isFc ? `forecast: new links by ${fc[0].quarter}` : (HOP_NAMES[h] || `hop ${h}`));
  }
  let pos;
  if (DIFF.layout === "grouped") pos = groupedRadial(d, ringR, rings, g, outer);
  else pos = freeRadial(d, ringR, maxHop, rings);
  // links
  const linkData = nodes.map((n) => ({ s: n.parent, t: n.id, cross: sectionByIdOf(d, n.parent) !== n.section }))
    .concat(fc.map((n) => ({ s: d.seed.id, t: n.id, fc: true })));
  g.append("g").selectAll("path").data(linkData.filter((l) => pos.has(l.s) && pos.has(l.t))).join("path")
    .attr("d", (l) => { const a = pos.get(l.s), b = pos.get(l.t); return `M${a.x},${a.y}Q${(a.x + b.x) / 2 * 0.9},${(a.y + b.y) / 2 * 0.9} ${b.x},${b.y}`; })
    .attr("fill", "none").attr("stroke", (l) => (l.cross && DIFF.layout === "grouped" ? cssv("--s4") : cssv("--axis")))
    .attr("stroke-width", (l) => (l.fc ? 1 : 1.2)).attr("stroke-dasharray", (l) => (l.fc ? "3 3" : null)).attr("opacity", 0.8);
  const all = [d.seed, ...nodes, ...fc];
  const ng = g.append("g").selectAll("g").data(all.filter((n) => pos.has(n.id))).join("g")
    .attr("transform", (n) => `translate(${pos.get(n.id).x},${pos.get(n.id).y})`);
  ng.append("circle").attr("r", (n) => (n.role === "seed" ? 24 : n.kind ? 7 : size(n))).call(nodeStyle);
  ng.append("text").attr("class", (n) => (n.role === "seed" ? "seed-label" : "node-label"))
    .attr("dy", (n) => (n.role === "seed" ? 4 : -((n.kind ? 7 : size(n)) + 4)))
    .attr("text-anchor", "middle").attr("fill", (n) => (n.role === "seed" ? "#fff" : cssv("--ink")))
    .attr("font-weight", (n) => (n.role === "seed" || n.hop === 1 ? 600 : 400))
    .text((n) => n.id + trendGlyph(n));
  attachTip(ng, d);
}

function sectionByIdOf(d, id) {
  if (id === d.seed.id) return d.seed.section;
  const n = d.forward.nodes.find((x) => x.id === id);
  return n ? n.section : null;
}

function freeRadial(d, ringR, maxHop, rings) {
  const byId = new Map(d.forward.nodes.map((n) => [n.id, { ...n, children: [] }]));
  const root = { ...d.seed, children: [] };
  byId.forEach((n) => { const p = n.parent === d.seed.id ? root : byId.get(n.parent); (p || root).children.push(n); });
  const h = d3.hierarchy(root);
  d3.tree().size([2 * Math.PI, 1]).separation((a, b) => (a.parent === b.parent ? 1 : 1.5) / Math.max(a.depth, 1))(h);
  const pos = new Map();
  h.each((n) => { const r = ringR(n.depth); pos.set(n.data.id, { x: r * Math.sin(n.x), y: -r * Math.cos(n.x) }); });
  const fc = d.forecast || [];
  fc.forEach((n, i) => {
    const a = (i + 0.5) / fc.length * 2 * Math.PI + 0.3;
    pos.set(n.id, { x: ringR(rings) * Math.sin(a), y: -ringR(rings) * Math.cos(a) });
  });
  return pos;
}

function groupedRadial(d, ringR, rings, g, outer) {
  const all = [...d.forward.nodes, ...(d.forecast || [])];
  const slots = SECTION_ORDER, slotA = 2 * Math.PI / slots.length, gap = slotA * 0.1, slotW = slotA - gap;
  const start = (sec) => -Math.PI / 2 + slots.indexOf(sec) * slotA + gap / 2;
  slots.forEach((sec) => {
    const a0 = start(sec) - gap / 2;
    g.append("line").attr("x1", 0).attr("y1", 0).attr("x2", outer * 1.06 * Math.cos(a0)).attr("y2", outer * 1.06 * Math.sin(a0))
      .attr("stroke", cssv("--grid"));
    const mid = start(sec) + slotW / 2;
    g.append("text").attr("class", "section-label").attr("x", (outer + 26) * Math.cos(mid)).attr("y", (outer + 26) * Math.sin(mid))
      .attr("text-anchor", "middle").attr("dominant-baseline", "middle").text(sec);
  });
  const byClass = new Map(slots.map((s) => [s, [...new Set(all.filter((n) => n.section === s).map((n) => n.cls))].sort()]));
  const seen = new Map(), pos = new Map([[d.seed.id, { x: 0, y: 0 }]]);
  all.forEach((n) => {
    const sec = sectionOf(n) === "?" ? "Y" : n.section, cl = byClass.get(sec) || [];
    let a = start(sec) + (cl.indexOf(n.cls) + 0.5) / Math.max(cl.length, 1) * slotW;
    const r = ringR(n.kind ? rings : n.hop), key = `${sec}|${n.cls}|${r}`, c = seen.get(key) || 0;
    seen.set(key, c + 1);
    let rr = r;
    if (c) {
      // spread same-class fields along the ring by ~22px of arc, staying inside the wedge
      const lo = start(sec) + 0.02, hi = start(sec) + slotW - 0.02;
      a = Math.min(hi, Math.max(lo, a + (c % 2 ? -1 : 1) * Math.ceil(c / 2) * 22 / Math.max(r, 40)));
      rr = r + (c % 2 ? 9 : -9);
    }
    pos.set(n.id, { x: rr * Math.cos(a), y: rr * Math.sin(a) });
  });
  return pos;
}

// ------------------------------------------------------------------ timeline
function drawTimeline(svgEl, d) {
  const W = 1100, H = 760, m = { top: 50, right: 30, bottom: 30, left: 60 };
  const svg = d3.select(svgEl).attr("viewBox", [0, 0, W, H]);
  const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
  const fc = d.forecast || [];
  const fcYear = (q) => +q.slice(0, 4) + (+q.slice(5) - 1) / 4;
  const yMin = d.years[0], yMax = fc.length ? Math.ceil(d3.max(fc, (n) => fcYear(n.quarter)) + 0.5) : d.years[1] + 1;
  const y = d3.scaleLinear().domain([yMin - 2, yMax]).range([0, ih]);
  const yearOf = (n) => (n.role === "seed" ? yMin - 2 : n.kind ? fcYear(n.quarter) : (n.arrival_year ?? yMin));
  // grid
  for (let yr = Math.ceil(yMin / 5) * 5; yr <= yMax; yr += 5) {
    g.append("line").attr("x1", 0).attr("x2", iw).attr("y1", y(yr)).attr("y2", y(yr)).attr("stroke", cssv("--grid"));
    g.append("text").attr("class", "ring-label").attr("x", -8).attr("y", y(yr) + 4).attr("text-anchor", "end").text(yr);
  }
  g.append("rect").attr("x", 0).attr("width", iw).attr("y", y(d.years[1] + 1)).attr("height", Math.max(0, y(yMax) - y(d.years[1] + 1)))
    .attr("fill", cssv("--wash")).attr("opacity", 0.7);
  g.append("text").attr("class", "ring-label").attr("x", iw - 6).attr("y", y(d.years[1] + 1) + 14).attr("text-anchor", "end")
    .text(fc.length ? "citations still arriving · forecast new links at the bottom" : "citations still arriving");
  g.append("text").attr("class", "ring-label").attr("x", -8).attr("y", y(yMin) + 4).attr("text-anchor", "end").text(`≤${yMin}`);
  const nodes = d.forward.nodes, all = [d.seed, ...nodes, ...fc];
  const pos = new Map();
  const plot = g.append("g");                 // drawn after the background bands so dots sit on top
  svg.call(d3.zoom().scaleExtent([0.4, 4]).on("zoom", (ev) => plot.attr("transform", ev.transform)));
  if (DIFF.layout === "grouped") {
    const slots = SECTION_ORDER, colW = iw / slots.length, usable = colW * 0.86;
    slots.forEach((s, i) => {
      if (i) g.append("line").attr("x1", i * colW).attr("x2", i * colW).attr("y1", -20).attr("y2", ih).attr("stroke", cssv("--grid"));
      g.append("text").attr("class", "section-label").attr("x", i * colW + colW / 2).attr("y", -26).attr("text-anchor", "middle").text(s);
    });
    const byClass = new Map(slots.map((s) => [s, [...new Set(all.filter((n) => n.section === s && n.role !== "seed").map((n) => n.cls))].sort()]));
    const seen = new Map();
    all.forEach((n) => {
      if (n.role === "seed") { pos.set(n.id, { x: slots.indexOf(n.section) * colW + colW / 2, y: y(yearOf(n)) }); return; }
      const sec = slots.includes(n.section) ? n.section : "Y", cl = byClass.get(sec);
      let x = slots.indexOf(sec) * colW + colW * 0.07 + (cl.indexOf(n.cls) + 0.5) / cl.length * usable;
      const yy = y(yearOf(n)), key = `${sec}|${Math.round(yy / 14)}`, c = seen.get(key) || 0;
      seen.set(key, c + 1);
      x += (c % 2 ? -1 : 1) * Math.ceil(c / 2) * 16;
      pos.set(n.id, { x, y: yy + (c ? (c % 3) * 4 : 0) });
    });
  } else {
    const byId = new Map(nodes.map((n) => [n.id, { ...n, children: [] }]));
    const root = { ...d.seed, children: [] };
    byId.forEach((n) => { const p = n.parent === d.seed.id ? root : byId.get(n.parent); (p || root).children.push(n); });
    fc.forEach((n) => root.children.push({ ...n, children: [] }));
    const h = d3.hierarchy(root);
    d3.tree().size([iw, ih])(h);
    h.each((n) => pos.set(n.data.id, { x: n.x, y: y(yearOf(n.data)) }));
  }
  const links = nodes.map((n) => ({ s: n.parent, t: n.id })).concat(fc.map((n) => ({ s: d.seed.id, t: n.id, fc: true })));
  plot.append("g").selectAll("path").data(links.filter((l) => pos.has(l.s) && pos.has(l.t))).join("path")
    .attr("d", (l) => d3.linkVertical()({ source: [pos.get(l.s).x, pos.get(l.s).y], target: [pos.get(l.t).x, pos.get(l.t).y] }))
    .attr("fill", "none").attr("stroke", cssv("--axis")).attr("stroke-dasharray", (l) => (l.fc ? "3 3" : null)).attr("opacity", 0.8);
  const size = sizeScale(d);
  const ng = plot.append("g").selectAll("g").data(all.filter((n) => pos.has(n.id))).join("g")
    .attr("transform", (n) => `translate(${pos.get(n.id).x},${pos.get(n.id).y})`);
  ng.append("circle").attr("r", (n) => (n.role === "seed" ? 18 : n.kind ? 6 : size(n) * 0.8)).call(nodeStyle);
  // alternate labels above / below so a crowded year row stays legible
  const rowCount = new Map();
  ng.append("text").attr("class", (n) => (n.role === "seed" ? "seed-label" : "node-label"))
    .attr("x", 0).attr("text-anchor", "middle")
    .attr("dy", (n) => {
      if (n.role === "seed") return 4;
      const k = Math.round(pos.get(n.id).y / 12), c = rowCount.get(k) || 0;
      rowCount.set(k, c + 1);
      const r = (n.kind ? 6 : size(n) * 0.8) + 5;
      return c % 2 ? r + 9 : -r;
    })
    .attr("fill", (n) => (n.role === "seed" ? "#fff" : cssv("--ink"))).text((n) => n.id + trendGlyph(n));
  attachTip(ng, d);
}

// ------------------------------------------------------------------ knowledge flow
function drawFlow(svgEl, d) {
  const W = 1100, H = 700;
  const svg = d3.select(svgEl).attr("viewBox", [0, 0, W, H]);
  const g = svg.append("g");
  zoomable(svg, g);
  const back = d.backward.nodes.map((n) => ({ ...n, key: "b:" + n.id }));
  const fwd = d.forward.nodes.map((n) => ({ ...n, key: "f:" + n.id }));
  const maxB = d3.max(back, (n) => n.hop) || 1, maxF = d3.max(fwd, (n) => n.hop) || 1;
  const cols = maxB + 1 + maxF, colW = (W - 160) / Math.max(cols - 1, 1);
  const xOf = (side, hop) => 80 + (side === "b" ? (maxB - hop) : side === "s" ? maxB : maxB + hop) * colW;
  g.append("text").attr("class", "axis-label").attr("x", 20).attr("y", 24).text("← where its ideas come from");
  g.append("text").attr("class", "axis-label").attr("x", W - 20).attr("y", 24).attr("text-anchor", "end").text("where its ideas go →");
  const pos = new Map([["s:" + d.seed.id, { x: xOf("s", 0), y: H / 2 }]]);
  const place = (arr, side, maxHop) => {
    for (let h = 1; h <= maxHop; h++) {
      const col = arr.filter((n) => n.hop === h);
      const parentY = (n) => (pos.get((h === 1 ? "s:" : side + ":") + n.parent) || { y: H / 2 }).y;
      col.sort((a, b) => parentY(a) - parentY(b));
      col.forEach((n, i) => pos.set(n.key, { x: xOf(side, h), y: 60 + (i + 0.5) * (H - 90) / col.length }));
    }
  };
  place(back, "b", maxB); place(fwd, "f", maxF);
  const links = back.map((n) => ({ s: n.hop === 1 ? "s:" + n.parent : "b:" + n.parent, t: n.key, n, side: "b" }))
    .concat(fwd.map((n) => ({ s: n.hop === 1 ? "s:" + n.parent : "f:" + n.parent, t: n.key, n, side: "f" })));
  const maxBy = new Map();
  links.forEach((l) => maxBy.set(l.side + l.n.hop, Math.max(maxBy.get(l.side + l.n.hop) || 0, l.n.share || 0)));
  const wsc = d3.scaleSqrt().domain([0, 1]).range([0.8, 9]).clamp(true);
  const wid = (l) => wsc((l.n.share || 0) / (maxBy.get(l.side + l.n.hop) || 1));
  const seedSec = d.seed.section;
  g.append("g").selectAll("path").data(links.filter((l) => pos.has(l.s) && pos.has(l.t))).join("path")
    .attr("d", (l) => d3.linkHorizontal()({ source: [pos.get(l.s).x, pos.get(l.s).y], target: [pos.get(l.t).x, pos.get(l.t).y] }))
    .attr("fill", "none").attr("stroke", (l) => (l.n.section !== seedSec && l.n.hop === 1 ? cssv("--s4") : cssv("--axis")))
    .attr("stroke-width", (l) => wid(l)).attr("opacity", 0.55);
  // node border = disruption relative to the cohort expectation (10%)
  const cdCol = d3.scaleDiverging([0.04, 0.10, 0.18], (t) => d3.interpolateRdBu(1 - t)).clamp(true);
  const all = [{ ...d.seed, key: "s:" + d.seed.id }, ...back, ...fwd];
  const ng = g.append("g").selectAll("g").data(all.filter((n) => pos.has(n.key))).join("g")
    .attr("transform", (n) => `translate(${pos.get(n.key).x},${pos.get(n.key).y})`);
  ng.append("circle").attr("r", (n) => (n.role === "seed" ? 22 : 9)).attr("fill", (n) => n.color)
    .attr("stroke", (n) => (n.disruptive_share === null || n.disruptive_share === undefined ? cssv("--axis") : cdCol(n.disruptive_share)))
    .attr("stroke-width", (n) => (n.role === "seed" ? 5 : 4));
  ng.append("text").attr("class", (n) => (n.role === "seed" ? "seed-label" : "node-label"))
    .attr("text-anchor", (n) => (n.role === "seed" ? "middle" : n.side === "backward" ? "end" : "start"))
    .attr("x", (n) => (n.role === "seed" ? 0 : n.side === "backward" ? -14 : 14)).attr("dy", (n) => (n.role === "seed" ? 4 : 4))
    .attr("fill", (n) => (n.role === "seed" ? "#fff" : cssv("--ink"))).attr("font-weight", (n) => (n.hop === 1 || n.role === "seed" ? 600 : 400))
    .text((n) => n.id + (n.hop === 1 && n.role !== "seed" ? "  " + shortTitle(n.title) : "") + trendGlyph(n));
  attachTip(ng, d);
}

function shortTitle(t) { t = String(t || "").split(/[;,(]/)[0].trim(); return t.length > 24 ? t.slice(0, 23).replace(/\s+\S*$/, "") + "…" : t; }

// ------------------------------------------------------------------ legend
function drawDiffLegend(d) {
  const box = document.getElementById("diff-legend");
  const chip = (swatch, text) => { const s = document.createElement("span"); s.append(swatch, text); return s; };
  const dot = (style) => { const e = document.createElement("span"); e.className = "k"; e.setAttribute("style", style); return e; };
  if (DIFF.view === "flow") {
    box.append(chip(dot(`background:${cssv("--surface")};border:3px solid #b2182b`), "red border: more disruptive than the 10% average"),
      chip(dot(`background:${cssv("--surface")};border:3px solid #2166ac`), "blue border: less disruptive"),
      chip(dot(`background:${cssv("--s4")}`), "link crosses into another CPC section"),
      chip(document.createTextNode(""), "Link width = how much of the citing field's knowledge comes from the cited one. ▲▼ forecast change of a direct link."));
    return;
  }
  const secs = [...new Set([d.seed, ...d.forward.nodes].map((n) => n.section))].filter((s) => SECTION_ORDER.includes(s)).sort();
  secs.forEach((s) => {
    const n = [d.seed, ...d.forward.nodes].find((x) => x.section === s);
    box.append(chip(dot(`background:${n.color}`), `${s} ${SECTION_NAMES[s]}`));
  });
  box.append(chip(dot(`background:${cssv("--surface")};border:3px solid ${cssv("--s2")}`), "possible threat"),
    chip(dot(`background:${cssv("--surface")};border:3px solid ${cssv("--s3")}`), "opportunity"),
    chip(dot(`background:${cssv("--surface")};border:2px dashed ${cssv("--ink-2")}`), "forecast: white space or new user"),
    chip(document.createTextNode(""), "Size = how much the field relies on the one it builds on. ▲▼ forecast change of a direct link."));
}

function setupDiffusionControls() {
  document.querySelectorAll("#diff-view button").forEach((b) => b.addEventListener("click", () => { DIFF.view = b.dataset.v; renderDiffusion(); }));
  document.querySelectorAll("#diff-layout button").forEach((b) => b.addEventListener("click", () => { DIFF.layout = b.dataset.l; renderDiffusion(); }));
}
