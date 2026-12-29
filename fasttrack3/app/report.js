// report.js — report generation, SVG charts, history section
// v3.2.0 — imports: storage, ui

import { K, ls, fastState, checkins, doneFast, fastHistory, getProfile, checkinsOf, journalOf } from './storage.js?v=3.3.0';
import { durationWarning, refeedHtml } from './safety.js?v=3.3.0';
import { fmtDate, fmtDur, fmtDurStr, esc, signedLoss, lossColor } from './ui.js?v=3.3.0';
import { PHASES, getPhase } from './phases.js?v=3.3.0';

let _histSort = 'date';

export function setHistSort(key) {
  _histSort = key;
  renderReport();
}


// ── Fasting calendar ───────────────────────────────────────────────
export function buildFastingCalendar() {
  const hist  = fastHistory();
  const state = fastState();
  const now   = new Date();
  const year = now.getFullYear(), month = now.getMonth();
  const firstDay    = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAY_NAMES   = ['M','T','W','T','F','S','S'];

  const allFasts = [
    ...hist.map(f => ({ start: new Date(f.startTime), end: new Date(f.endTime) })),
    ...(state ? [{ start: new Date(state.startTime), end: new Date() }] : []),
  ];

  const startDow = (firstDay.getDay() + 6) % 7; // Mon=0
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dStart = new Date(year, month, d, 0, 0, 0, 0);
    const dEnd   = new Date(year, month, d, 23, 59, 59, 999);
    let maxPhaseId = -1;
    for (const fast of allFasts) {
      if (fast.end < dStart || fast.start > dEnd) continue;
      const hrs = (Math.min(dEnd.getTime(), fast.end.getTime()) - fast.start.getTime()) / 3600000;
      const ph  = getPhase(Math.max(0, hrs));
      if (ph.id > maxPhaseId) maxPhaseId = ph.id;
    }
    cells.push({ d, phaseId: maxPhaseId, isToday: d === now.getDate() });
  }

  const header = DAY_NAMES.map(n => `<div class="cal-dow">${n}</div>`).join('');
  const grid   = cells.map(cell => {
    if (!cell) return `<div class="cal-cell empty"></div>`;
    const ph   = cell.phaseId >= 0 ? PHASES[cell.phaseId] : null;
    const styl = ph ? ` style="background:${ph.color}1a;border-color:${ph.color}55"` : '';
    const cls  = ['cal-cell', ph ? 'fasted' : '', cell.isToday ? 'today' : ''].filter(Boolean).join(' ');
    const dot  = ph ? `<span class="cal-dot" style="background:${ph.color}"></span>` : '';
    return `<div class="${cls}"${styl}><span class="cal-day">${cell.d}</span>${dot}</div>`;
  }).join('');

  const legend = PHASES.map(p =>
    `<span><span style="color:${p.color}">●</span> <span style="color:var(--text3)">${p.range}</span></span>`
  ).join('');

  return `<div class="card fade">
    <div class="card-lbl">📅 ${MONTH_NAMES[month]} ${year}</div>
    <div class="cal-grid">${header}${grid}</div>
    <div class="cal-legend">${legend}</div>
  </div>`;
}

// ── Main render ────────────────────────────────────────────────────
export function renderReport() {
  const el = document.getElementById('report-content');
  if (!el) return;
  const done  = doneFast();
  const state = fastState();

  if (!done && !state) {
    el.innerHTML = `<div class="start-hero fade">
      <span class="sh-icon">📈</span>
      <h2 class="sh-title">No Report Yet</h2>
      <p class="sh-sub">Complete your first fast to unlock your full body composition report.</p>
    </div>`;
    return;
  }

  if (state) { // aktivni post uvijek ima prednost pred prošlim izvještajem
    const ms  = Date.now() - new Date(state.startTime).getTime();
    const cks = checkinsOf(checkins(), state);
    const lat = cks.length ? cks[cks.length - 1] : null;
    el.innerHTML = `
      <div class="report-hero fade">
        <span class="rh-icon">⚡</span>
        <div class="rh-title">Fast In Progress</div>
        <div class="rh-dur">${fmtDurStr(ms)}</div>
        <div class="rh-sub">Izvještaj je dostupan nakon završetka.</div>
      </div>
      ${durationWarning(ms / 3600000)}
      ${lat ? `<div class="card fade">
        <div class="card-lbl">Current Progress</div>
        <div class="cr"><span class="cl">⚖️ Weight</span>
          <div class="cv"><span class="cf">${state.startWeight} kg</span><span class="ca">→</span>
          <span class="ct">${lat.weight} kg</span><span class="cd" style="color:${lossColor(state.startWeight, lat.weight)}">(${signedLoss(state.startWeight, lat.weight)} kg)</span></div></div>
        <div class="cr"><span class="cl">📊 Body Fat</span>
          <div class="cv"><span class="cf">${state.startBodyFat}%</span><span class="ca">→</span>
          <span class="ct">${lat.bodyFat != null ? lat.bodyFat + '%' : 'nije izmjereno'}</span></div></div>
      </div>` : ''}
      ${cks.length > 1 ? buildChart(cks) : ''}${buildWellbeingSparklines(cks)}${buildHistorySection()}`;
    return;
  }

  if (done) el.innerHTML = buildFullReport(done) + buildHistorySection();
}

// ── Full report ────────────────────────────────────────────────────
/** Trajanje, ili "nepoznato" ako je sat uređaja pomaknut tijekom posta. */
function durText(f) {
  if (f.original) return 'nepoznato';
  const { days, hours } = fmtDur(f.durationMs);
  return (days > 0 ? days + 'd ' : '') + hours + 'h';
}

const fatKg = (w, f) => w == null || f == null ? null : w * f / 100;
const startFat = f => fatKg(f.startWeight, f.startBodyFat);
const endFat   = f => fatKg(f.finalWeight, f.finalFat);
const val = (v, unit, digits) => v == null ? 'nije izmjereno' : (digits == null ? v : v.toFixed(digits)) + ' ' + unit;

/** Promjena s predznakom i bojom; bez jednog od mjerenja nema izračuna. */
function change(a, b, unit, digits = 1) {
  if (a == null || b == null) return '<span style="color:var(--text3)">—</span>';
  return `<span style="color:${lossColor(a, b)}">${signedLoss(a, b, digits)} ${unit}</span>`;
}

function buildFullReport(d) {
  const row = (label, a, b, unit, digits, diffUnit = unit) => `<div class="cr"><span class="cl">${label}</span>
        <div class="cv"><span class="cf">${val(a, unit, digits)}</span><span class="ca">→</span>
        <span class="ct">${val(b, unit, digits)}</span><span class="cd">${change(a, b, diffUnit, digits ?? 1)}</span></div></div>`;
  const p = getProfile();
  const name = p ? p.name : '';
  const own  = checkinsOf(d.checkins, d); // stari zapisi sadrže i tuđe unose

  return `
    <div class="report-hero fade">
      <span class="rh-icon">✅</span>
      <div class="rh-title">Fast Complete!</div>
      <div class="rh-dur">${durText(d)}${d.original ? '' : ' fasted'}</div>
      ${d.original ? '<div class="rh-sub">Trajanje nije pouzdano jer je sat uređaja pomaknut unatrag tijekom posta. Početak i mjerenja ostali su kako su zabilježeni.</div>' : ''}
      <div class="rh-sub">Post je zapisan, ${esc(name)}.</div>
      <button class="btn btn-ghost btn-sm" id="btn-share-report" style="margin-top:12px">📸 &nbsp;Share Infographic</button>
    </div>
    <div class="card fade">
      <div class="card-lbl">Mjerenja i procjene</div>
      ${row('⚖️ Težina', d.startWeight, d.finalWeight, 'kg')}
      ${row('📊 Masnoća', d.startBodyFat, d.finalFat, '%', undefined, 'post. bodova')}
      ${row('Procjena mase masti', startFat(d), endFat(d), 'kg', 2)}
      <p style="font-size:.72rem;color:var(--text2);margin-top:11px;line-height:1.45;">
        Kućna vaga masnoću samo procjenjuje, a promjena vode u tijelu može jako iskriviti rezultat.
        Zato se procjena mase masti može promijeniti i više od ukupne težine.
      </p>
    </div>
    ${refeedHtml(d.durationMs / 3600000, !!d.original)}
    ${buildChart(own)}${buildWellbeingSparklines(own)}`;
}

const ownCount = f => checkinsOf(f.checkins, f).length;

// ── History section ────────────────────────────────────────────────
function buildHistorySection() {
  const hist = fastHistory();
  if (hist.length < 1) return '';
  return `
    <div style="margin-top:24px">
      <div class="card-lbl" style="padding:0 2px 6px;font-size:.75rem;letter-spacing:.1em;color:var(--text3);text-transform:uppercase;">📚 Fast History</div>
      ${buildFastingCalendar()}
      ${buildHistoryStats(hist)}
      ${hist.length > 1 ? buildTrendChart(hist) : ''}
      ${hist.length > 1 ? buildComparisonTable(hist) : ''}
      ${hist.length > 1 ? `<div class="hist-sort-bar">
        <span style="color:var(--text3);font-size:.7rem">Sort:</span>
        <button class="sort-btn ${_histSort === 'date' ? 'active' : ''}" data-sort="date">Date</button>
        <button class="sort-btn ${_histSort === 'duration' ? 'active' : ''}" data-sort="duration">Duration</button>
        <button class="sort-btn ${_histSort === 'wtlost' ? 'active' : ''}" data-sort="wtlost">Weight ±</button>
      </div>` : ''}
      ${buildFastList(hist)}
    </div>`;
}

function buildHistoryStats(hist) {
  const n = hist.length;
  const timed = hist.filter(f => !f.original);
  const avg   = timed.length ? fmtDurStr(timed.reduce((s, f) => s + f.durationMs, 0) / timed.length) : 'nepoznato';
  // Zbroj samo postova s oba mjerenja; bez ijednog para rezultat je nepoznat, a ne nula.
  const total = (a, b) => {
    const pairs = hist.filter(f => a(f) != null && b(f) != null);
    if (!pairs.length) return 'nije izmjereno';
    const txt = change(0, pairs.reduce((s, f) => s + b(f) - a(f), 0), 'kg', 2);
    return pairs.length < n ? `${txt} <span style="color:var(--text3);font-size:.7rem">(${pairs.length} od ${n})</span>` : txt;
  };
  const wt  = total(f => f.startWeight, f => f.finalWeight);
  const fat = total(startFat, endFat);
  return `<div class="card fade">
    <div class="card-lbl">All-Time Stats</div>
    <div class="cr"><span class="cl">🏅 Total Fasts</span><span class="cv ct">${n}</span></div>
    <div class="cr"><span class="cl">⏱️ Avg Duration</span><span class="cv ct">${avg}</span></div>
    <div class="cr"><span class="cl">⚖️ Total Weight Change</span><span class="cv">${wt}</span></div>
    <div class="cr"><span class="cl">Procjena promjene masti</span><span class="cv">${fat}</span></div>
  </div>`;
}

function buildTrendChart(all) {
  const hist = all.filter(f => f.finalWeight != null);
  if (hist.length < 2) return '';
  const sorted = [...hist].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  const wts  = sorted.map(f => f.finalWeight);
  const minW = Math.min(...wts), maxW = Math.max(...wts), rangeW = maxW - minW || 1;
  const W = 320, H = 140, PX = 30, PY = 12;
  const cW = W - PX * 2, cH = H - PY * 2;
  const pts = sorted.map((f, i) => ({
    x: PX + (i / (sorted.length - 1 || 1)) * cW,
    y: PY + (1 - (f.finalWeight - minW) / rangeW) * cH,
    w: f.finalWeight,
  }));
  const lp = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const fp = lp + ` L${pts[pts.length - 1].x.toFixed(1)} ${H - PY} L${PX} ${H - PY} Z`;
  const grid = [0, .5, 1].map(t => {
    const y = (PY + (1 - t) * cH).toFixed(1);
    return `<line x1="${PX}" y1="${y}" x2="${W - PX}" y2="${y}" stroke="#2a2a40" stroke-width="1"/>
            <text x="${PX - 4}" y="${(+y + 4).toFixed(0)}" fill="#55556a" font-size="9" text-anchor="end">${(minW + t * rangeW).toFixed(1)}</text>`;
  }).join('');
  const dots   = pts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#a78bfa" stroke="#08080f" stroke-width="2"><title>Fast #${i + 1}: ${p.w} kg</title></circle>`).join('');
  const labels = pts.map((p, i) => `<text x="${p.x.toFixed(1)}" y="${H - 1}" fill="#55556a" font-size="8" text-anchor="middle">#${i + 1}</text>`).join('');
  return `<div class="card fade"><div class="card-lbl">Weight Trend (Final Weight per Fast)</div>
    <div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      ${grid}
      <path d="${fp}" fill="rgba(167,139,250,.08)" stroke="none"/>
      <path d="${lp}" fill="none" stroke="#a78bfa" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}${labels}
    </svg></div></div>`;
}

function buildComparisonTable(hist) {
  const sorted = [...hist].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  const rows = sorted.map((f, i) => {
    const wLost = change(f.startWeight, f.finalWeight, 'kg');
    const fLost = change(startFat(f), endFat(f), 'kg', 2);
    const d = new Date(f.endTime);
    return `<tr>
      <td style="color:var(--text3);font-size:.75rem">#${i + 1}<br>${d.getMonth() + 1}/${d.getDate()}</td>
      <td style="text-align:center">${durText(f)}</td>
      <td style="text-align:center;">${wLost}</td>
      <td style="text-align:center;">${fLost}</td>
    </tr>`;
  }).join('');
  return `<div class="card fade"><div class="card-lbl">Fast Comparison</div>
    <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.81rem">
      <thead><tr style="color:var(--text3);font-size:.72rem;border-bottom:1px solid #2a2a40">
        <th style="text-align:left;padding:4px 0">Fast</th>
        <th style="text-align:center;padding:4px 0">Duration</th>
        <th style="text-align:center;padding:4px 0">Weight ±(kg)</th>
        <th style="text-align:center;padding:4px 0">Mast ± (procjena)(kg)</th>
      </tr></thead>
      <tbody style="color:var(--text)">${rows}</tbody>
    </table></div></div>`;
}

function buildFastList(hist) {
  let sorted;
  if      (_histSort === 'duration') sorted = [...hist].sort((a, b) => b.durationMs - a.durationMs);
  else if (_histSort === 'wtlost')   sorted = [...hist].sort((a, b) => (b.startWeight - (b.finalWeight ?? b.startWeight)) - (a.startWeight - (a.finalWeight ?? a.startWeight)));
  else                               sorted = [...hist].sort((a, b) => new Date(b.startTime) - new Date(a.startTime));

  const cards = sorted.map(f => {
    const wLost  = change(f.startWeight, f.finalWeight, 'kg');
    const fLost  = change(startFat(f), endFat(f), 'kg', 2);
    const dEnd   = new Date(f.endTime);
    const dStart = new Date(f.startTime);
    const num    = hist.indexOf(f) + 1;
    const ckCount = ownCount(f);
    const jCount  = journalOf(f).length;
    return `<details class="fast-card fade">
      <summary>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-weight:700;color:var(--text)">Fast #${num}</span>
          <span style="font-size:.72rem;color:var(--text3)">${dEnd.toLocaleDateString()} ▾</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;text-align:center">
          <div><div style="font-size:.67rem;color:var(--text3)">Duration</div>
               <div style="font-size:.86rem;color:var(--cyan);font-weight:600">${durText(f)}</div></div>
          <div><div style="font-size:.67rem;color:var(--text3)">Weight ±</div>
               <div style="font-size:.86rem;font-weight:600">${wLost}</div></div>
          <div><div style="font-size:.67rem;color:var(--text3)">Mast ± (procjena)</div>
               <div style="font-size:.86rem;font-weight:600">${fLost}</div></div>
        </div>
      </summary>
      <div class="fast-detail">
        <div class="fast-detail-row"><span>Started</span><span style="color:var(--text)">${dStart.toLocaleString()}</span></div>
        <div class="fast-detail-row"><span>Ended</span><span style="color:var(--text)">${dEnd.toLocaleString()}</span></div>
        <div class="fast-detail-row"><span>Check-ins</span><span style="color:var(--cyan)">${ckCount}</span></div>
        <div class="fast-detail-row"><span>Journal entries</span><span style="color:var(--cyan)">${jCount}</span></div>
        ${f.startWeight ? `<div class="fast-detail-row"><span>Start weight</span><span>${f.startWeight} kg @ ${f.startBodyFat}% fat</span></div>` : ''}
        ${f.finalWeight ? `<div class="fast-detail-row"><span>End weight</span><span>${val(f.finalWeight, 'kg')}, masnoća ${val(f.finalFat, '%')}</span></div>` : ''}
      </div>
    </details>`;
  }).join('');

  return `<div class="card-lbl" style="padding:8px 2px 6px;font-size:.72rem;color:var(--text3);text-transform:uppercase;letter-spacing:.1em;">Previous Fasts</div>${cards}`;
}

// ── Weight chart ───────────────────────────────────────────────────
export function buildChart(cks) {
  if (!cks || cks.length < 2) return '';
  const wts  = cks.map(c => c.weight);
  const minW = Math.min(...wts), maxW = Math.max(...wts), range = maxW - minW || 1;
  const W = 320, H = 150, PX = 28, PY = 14;
  const cW = W - PX * 2, cH = H - PY * 2;
  const pts = cks.map((c, i) => ({
    x: PX + (i / (cks.length - 1)) * cW,
    y: PY + (1 - (c.weight - minW) / range) * cH,
    w: c.weight,
  }));
  const lp = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const fp = lp + ` L${pts[pts.length - 1].x.toFixed(1)} ${H - PY} L${PX} ${H - PY} Z`;
  const grid = [0, .25, .5, .75, 1].map(t => {
    const y = (PY + (1 - t) * cH).toFixed(1);
    return `<line x1="${PX}" y1="${y}" x2="${W - PX}" y2="${y}" stroke="#2a2a40" stroke-width="1"/>
            <text x="${PX - 4}" y="${(+y + 4).toFixed(0)}" fill="#55556a" font-size="9" text-anchor="end">${(minW + t * range).toFixed(1)}</text>`;
  }).join('');
  const dots   = pts.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#00d4ff" stroke="#08080f" stroke-width="2"><title>${p.w} kg</title></circle>`).join('');
  const labels = cks.map((c, i) => {
    if (cks.length > 8 && i % Math.ceil(cks.length / 4) !== 0 && i !== cks.length - 1) return '';
    const d = new Date(c.datetime);
    return `<text x="${(PX + (i / (cks.length - 1)) * cW).toFixed(1)}" y="${H - 1}" fill="#55556a" font-size="8" text-anchor="middle">${d.getMonth() + 1}/${d.getDate()}</text>`;
  }).join('');
  return `<div class="card fade"><div class="card-lbl">Weight Over Time</div>
    <div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      ${grid}
      <path d="${fp}" fill="rgba(0,212,255,.08)" stroke="none"/>
      <path d="${lp}" fill="none" stroke="#00d4ff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}${labels}
    </svg></div></div>`;
}

// ── Wellbeing sparklines ───────────────────────────────────────────
export function buildWellbeingSparklines(cks) {
  if (!cks) return '';
  const wbCks = cks.filter(c => c.wb && (c.wb.energy || c.wb.hunger || c.wb.clarity));
  if (wbCks.length < 2) return '';
  const W = 320, H = 112, PX = 16, PY = 8, LH = 12;
  const cW = W - PX * 2, cH = H - PY * 2 - LH;
  const n   = wbCks.length;
  const xOf = i => PX + (n > 1 ? i / (n - 1) : 0.5) * cW;
  const yOf = v => PY + (1 - (v - 1) / 4) * cH;
  const drawLine = (key, color) => {
    let path = '', prev = null;
    const dots = [];
    wbCks.forEach((c, i) => {
      const v = c.wb && c.wb[key];
      if (!v) { prev = null; return; }
      const x = xOf(i).toFixed(1), y = yOf(v).toFixed(1);
      path += (prev === null ? 'M' : 'L') + x + ' ' + y + ' ';
      dots.push(`<circle cx="${x}" cy="${y}" r="3" fill="${color}" stroke="#08080f" stroke-width="1.5"/>`);
      prev = 1;
    });
    return path ? `<path d="${path.trim()}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` + dots.join('') : '';
  };
  const grid = [1, 3, 5].map(v => {
    const y = yOf(v).toFixed(1);
    return `<line x1="${PX}" y1="${y}" x2="${W - PX}" y2="${y}" stroke="#1e1e30" stroke-width="1"/>
      <text x="${PX - 3}" y="${(parseFloat(y) + 3).toFixed(0)}" fill="#55556a" font-size="8" text-anchor="end">${v}</text>`;
  }).join('');
  const xlabels = wbCks.map((c, i) => {
    if (n > 7 && i % Math.ceil(n / 5) !== 0 && i !== n - 1) return '';
    const d = new Date(c.datetime);
    return `<text x="${xOf(i).toFixed(1)}" y="${H - 1}" fill="#55556a" font-size="8" text-anchor="middle">${d.getMonth() + 1}/${d.getDate()}</text>`;
  }).join('');
  return `<div class="card fade">
    <div class="card-lbl">📊 Wellbeing Trends</div>
    <div class="sl-legend">
      <span style="color:#ffd740">⚡ Energy</span>
      <span style="color:#ff4757">🍽️ Hunger</span>
      <span style="color:#00d4ff">🧠 Clarity</span>
    </div>
    <div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      ${grid}${drawLine('energy', '#ffd740')}${drawLine('hunger', '#ff4757')}${drawLine('clarity', '#00d4ff')}${xlabels}
    </svg></div>
  </div>`;
}

// ── Sort button event delegation ───────────────────────────────────
export function initReportEvents() {
  document.getElementById('report-content')?.addEventListener('click', e => {
    const btn = e.target.closest('.sort-btn');
    if (btn && btn.dataset.sort) setHistSort(btn.dataset.sort);
    const shareBtn = e.target.closest('#btn-share-report');
    if (shareBtn) document.dispatchEvent(new CustomEvent('ft:open-share'));
  });
}
