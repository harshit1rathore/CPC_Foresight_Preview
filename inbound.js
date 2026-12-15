/* "Where change in this field is coming from" -- inbound sources of patents, ideas and disruption.
   Data: S.data.inbound (written by pipeline/10_inbound_serving.py). Helpers from app.js. */
"use strict";

const IN = { sort: "disruption", sel: null, subOpen: null };
const isTag = (c) => typeof c === "string" && c[0] === "Y";   // Y-codes are cross-cutting tags, not technology fields
const tagNote = (s) => isTag(s.code) ? " (cross-cutting tag)" : "";

const times = (x) => (x === null || x === undefined || !isFinite(x)) ? "–" : "×" + (x >= 10 ? x.toFixed(0) : x.toFixed(1));
const shortT = (t, n = 46) => !t ? "" : (t.length > n ? t.slice(0, n - 1) + "…" : t);
// observed share of highly disruptive patents over every final year, shown only with enough evidence
const disrOf = (s) => ((s.disruption_n || 0) >= 3 && s.disruption_rate !== null && s.disruption_rate !== undefined) ? s.disruption_rate : null;
const clearlyDisruptive = (s) => disrOf(s) !== null && (s.disruption_lo || 0) > 0.10;
const gRel = (s) => (s.growth_rel !== null && s.growth_rel !== undefined) ? s.growth_rel : s.growth;

function inSorted(src) {
  const a = [...src];
  if (IN.sort === "speed") a.sort((x, y) => (gRel(y) || 0) - (gRel(x) || 0));
  else if (IN.sort === "disruption") a.sort((x, y) => (disrOf(y) === null ? -1 : y.disruption_lo || 0) - (disrOf(x) === null ? -1 : x.disruption_lo || 0));
  return a;  // "size": already ranked by share of arriving applications + citations
}

function renderInbound() {
  const card = $("in-card"), d = S.data.inbound;
  if (!d || !d.sources || !d.sources.length) { card.hidden = true; return; }
  card.hidden = false;
  $("in-title").textContent = `Where change in ${S.data.code} is coming from`;
  if (!IN.sel || !d.sources.some((s) => s.code === IN.sel)) IN.sel = d.sources[0].code;
  inTakeaway(d);
  drawInBubble(d);
  renderInList(d);
  renderSubs(d);
  renderInDetail(d);
  renderInMethod(d);
}

function inTakeaway(d) {
  const p = $("in-takeaway"); p.replaceChildren();
  const code = S.data.code, src = d.sources, w = d.windows;
  const fy = d.final_until.F, k = d.years.indexOf(fy);
  const out = k >= 0 ? d.outside_share[k] : null;
  const b = (t) => el("b", { text: t });
  const sizable = src.filter((s) => (s.share_filings || 0) >= 0.01 || (s.share_ideas || 0) >= 0.01);
  const dis = src.filter(clearlyDisruptive).sort((x, y) => (y.disruption_lo || 0) - (x.disruption_lo || 0));
  const ew = `${2002}–${d.final_until.E}`;
  if (dis.length) {
    const top = dis[0];
    p.append("Clearest disruptor: ", b(top.code), ` (${isTag(top.code) ? "cross-cutting tag: " : ""}${shortT(top.title, 50)}): ${pct(top.disruption_rate, 0)} of its patents that build on ${code} work ` +
      `are highly disruptive, ${num(top.disruption_rate / 0.1, 1)}× the 10% average (${ew}, range ${pct(top.disruption_lo, 0)}–${pct(top.disruption_hi, 0)}). `);
    if (dis.length > 1) p.append(`Also clearly above average: ${dis.slice(1, 4).map((x) => x.code).join(", ")}. `);
  } else p.append(`No source is clearly more disruptive than the 10% average (${ew}). `);
  const sb = (d.substitutes || [])[0];
  if (sb) p.append("Strongest substitute: ", b(sb.code), ` (${shortT(sb.title, 44)}): its patents read like ${code}'s (#${sb.similarity_rank} closest field) ` +
    `and its share of US filings grew ${times(sb.growth)} against ${times(sb.growth_target)} for ${code} (${d.substitute_window[0][0]}–${String(d.substitute_window[0][1]).slice(2)} → ` +
    `${d.substitute_window[1][0]}–${String(d.substitute_window[1][1]).slice(2)})` + (sb.builds_on < 1 ? `, while barely citing ${code}. ` : `. `));
  if (out !== null) p.append(`${pct(out, 0)} of applications filed into ${code} in ${fy} had their main classification in another field. `);
  const big = src.slice(0, 3).map((s) => s.code);
  p.append("The largest sources are ", b(big.join(", ")), ". ");
  const fast = [...sizable].sort((x, y) => (gRel(y) || 0) - (gRel(x) || 0))[0];
  if (fast && gRel(fast) > 1.1)
    p.append("Gaining ground fastest: ", b(fast.code), ` (${times(gRel(fast))} against the other sources, estimated ${w.recent_est[0]}–${String(w.recent_est[1]).slice(2)} vs ${w.filings[0]}–${String(w.filings[1]).slice(2)}).`);
}

function drawInBubble(d) {
  const src = d.sources;
  const maxSz = Math.max(...src.map((s) => (s.share_filings || 0) + (s.share_ideas || 0)), 1e-6);
  const keyCodes = new Set([...src.slice(0, 6).map((s) => s.code), ...src.filter(clearlyDisruptive).map((s) => s.code), IN.sel]);
  const pts = src.filter((s) => disrOf(s) !== null).map((s) => ({
    label: { show: keyCodes.has(s.code) },
    value: [Math.max(gRel(s) || 1, 0.1), disrOf(s)],
    name: s.code, s,
    symbolSize: 10 + 38 * Math.sqrt(((s.share_filings || 0) + (s.share_ideas || 0)) / maxSz),
    itemStyle: { color: isTag(s.code) ? "transparent" : s.color, opacity: s.code === IN.sel ? 0.95 : 0.72,
      borderColor: s.code === IN.sel ? css("--ink") : (isTag(s.code) ? s.color : css("--surface")),
      borderWidth: s.code === IN.sel || isTag(s.code) ? 2 : 1, borderType: isTag(s.code) ? "dashed" : "solid" },
  }));
  const xs = pts.map((p) => p.value[0]), ys = pts.map((p) => p.value[1]);
  const o = baseOpt();
  o.grid = { left: 56, right: 24, top: 24, bottom: 48 };
  o.tooltip = { trigger: "item", backgroundColor: css("--surface"), borderColor: css("--border"),
    textStyle: { color: css("--ink"), fontSize: 12 },
    formatter: (p) => { const s = p.data.s; return `<b>${esc(s.code)}</b>${tagNote(s)} ${esc(shortT(s.title, 60))}<br>` +
      `Arriving applications: ${pct(s.share_filings, 1)} of this field's; growth ${times(gRel(s))} against other sources (${times(s.growth)} in absolute terms)<br>` +
      `Citations: ${pct(s.share_ideas, 1)} of this field's go to it<br>` +
      `Highly disruptive: ${pct(s.disruption_rate, 0)} (80% range ${pct(s.disruption_lo, 0)}–${pct(s.disruption_hi, 0)}, ` +
      `${num(s.disruption_n, 0)} patents' worth, ${2002}–${S.data.inbound.final_until.E})`; } };
  o.xAxis = { type: "log", name: "Growth of arriving patents against the field's other sources (×)", nameLocation: "middle", nameGap: 28,
    min: Math.min(0.5, Math.floor(Math.min(...xs) * 0.9 * 10) / 10), max: Math.max(2, Math.ceil(Math.max(...xs) * 1.1 * 2) / 2),
    axisLine: { lineStyle: { color: css("--axis") } }, splitLine: { lineStyle: { color: css("--grid") } },
    axisLabel: { color: css("--muted"), formatter: (v) => "×" + (+v.toFixed(2)) }, nameTextStyle: { color: css("--ink-2") } };
  o.yAxis = { type: "value", name: "Highly disruptive share (2002 to latest final year)", nameTextStyle: { color: css("--ink-2"), align: "left" },
    min: 0, max: Math.max(0.2, Math.ceil(Math.max(...ys) * 1.15 * 20) / 20), splitLine: { lineStyle: { color: css("--grid") } },
    axisLabel: { color: css("--muted"), formatter: (v) => pct(v, 0) } };
  o.series = [{ type: "scatter", data: pts, emphasis: { focus: "self" },
    label: { show: true, position: "right", formatter: (p) => p.name, color: css("--ink-2"), fontSize: 11 },
    labelLayout: { hideOverlap: true },
    markLine: { silent: true, symbol: "none", lineStyle: { color: css("--axis"), type: "dashed" },
      label: { color: css("--muted"), fontSize: 11 },
      data: [{ yAxis: 0.1, label: { formatter: "10% average", position: "insideEndTop" } },
             { xAxis: 1, label: { formatter: "no growth", position: "insideEndTop" } }] } }];
  const c = chart("ch-in-bubble");
  c.setOption(o);
  c.on("click", (p) => { if (p.data && p.data.s) { IN.sel = p.data.s.code; renderInbound(); } });
}

function sparkline(vals, final, color) {
  const w = 90, h = 22, n = vals.length;
  const mx = Math.max(...vals.filter((v) => v !== null), 1e-9);
  const pt = (v, i) => `${(i / Math.max(n - 1, 1)) * w},${h - 2 - (v / mx) * (h - 4)}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`); svg.setAttribute("class", "spark"); svg.setAttribute("aria-hidden", "true");
  const mk = (pts, dash) => { const pl = document.createElementNS(svg.namespaceURI, "polyline");
    pl.setAttribute("points", pts.join(" ")); pl.setAttribute("fill", "none"); pl.setAttribute("stroke", color);
    pl.setAttribute("stroke-width", "1.6"); if (dash) pl.setAttribute("stroke-dasharray", "3 2"); svg.append(pl); };
  const a = [], b = [];
  vals.forEach((v, i) => { if (v === null) return; if (i <= final) a.push(pt(v, i)); if (i >= final) b.push(pt(v, i)); });
  mk(a, false); mk(b, true);
  return svg;
}

function seriesF(d, s) {
  // arriving applications per year from the first filing year: final view, then nowcast/forecast medians
  const ys = d.years.filter((y) => y >= d.first_filing_year);
  const fc = new Map((s.F_fc || []).map((r) => [r.y, r]));
  const allY = [...ys]; for (const r of s.F_fc || []) if (!allY.includes(r.y)) allY.push(r.y);
  const obs = allY.map((y) => { const i = d.years.indexOf(y); return i >= 0 ? s.F[i] : null; });
  const est = allY.map((y) => (y > d.final_until.F && fc.has(y) ? fc.get(y).med : (y <= d.final_until.F ? obs[allY.indexOf(y)] : null)));
  return { allY, obs, est, fc };
}

function renderInList(d) {
  const box = $("in-list"); box.replaceChildren();
  const head = el("div", { class: "in-row in-head" },
    el("span", { text: "Source field" }), el("span", { text: "Arriving", title: "Share of this field's arriving applications (last 3 final years)" }),
    el("span", { text: "Citations", title: "Share of this field's citations going to the source (last 3 final years)" }),
    el("span", { text: "Growth", title: "Estimated last 3 years vs the 3 before, against the field's other sources" }),
    el("span", { text: "Disruptive", title: "Share of its patents building on this field that are highly disruptive (10% = average)" }), el("span", { text: "Arrived" }), el("span", { text: "Trend" }));
  box.append(head);
  for (const s of inSorted(d.sources)) {
    const F = seriesF(d, s);
    const fin = F.allY.indexOf(d.final_until.F);
    const dv = disrOf(s);
    const row = el("button", { class: "in-row" + (s.code === IN.sel ? " on" : ""), onclick: () => { IN.sel = s.code; renderInbound(); } },
      el("span", { class: "src" }, el("i", { class: "dot", style: `background:${s.color}` }),
        el("b", { text: s.code }), isTag(s.code) ? el("span", { class: "tag", text: "tag", title: "Cross-cutting tag (Y section), not a technology field" }) : "",
        el("span", { class: "t", text: shortT(s.title, 40) })),
      el("span", { text: pct(s.share_filings, 1) }),
      el("span", { text: pct(s.share_ideas, 1) }),
      el("span", { class: gRel(s) > 1.1 ? "up" : gRel(s) < 0.9 ? "dn" : "", text: times(gRel(s)),
        title: `${times(s.growth)} in absolute terms; all sources together ${times(s.growth_all)}` }),
      el("span", { class: clearlyDisruptive(s) ? "hot" : "", text: dv === null ? "–" : pct(dv, 0),
        title: dv === null ? "too few patents building on this field to say" : `80% range ${pct(s.disruption_lo, 0)}–${pct(s.disruption_hi, 0)}` }),
      el("span", { text: s.arrival_year ? (s.arrival_before ? `≤${s.arrival_year}` : String(s.arrival_year)) : "not yet" }),
      el("span", {}, sparkline(F.est.map((v) => (v === null ? null : v)), fin, s.color)));
    box.append(row);
  }
  if (d.new_sources && d.new_sources.length) {
    const ns = d.new_sources.filter((x) => (x.prob || 0) >= 0.05);
    if (ns.length) box.append(el("p", { class: "desc in-new" }, el("b", { text: "Likely new sources: " }),
      ns.map((x) => `${x.code} (${pct(x.prob, 0)} chance of becoming significant within 3 years)`).join(", ")));
  }
}

function inLine(id, years, hist, finalUntil, fc, fmt, opts = {}) {
  const cats = years.map(String);
  for (const r of fc) if (!cats.includes(String(r.y))) cats.push(String(r.y));
  const at = (y) => cats.indexOf(String(y));
  const solid = cats.map((c, i) => (i < hist.length && +c <= finalUntil ? hist[i] : null));
  const prov = cats.map((c, i) => (i < hist.length && +c >= finalUntil ? hist[i] : null));
  const med = cats.map(() => null), lo = cats.map(() => null), band = cats.map(() => null);
  const kf = at(finalUntil);
  if (kf >= 0 && fc.length) { med[kf] = hist[kf]; }
  for (const r of fc) { const i = at(r.y); med[i] = r.med; lo[i] = r.lo; band[i] = Math.max(r.hi - r.lo, 0); }
  const col = opts.color || css("--s1");
  const o = baseOpt();
  o.grid = { left: 48, right: 12, top: 12, bottom: 28 };
  o.xAxis = { type: "category", data: cats, boundaryGap: false, axisLine: { lineStyle: { color: css("--axis") } },
    axisTick: { show: false }, axisLabel: { color: css("--muted"), interval: (i, v) => +v % 5 === 0 } };
  o.yAxis = yAxis(fmt);
  o.tooltip.valueFormatter = (v) => (v === null || v === undefined ? "–" : fmt(v));
  o.series = [
    { name: "Final", type: "line", data: solid, symbol: "none", lineStyle: { width: 2, color: col }, itemStyle: { color: col } },
    { name: "Still filling in (as seen now)", type: "line", data: prov, symbol: "none", lineStyle: { width: 1.5, color: col, opacity: 0.4 }, itemStyle: { color: col } },
    { name: "lo", type: "line", data: lo, stack: "b", symbol: "none", lineStyle: { opacity: 0 }, silent: true, tooltip: { show: false } },
    { name: "80% range", type: "line", data: band, stack: "b", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: col, opacity: 0.14 }, silent: true, tooltip: { show: false } },
    { name: "Estimate", type: "line", data: med, symbol: "circle", symbolSize: 5, connectNulls: true, lineStyle: { width: 2, type: [5, 3], color: col }, itemStyle: { color: col } },
  ];
  if (opts.ref !== undefined) o.series[0].markLine = { silent: true, symbol: "none", lineStyle: { color: css("--axis"), type: "dashed" },
    label: { color: css("--muted"), fontSize: 10, formatter: opts.refLabel || "", position: "insideStartTop" }, data: [{ yAxis: opts.ref }] };
  const k = at(finalUntil);
  if (k >= 0 && k < cats.length - 1) o.series[0].markArea = { silent: true, itemStyle: { color: css("--wash"), opacity: 0.8 },
    data: [[{ xAxis: cats[k] }, { xAxis: cats[cats.length - 1] }]] };
  chart(id).setOption(o);
}

function renderSubs(d) {
  const box = $("in-subs-list"), wrap = $("in-subs"); box.replaceChildren();
  const subs = d.substitutes || [];
  wrap.hidden = !subs.length;
  if (!subs.length) return;
  const code = S.data.code, w = d.substitute_window;
  box.append(el("div", { class: "sub-row sub-head" },
    el("span", { text: "Substitute field" }),
    el("span", { text: "Text similarity", title: "Rank among all fields by how closely their patent text reads like this field's (1 = closest)" }),
    el("span", { text: `Growth ${w[0][0]}–${String(w[0][1]).slice(2)} → ${w[1][0]}–${String(w[1][1]).slice(2)}`, title: `Share of all US applications; ${code} itself: ${times(d.substitute_target.growth)}` }),
    el("span", { text: "Next 18 months", title: `Forecast change in share of US filings; ${code} itself: ${times(d.substitute_target.forecast)}` }),
    el("span", { text: `Cites ${code}?`, title: "Relative citation advantage: below 1 means it cites this field less than expected" }),
    el("span", { text: `Uses ${code}'s words`, title: `Share of its applications (last 5 years) whose titles use ${code}'s distinctive words: ${(d.substitute_target.terms || []).join(", ")}` })));
  for (const x of subs) {
    const open = IN.subOpen === x.code;
    const conv = x.similarity_past !== null && x.similarity_past !== undefined ? x.similarity - x.similarity_past : null;
    const row = el("button", { class: "sub-row" + (open ? " on" : ""), onclick: () => { IN.subOpen = open ? null : x.code; renderSubs(d); } },
      el("span", { class: "src" }, el("i", { class: "dot", style: `background:${x.color}` }), el("b", { text: x.code }),
        el("span", { class: "t", text: shortT(x.title, 44) })),
      el("span", { text: `#${x.similarity_rank}` + (conv !== null && Math.abs(conv) > 0.005 ? (conv > 0 ? " ▲ converging" : " ▼ diverging") : "") }),
      el("span", { class: "up", text: `${times(x.growth)} vs ${times(x.growth_target)}` }),
      el("span", { text: x.forecast ? `${times(x.forecast)} vs ${times(x.forecast_target)}` : "–" }),
      el("span", { class: x.builds_on < 1 ? "" : "muted", text: x.builds_on < 1 ? "barely" : `yes (×${num(x.builds_on, 1)})` }),
      el("span", { text: x.vocabulary_share !== undefined ? pct(x.vocabulary_share, 0) : "–" }));
    box.append(row);
    if (open) {
      const ex = x.examples || [];
      const link = (e) => e.patent ? el("a", { href: `https://patents.google.com/patent/US${e.number}`, target: "_blank", rel: "noopener", text: e.number })
        : el("span", { class: "muted", text: e.number });
      box.append(el("div", { class: "sub-ex" },
        el("p", { class: "desc", text: ex.length ? `Recent ${x.code} applications describing ${code}'s things:` : `No recent ${x.code} application titles use ${code}'s distinctive words.` }),
        ex.length ? el("ol", {}, ...ex.map((e) => el("li", {}, link(e), " ", e.title,
          el("div", { class: "muted", text: [e.assignee, e.year, "words: " + (e.words || []).join(", ")].filter(Boolean).join(" · ") })))) : ""));
    }
  }
}

function renderInDetail(d) {
  const s = d.sources.find((x) => x.code === IN.sel); if (!s) return;
  const code = S.data.code;
  $("in-d-title").replaceChildren(el("i", { class: "dot", style: `background:${s.color}` }), ` ${s.code} → ${code}: `,
    el("span", { class: "t", text: s.title + tagNote(s) }));
  const lagTxt = s.lag_recent ? `${code} cites ${s.code} patents that are ${num(s.lag_recent, 1)} years old on average` +
    (s.lag_past ? ` (${num(s.lag_past, 1)} ten years earlier` + (s.lag_rel ? `; relative to all its sources, ${s.code}'s ideas now arrive ${s.lag_rel < 0.97 ? "faster" : s.lag_rel > 1.03 ? "slower" : "at the same pace"})` : ")") : "") + ". " : "";
  const dTxt = disrOf(s) !== null ? `${pct(s.disruption_rate, 0)} of ${s.code}'s patents that build on ${code} work are highly disruptive ` +
    `(${2002}–${d.final_until.E}; 10% is average)` + (s.first_disruptor_year ? `, first clear disruptive wave in ${s.first_disruptor_year}` : "") + ". " :
    `Too few ${s.code} patents build on ${code} work to judge disruption. `;
  const arr = s.arrival_year ? `Significant source since ${s.arrival_before ? "at least " : ""}${s.arrival_year} (first seen in ${s.arrival_via === "patents" ? "arriving applications" : "citations"}). ` : "Not yet a significant source. ";
  $("in-d-sub").textContent = arr + dTxt + lagTxt + `Shaded years are still filling in; dashed lines are model estimates with an 80% range. ` +
    `Click ${s.code} in the list to switch, or open it: `;
  $("in-d-sub").append(el("a", { href: "#" + s.code, text: `go to ${s.code}` }));
  const ysF = d.years.filter((y) => y >= d.first_filing_year), offF = d.years.indexOf(ysF[0]);
  inLine("ch-in-F", ysF, s.F.slice(offF), d.final_until.F, s.F_fc || [], (v) => compact(v), { color: s.color });
  inLine("ch-in-I", d.years, s.I_share, d.final_until.I, s.I_fc || [], (v) => pct(v, 1), { color: s.color });
  const ysE = d.years.filter((y) => y >= 2002), offE = d.years.indexOf(ysE[0]);
  const eHist = s.E_rate.slice(offE).map((v, i) => ((s.E_n[offE + i] || 0) >= 1 ? v : null));
  inLine("ch-in-E", ysE, eHist, d.final_until.E, s.E_fc || [], (v) => pct(v, 0), { color: s.color, ref: 0.1, refLabel: "10%" });
  // the evidence: actual patents
  const ex = $("in-examples"); ex.replaceChildren();
  const link = (x) => x.patent ? el("a", { href: `https://patents.google.com/patent/US${x.number}`, target: "_blank", rel: "noopener", text: x.number })
    : el("span", { class: "muted", text: x.number });
  const col = (title, note, items, extra) => el("div", {}, el("h4", { text: title }), el("p", { class: "desc", text: note }),
    items && items.length ? el("ol", {}, ...items.map((x) => el("li", {}, link(x), " ", el("span", { text: x.title || "(no title)" }),
      el("div", { class: "muted", text: [x.assignee, x.year, extra ? extra(x) : null].filter(Boolean).join(" · ") })))) :
      el("p", { class: "muted", text: "None in the data." }));
  const e = s.examples || {};
  ex.append(
    col(`Recent applications arriving from ${s.code}`, `Filed into ${code}, main classification ${s.code}, newest first.`, e.arriving),
    col(`${s.code} patents ${code} draws on most`, `Most cited by ${code} patents filed in the last six years.`, e.ideas,
      (x) => x.value ? `${num(x.value, 1)} citations` : null),
    col(`${s.code} patents that eclipsed ${code} work`, `Highly disruptive, with at least 10% of their references in ${code}.`, e.disruptor,
      (x) => `CD ${num(x.value, 2)}, ${pct(x.extra, 0)} of references in ${code}`));
}

function renderInMethod(d) {
  const box = $("in-method"); box.replaceChildren();
  const P = (t) => el("p", { text: t });
  box.append(
    P("Three signals are measured for every source field S coming into this field T, each by filing year:"),
    el("ul", {},
      el("li", { text: "Patents arriving: applications that carry T's code but whose main (highest-weight) classification is S. This is the most direct sign of another field moving onto T's ground." }),
      el("li", { text: "Ideas arriving: the share of T's patent citations that go to S's patents, and how old those S patents are when T cites them (younger = ideas arrive faster)." }),
      el("li", { text: "Disruption: S patents that build on T's patents (cite them) and are in the top 10% of their grant year by CD index, meaning later inventors cite them instead of the T work they built on. Measured per patent-equivalent (a patent counts in proportion to its share of references in T)." })),
    P(`Recent years are incomplete: applications publish about 18 months after filing, citations keep arriving, and a 5-year CD needs 5 years. ` +
      `Values are final up to ${d.final_until.F} (patents arriving), ${d.final_until.I} (ideas) and ${d.final_until.E} (disruption); ` +
      `later years are shaded, and the dashed lines estimate their final values and the next two years.`),
    P("Estimates come from quantile gradient-boosted trees trained on every past year with the data exactly as it looked then. " +
      "Inputs: the pair's recent values, the other two signals, the source field's momentum across all fields, and how strongly " +
      "the source already reaches this field's nearest neighbours. A source counts as significant when it accounts for at least 1% of " +
      "this field's arriving applications (3 or more a year) or citations (5 or more), two years running; the arrival year is the first such year."));
  const rel = d.reliability;
  if (rel && rel.signals) {
    const name = { F: "Patents arriving", I: "Ideas arriving", E: "Disruption" };
    const rows = [];
    for (const k of ["F", "I", "E"]) {
      const b = (rel.signals[k] || {}).by_offset || [];
      const now = b.filter((r) => r.d <= 0), fc = b.filter((r) => r.d > 0);
      const avg = (a, f) => a.length ? a.reduce((s, r) => s + (r[f] || 0), 0) / a.length : null;
      rows.push([name[k], pct(avg(now, "skill_vs_no_change"), 0), pct(avg(fc, "skill_vs_no_change"), 0), pct(avg(b, "coverage80_calibrated"), 0)]
        .map((v, i) => el("td", { class: i ? "num" : "", text: v })));
    }
    box.append(P("Backtest (estimates made on past dates, scored against what then happened). Skill = error reduction against \"no change\" (the average of the latest three final years):"));
    box.append(simpleTable([{ t: "Signal" }, { t: "Skill, years filling in", num: true }, { t: "Skill, next 2 years", num: true },
      { t: "80% range covers", num: true }], rows, ""));
    const ns = (rel.new_sources || {}).backtest || [];
    if (ns.length) {
      const a = ns.reduce((s, r) => s + r.auc, 0) / ns.length, ar = ns.reduce((s, r) => s + r.auc_growth_rule, 0) / ns.length;
      box.append(P(`New sources: a real new source is ranked above a non-source ${pct(a, 0)} of the time (AUC), against ${pct(ar, 0)} for a simple growth rule.`));
    }
  }
  box.append(el("p", {}, "Does this catch disruptions we already know about? ",
    el("a", { href: "validation.html", target: "_blank", rel: "noopener", text: "See the checks against known cases" }), "."));
  if (d.renewal && d.renewal.rate !== null)
    box.append(P(`Renewal from inside: ${pct(d.renewal.rate, 0)} of ${S.data.code}'s own patents that build on ${S.data.code} work are highly disruptive (${d.windows.disruption[0]}–${d.windows.disruption[1]}).`));
}

function setupInbound() {
  $("in-sort").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    IN.sort = b.dataset.k;
    for (const x of $("in-sort").querySelectorAll("button")) x.classList.toggle("on", x === b);
    if (S.data) renderInList(S.data.inbound);
  });
}
