// main.js — entry point: imports, init, glue, event listeners
// v3.1.0

import { APP_VERSION, K, ls, fastState, checkins, doneFast, fastHistory, getProfile, getJournal, saveJournal, checkinsOf, journalOf, fitStart, fixClock, byTime, migrateLegacy } from './storage.js?v=3.3.0';
import { validAge, validHeight, validWeight, validFat, startBlocker, STOP_HTML, MIN_AGE, MEASURE_ERR } from './safety.js?v=3.3.0';
import { readyToStart, registerSW } from './update.js?v=3.3.0';
import { createBackup, parseBackup, applyBackup, recoverInterruptedRestore, restorePending, createUndoBackup } from './backup.js?v=3.3.0';
import { getPhase } from './phases.js?v=3.3.0';
import { checkBadges, buildBadgeGrid } from './badges.js?v=3.3.0';
import { showTab, onTab, openModal, closeModal, onModalOpen, showScreen, updateHeaderName, toast, fmtDate, fmtDurStr, signedLoss, dtLocalStr, moveNavPill, esc, getActiveTab } from './ui.js?v=3.3.0';
import { renderHome, startTimer, stopTimer } from './fasting.js?v=3.3.0';
import { initCIForm, renderCIHistory, initCheckinEvents } from './checkin.js?v=3.3.0';
import { initJournal, initJournalEvents } from './journal.js?v=3.3.0';
import { openStrugglingModal, initStrugglingEvents } from './struggling.js?v=3.3.0';
import { renderReport, initReportEvents } from './report.js?v=3.3.0';
import { initNotifications, renderNotifSettings, checkPhaseMilestone } from './notifications.js?v=3.3.0';
import { renderGFitSection, loadGISScript } from './gfit.js?v=3.3.0';

// ── Register tab renderers ─────────────────────────────────────────
onTab('home',    () => renderHome(getProfile()));
onTab('checkin', () => { initCIForm(); renderCIHistory(); initJournal(); });
onTab('report',  () => renderReport());
onTab('data',    () => renderData());

// ── Bootstrap ──────────────────────────────────────────────────────
async function init() {
  if (!await readyToStart()) return;
  if (!recoverInterruptedRestore()) { showRecovery(); return; }
  migrateLegacy();
  document.getElementById('app-ver').textContent = APP_VERSION;
  checkBadges();
  document.querySelectorAll('[data-stop]').forEach(el => { el.innerHTML = STOP_HTML; });

  // MORA biti prije renderAll(): gumbi na Home spajaju se na događaj ft:home-rendered
  wireEvents();

  const p = getProfile();
  if (!p || !p.height || !p.name) {
    showScreen('setup-screen');
  } else {
    showScreen('main-app');
    renderAll();
  }

  registerSW();
  initNotifications();
  const gfc = ls.get(K.GFIT, {});
  if (gfc.clientId) loadGISScript(() => {});
  setTimeout(() => moveNavPill('home'), 50);
}

// ── Render all ─────────────────────────────────────────────────────
function renderAll() {
  renderHome(getProfile());
  renderCIHistory();
  renderData();
  updateHeaderName();
}

// ── Data tab ───────────────────────────────────────────────────────
function renderData() {
  const p = getProfile();
  const pr = document.getElementById('profile-rows');
  if (pr && p) {
    const cks  = checkins();
    const last = cks.length ? cks[cks.length - 1] : null;
    const bmi  = last && p.height ? (last.weight / Math.pow(p.height / 100, 2)).toFixed(1) : '—';
    const state = fastState();
    pr.innerHTML = [
      ['Name', p.name], ['Age', p.age], ['Gender', p.gender],
      ['Height', p.height + ' cm'], ['Current BMI', bmi],
      ['Check-ins logged', cks.length],
      ['Version', APP_VERSION],
      ['Fast active', state ? 'Yes (' + fmtDurStr(Date.now() - new Date(state.startTime).getTime()) + ')' : 'No'],
    ].map(([l, v]) =>
      `<div class="info-row"><span class="ilab">${l}</span><span class="ival">${esc(v)}</span></div>`
    ).join('');
  }
  renderNotifSettings();
  renderGFitSection();
  const bg = document.getElementById('badge-grid-wrap');
  if (bg) bg.innerHTML = buildBadgeGrid();
  const ac = document.getElementById('all-checkins');
  if (ac) {
    const cks = checkins();
    if (!cks.length) { ac.innerHTML = '<div class="empty">No check-ins yet</div>'; return; }
    ac.innerHTML = [...cks].reverse().map(c =>
      `<div class="hist-item">
        <span class="hd">${fmtDate(c.datetime, true)}</span>
        <span class="hw">${c.weight} kg</span>
        <span class="hf">${c.bodyFat != null ? c.bodyFat + '%' : '—'}</span>
      </div>`
    ).join('');
  }
}

// ── Setup ──────────────────────────────────────────────────────────
function completeSetup() {
  const name   = document.getElementById('su-name').value.trim();
  const age    = parseInt(document.getElementById('su-age').value);
  const gender = document.getElementById('su-gender').value;
  const height = parseFloat(document.getElementById('su-height').value);
  if (!name)                       { toast('⚠️ Enter your name'); return; }
  if (!validAge(age))              { toast(`⚠️ Aplikacija je za osobe od ${MIN_AGE} ili više godina`); return; }
  if (!validHeight(height)) { toast('⚠️ Enter height (100–250 cm)'); return; }
  ls.set(K.PROF, { name, age, gender, height });
  showScreen('main-app');
  renderAll();
}

// ── Profile modal ──────────────────────────────────────────────────
function prefillProfileModal() {
  const p = getProfile() || {};
  document.getElementById('pm-name')  .value = p.name   || '';
  document.getElementById('pm-age')   .value = p.age    || '';
  document.getElementById('pm-gender').value = p.gender || 'Male';
  document.getElementById('pm-height').value = p.height || '';
}
function saveProfile() {
  const name   = document.getElementById('pm-name').value.trim();
  const age    = parseInt(document.getElementById('pm-age').value);
  const gender = document.getElementById('pm-gender').value;
  const height = parseFloat(document.getElementById('pm-height').value);
  if (!name)                       { toast('⚠️ Enter your name'); return; }
  if (!validAge(age))              { toast(`⚠️ Aplikacija je za osobe od ${MIN_AGE} ili više godina`); return; }
  if (!validHeight(height)) { toast('⚠️ Enter height (100–250 cm)'); return; }
  ls.set(K.PROF, { name, age, gender, height });
  closeModal('profile-modal');
  renderAll();
  toast('✅ Profile saved!');
}
onModalOpen('profile-modal', prefillProfileModal);

const OVERLAP = '⚠️ Početak se preklapa s prošlim postom';

// ── Start fast modal ───────────────────────────────────────────────
function openStartFastModal() {
  const now = dtLocalStr(new Date());
  document.getElementById('sm-dt').value = now;
  const cks = checkins();
  if (cks.length) {
    const last = cks[cks.length - 1];
    document.getElementById('sm-wt').value = last.weight;
    document.getElementById('sm-bf').value = last.bodyFat ?? '';
  }
  document.getElementById('sm-safe').checked = false;
  document.getElementById('sm-doc').checked = false;
  openModal('start-modal');
}
function confirmStartFast() {
  const dtVal = document.getElementById('sm-dt').value;
  const wt    = parseFloat(document.getElementById('sm-wt').value);
  const bf    = parseFloat(document.getElementById('sm-bf').value);
  if (!dtVal)          { toast('⚠️ Set a start date/time'); return; }
  if (!validWeight(wt) || !validFat(bf)) { toast(MEASURE_ERR); return; }
  const blocker = startBlocker(getProfile(), wt);
  if (blocker) { toast('⛔ ' + blocker); return; }
  if (!document.getElementById('sm-safe').checked || !document.getElementById('sm-doc').checked) { toast('⚠️ Prvo potvrdi obje sigurnosne izjave'); return; }
  const picked = new Date(dtVal), startTime = fitStart(picked);
  if (picked > new Date()) { toast("⚠️ Start time can't be in the future"); return; }
  if (!startTime) { toast(OVERLAP); return; }
  const checkinId = Date.now();
  ls.set(K.STATE, { startTime: startTime.toISOString(), startWeight: wt, startBodyFat: bf, startCheckinId: checkinId });
  ls.set(K.LPHASE, -1);
  const cks = checkins();
  cks.push({ datetime: dtVal, weight: wt, bodyFat: bf, id: checkinId });
  cks.sort(byTime);
  ls.set(K.CHKINS, cks);
  closeModal('start-modal');
  renderAll();
  const hrs = (Date.now() - startTime.getTime()) / 3600000;
  toast(hrs > 0.5
    ? `🚀 Fast started! Timer set to ${fmtDurStr(Date.now() - startTime.getTime())} ago.`
    : '🚀 Fast started! Your journey begins now.');
}

// ── Edit start time ────────────────────────────────────────────────
function openEditStartModal() {
  const state = fastState();
  if (!state) return;
  document.getElementById('est-dt').value = dtLocalStr(new Date(state.startTime));
  openModal('editstart-modal');
}
/** Seli početak posta zajedno s bilješkama i početnim mjerenjem. */
function moveStart(state, startTime, localTime) {
  const oldStart = state.startTime, newStart = startTime.toISOString();
  const hrs = (Date.now() - startTime.getTime()) / 3600000;

  // Sve bilješke koje sada pripadaju postu, i one koje je stara verzija odvojila, trajno se vežu uz novi početak.
  const own = new Set(journalOf(state).map(e => JSON.stringify(e)));
  saveJournal(getJournal().map(e => !own.has(JSON.stringify(e)) ? e : {
    ...e, fastId: newStart,
    day: Math.max(1, Math.floor((new Date(e.datetime) - startTime) / 86400000) + 1) || 1,
  }));
  // Početno mjerenje prati početak posta. Bez oznake se pomiče samo ako je jedino moguće.
  const cks = checkins();
  const same = state.startCheckinId != null
    ? cks.filter(c => c.id === state.startCheckinId)
    : cks.filter(c => c.datetime === dtLocalStr(new Date(oldStart)) && c.weight === state.startWeight && c.bodyFat === state.startBodyFat);
  const first = same.length === 1 ? same[0] : null;
  if (first) {
    first.datetime = localTime;
    state.startCheckinId = first.id;
    cks.sort(byTime);
    ls.set(K.CHKINS, cks);
  }
  ls.set(K.LPHASE, getPhase(hrs).id);
  state.startTime = newStart;
  ls.set(K.STATE, state);
}
function confirmEditStart() {
  const dtVal = document.getElementById('est-dt').value;
  if (!dtVal) { toast('⚠️ Pick a start time'); return; }
  const picked = new Date(dtVal), startTime = fitStart(picked);
  if (picked > new Date()) { toast("⚠️ Start time can't be in the future"); return; }
  if (!startTime) { toast(OVERLAP); return; }
  const state = fastState();
  if (!state) return;
  moveStart(state, startTime, dtVal);
  closeModal('editstart-modal');
  renderAll();
  toast('✅ Start time updated!');
}

// ── End fast ───────────────────────────────────────────────────────
function openEndFastModal() {
  document.getElementById('em-wt').value = '';
  document.getElementById('em-bf').value = '';
  openModal('end-modal');
}
function confirmEndFast() {
  const wt = parseFloat(document.getElementById('em-wt').value);
  const bf = parseFloat(document.getElementById('em-bf').value);
  const state   = fastState();
  if (!state) return;
  // Završetak nikad ne ovisi o mjerenju. Prazno ili nemoguće mjerenje sprema se kao nepoznato.
  const skipped = (document.getElementById('em-wt').value !== '' && !validWeight(wt)) || (document.getElementById('em-bf').value !== '' && !validFat(bf));
  const endTime = new Date();
  const durationMs = endTime - new Date(state.startTime);
  const clockMoved = durationMs < 0;
  const fastRecord = fixClock({
    id: Date.now(),
    startTime: state.startTime, endTime: endTime.toISOString(), durationMs,
    startWeight: state.startWeight, startBodyFat: state.startBodyFat,
    finalWeight: validWeight(wt) ? wt : null, finalFat: validFat(bf) ? bf : null,
    startCheckinId: state.startCheckinId ?? null,
    checkins: checkinsOf(checkins(), { ...state, endTime: endTime.toISOString(), original: clockMoved || undefined }),
  });
  ls.set(K.DONE, fastRecord);
  const h = fastHistory(); h.push(fastRecord); ls.set(K.HISTORY, h);
  ls.del(K.STATE);
  stopTimer();
  closeModal('end-modal');
  renderAll();
  showTab('report');
  toast(clockMoved ? '⚠️ Post je završen. Sat uređaja je pomaknut unatrag, pa trajanje nije pouzdano.' : skipped ? '✅ Post je završen. Neispravno mjerenje nije spremljeno.' : '✅ Post je završen.');
}

// ── Export CSV ────────────────────────────────────────────────────
function exportCSV() {
  const cks   = checkins();
  const state = fastState();
  let csv = 'Date/Time,Weight (kg),Body Fat (%),Fat Mass (kg),Lean Mass (kg),Energy (1-5),Hunger (1-5),Clarity (1-5)\n';
  cks.forEach(c => {
    const fm = c.bodyFat == null ? '' : (c.weight * c.bodyFat / 100).toFixed(2);
    const lean = fm === '' ? '' : (c.weight - fm).toFixed(2);
    const e = c.wb?.energy || '', h = c.wb?.hunger || '', cl = c.wb?.clarity || '';
    csv += `"${c.datetime}",${c.weight},${c.bodyFat ?? ''},${fm},${lean},${e},${h},${cl}\n`;
  });
  const allFasts = fastHistory();
  if (allFasts.length) {
    allFasts.forEach((fd, fi) => {
      csv += `\n[FAST #${fi + 1}]\n`;
      csv += `Start,${fd.startTime}\nEnd,${fd.endTime}\nDuration,${fd.original ? 'nepoznato' : fmtDurStr(fd.durationMs)}\n`;
      csv += `Start Weight,${fd.startWeight} kg\nFinal Weight,${fd.finalWeight == null ? '' : fd.finalWeight + ' kg'}\n`;
      if (fd.finalWeight != null) csv += `Weight Lost,${(fd.startWeight - fd.finalWeight).toFixed(2)} kg\n`;
    });
  }
  if (state) {
    csv += '\n[ACTIVE FAST]\n';
    csv += `Start,${state.startTime}\nDuration so far,${fmtDurStr(Date.now() - new Date(state.startTime).getTime())}\n`;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `fasttrack_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  toast('📤 CSV exported!');
}

// ── Sigurnosna kopija ──────────────────────────────────────────────
/** Zaustavlja aplikaciju dok se prijašnje stanje ne vrati. Ništa se u međuvremenu ne upisuje. */
function showRecovery() {
  stopTimer();
  if (document.getElementById('recovery')) return;
  document.querySelectorAll('.screen, .overlay').forEach(el => el.remove());
  const el = document.createElement('div');
  el.id = 'recovery';
  el.style.cssText = 'padding:20vh 24px 0;max-width:480px;margin:0 auto';
  el.innerHTML = `<h2 class="modal-title">Vraćanje podataka nije dovršeno</h2>
    <p class="modal-desc">Prijašnji podaci su sačuvani, ali ih uređaj trenutačno ne može upisati. Oslobodi prostor pa pokušaj ponovno. Za svaki slučaj ih spremi u datoteku.</p>
    <div class="modal-acts">
      <button class="btn btn-primary" id="btn-recover">Pokušaj ponovno</button>
      <button class="btn btn-ghost" id="btn-recovery-save">💾 &nbsp;Spremi prijašnje podatke</button>
    </div>`;
  document.body.appendChild(el);
  document.getElementById('btn-recover').addEventListener('click', () => {
    if (recoverInterruptedRestore()) location.reload(); else toast('⚠️ Još nije uspjelo. Podaci su i dalje sačuvani.');
  });
  document.getElementById('btn-recovery-save').addEventListener('click', () => saveBackupFile(createUndoBackup()));
}
function exportBackup() { saveBackupFile(createBackup()); }
function saveBackupFile({ text, restorable, futureStart }) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = `fasttrack-kopija_${dtLocalStr(new Date()).slice(0, 16).replace(':', '-')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast(futureStart ? '⚠️ Kopija je spremljena, ali je početak posta ispred sata uređaja. Popravi sat prije vraćanja.' : restorable ? '💾 Sigurnosna kopija je spremljena' : '⚠️ Podaci su spremljeni, ali se zbog neispravnog zapisa kopija ne može vratiti');
}
let pendingBackup = null;
async function chooseBackup(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    pendingBackup = parseBackup(await file.text());
    const d = pendingBackup.data;
    document.getElementById('restore-info').textContent =
      `Kopija: ${new Date(pendingBackup.exportedAt).toLocaleString('hr-HR')}. ` +
      `Postova: ${(d[K.HISTORY] || []).length}, mjerenja: ${(d[K.CHKINS] || []).length}, zapisa dnevnika: ${(d[K.JOURNAL] || []).length}.`;
    openModal('restore-modal');
  } catch (err) { pendingBackup = null; toast('⚠️ ' + err.message); }
}
function confirmRestore() {
  if (!pendingBackup) return;
  try { applyBackup(pendingBackup); }
  catch (err) {
    if (restorePending()) showRecovery(); else toast('⚠️ ' + err.message);
    return;
  }
  pendingBackup = null;
  stopTimer();
  location.reload();
}

// ── Reset ──────────────────────────────────────────────────────────
function confirmReset() {
  [K.PROF, K.STATE, K.CHKINS, K.DONE, K.HISTORY, K.QUOTE, K.NOTIF, K.LPHASE, K.GFIT, K.BADGES, K.LBADGE, K.STRUGGLES, K.JOURNAL]
    .forEach(k => ls.del(k));
  stopTimer();
  closeModal('reset-modal');
  location.reload();
}

// ── Share / infographic ───────────────────────────────────────────
function openShareModal() {
  const state = fastState(), d = doneFast();
  if (!d && !state) { toast('⚠️ No fast data yet'); return; }
  const snap = state ? buildActiveFastSnap(state) : d; // aktivni post ima prednost
  drawInfographic(snap);
  if (navigator.canShare) document.getElementById('btn-native-share').style.display = '';
  openModal('share-modal');
}
function buildActiveFastSnap(state) {
  const ms  = Date.now() - new Date(state.startTime).getTime();
  const cks = checkinsOf(checkins(), state);
  const lat = cks.length ? cks[cks.length - 1] : null;
  return { durationMs: Math.max(0, ms), isActive: true, startWeight: state.startWeight, finalWeight: lat?.weight ?? null, startBodyFat: state.startBodyFat, finalFat: lat?.bodyFat ?? null, checkins: cks };
}
function drawInfographic(d) {
  const canvas = document.getElementById('share-canvas');
  const S = 1080; canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#08080f'; ctx.fillRect(0, 0, S, S);
  const grd = ctx.createRadialGradient(S/2,160,0,S/2,160,200);
  grd.addColorStop(0,'rgba(0,212,255,0.15)'); grd.addColorStop(1,'rgba(0,212,255,0)');
  ctx.fillStyle = grd; ctx.fillRect(0,0,S,380);
  ctx.font = 'bold 52px system-ui,sans-serif'; ctx.fillStyle = '#00d4ff'; ctx.textAlign = 'center';
  ctx.fillText('⚡ FastTrack', S/2, 100);
  ctx.font = 'bold 120px system-ui,sans-serif'; ctx.fillStyle = '#eeeeff';
  ctx.fillText(d.original ? 'nepoznato' : fmtDurStr(d.durationMs), S/2, 240);
  ctx.font = '28px system-ui,sans-serif'; ctx.fillStyle = '#9999bb';
  ctx.fillText(d.isActive ? 'POST U TIJEKU' : 'TRAJANJE POSTA', S/2, 285);
  ctx.strokeStyle='rgba(255,255,255,0.08)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(80,320); ctx.lineTo(S-80,320); ctx.stroke();
  [{ label:'START', val:d.startWeight.toFixed(1)+' kg', color:'#9999bb' },
   { label:'END',   val:d.finalWeight == null ? '—' : d.finalWeight.toFixed(1)+' kg',  color:'#00d4ff' },
   { label:'CHANGE', val:d.finalWeight == null ? '—' : signedLoss(d.startWeight, d.finalWeight)+' kg', color:d.finalWeight > d.startWeight ? '#ff7043' : '#00e676' }
  ].forEach((s,i) => {
    const cx = S/3*i + S/6;
    ctx.font = 'bold 48px system-ui,sans-serif'; ctx.fillStyle = s.color; ctx.textAlign = 'center';
    ctx.fillText(s.val, cx, 400);
    ctx.font = '22px system-ui,sans-serif'; ctx.fillStyle = '#55556a';
    ctx.fillText(s.label, cx, 430);
  });
  const p = getProfile();
  if (p) {
    ctx.font = 'bold 30px system-ui,sans-serif'; ctx.fillStyle = '#9999bb'; ctx.textAlign = 'center';
    ctx.fillText(p.name + ' · ' + new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}), S/2, 850);
  }
  document.getElementById('share-preview').src = canvas.toDataURL('image/png');
}
function downloadInfographic() {
  const canvas = document.getElementById('share-canvas');
  const a = document.createElement('a');
  const p = getProfile();
  a.download = 'fasttrack-' + (p ? p.name.toLowerCase() : 'fast') + '-' + new Date().toISOString().slice(0,10) + '.png';
  a.href = canvas.toDataURL('image/png');
  a.click(); toast('📥 Saved!');
}
async function nativeShare() {
  const canvas = document.getElementById('share-canvas');
  try {
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    const file = new File([blob], 'fasttrack.png', { type: 'image/png' });
    await navigator.share({ title: 'FastTrack', text: 'My fasting journey', files: [file] });
  } catch (e) { if (e.name !== 'AbortError') toast('⚠️ Share not supported'); }
}

// ── Swipe navigation ──────────────────────────────────────────────
function initSwipeGestures() {
  const TABS = ['home', 'checkin', 'report', 'data'];
  let startX = 0, startY = 0;
  const el = document.getElementById('app');
  if (!el) return;
  el.addEventListener('touchstart', e => {
    startX = e.changedTouches[0].clientX;
    startY = e.changedTouches[0].clientY;
  }, { passive: true });
  el.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy)) return; // ignore verticals
    const cur = TABS.indexOf(getActiveTab());
    if (dx < 0 && cur < TABS.length - 1) showTab(TABS[cur + 1]);
    if (dx > 0 && cur > 0)               showTab(TABS[cur - 1]);
  }, { passive: true });
}

// ── Wire all events ────────────────────────────────────────────────
function wireEvents() {
  // Nav buttons
  document.querySelectorAll('.nav-btn').forEach(btn =>
    btn.addEventListener('click', () => showTab(btn.dataset.tab))
  );
  // Profile button
  document.getElementById('profile-btn')?.addEventListener('click', () => openModal('profile-modal'));
  // Setup form
  document.getElementById('btn-setup-submit')?.addEventListener('click', completeSetup);
  // Profile modal save
  document.getElementById('btn-profile-save')?.addEventListener('click', saveProfile);
  // Start fast
  document.getElementById('btn-confirm-start')    ?.addEventListener('click', confirmStartFast);
  // Edit start
  document.getElementById('btn-confirm-edit-start')?.addEventListener('click', confirmEditStart);
  // End fast
  document.getElementById('btn-confirm-end')?.addEventListener('click', confirmEndFast);
  // Reset
  document.getElementById('btn-confirm-reset')?.addEventListener('click', confirmReset);
  // Export CSV
  document.getElementById('btn-export-csv')?.addEventListener('click', exportCSV);
  // Sigurnosna kopija
  document.getElementById('btn-backup')        ?.addEventListener('click', exportBackup);
  document.getElementById('btn-restore-backup')?.addEventListener('click', exportBackup);
  document.getElementById('restore-file')      ?.addEventListener('change', chooseBackup);
  document.getElementById('btn-confirm-restore')?.addEventListener('click', confirmRestore);
  // Iz podrške izravno na završetak posta
  document.getElementById('btn-struggling-end')?.addEventListener('click', () => { closeModal('struggling-modal'); openEndFastModal(); });
  document.getElementById('btn-edit-profile')?.addEventListener('click', () => openModal('profile-modal'));
  // Reset modal open
  document.getElementById('btn-open-reset')?.addEventListener('click', () => openModal('reset-modal'));
  // Share
  document.getElementById('btn-download-infographic')?.addEventListener('click', downloadInfographic);
  document.getElementById('btn-native-share')        ?.addEventListener('click', nativeShare);

  // Home dynamic buttons (re-wired on each render)
  document.addEventListener('ft:home-rendered', (e) => {
    if (e.detail.active) {
      document.getElementById('btn-edit-start')   ?.addEventListener('click', openEditStartModal);
      document.getElementById('btn-struggling')   ?.addEventListener('click', openStrugglingModal);
      document.getElementById('btn-end-fast')     ?.addEventListener('click', openEndFastModal);
      document.getElementById('btn-share')        ?.addEventListener('click', openShareModal);
      document.getElementById('btn-goto-checkin2')?.addEventListener('click', () => showTab('checkin'));
    } else {
      document.getElementById('btn-start-fast')   ?.addEventListener('click', openStartFastModal);
      document.getElementById('btn-goto-checkin') ?.addEventListener('click', () => showTab('checkin'));
    }
  });

  // Event-based re-renders
  document.addEventListener('ft:checkin-saved', () => {
    renderAll();
  });
  document.addEventListener('ft:render-data', renderData);
  document.addEventListener('ft:open-modal',  (e) => openModal(e.detail.id));
  document.addEventListener('ft:close-modal', (e) => closeModal(e.detail.id));
  document.addEventListener('ft:open-share',  openShareModal);

  // Tick → notifications
  document.addEventListener('ft:tick', (e) => checkPhaseMilestone(e.detail.hrs));

  // Module event wiring
  initCheckinEvents();
  initJournalEvents();
  initStrugglingEvents();
  initReportEvents();
  initSwipeGestures();
}

// ── Boot ───────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
