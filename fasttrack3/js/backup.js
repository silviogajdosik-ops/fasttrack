// backup.js — potpuna sigurnosna kopija (JSON) i vraćanje
// Google Fit pristup i spremljeni citat namjerno ne ulaze u kopiju.

import { K, APP_VERSION } from './storage.js?v=3.3.0';

const KEYS = [K.PROF, K.STATE, K.CHKINS, K.DONE, K.HISTORY, K.NOTIF, K.LPHASE, K.BADGES, K.STRUGGLES, K.JOURNAL];
const LISTS = [K.CHKINS, K.HISTORY, K.BADGES, K.STRUGGLES, K.JOURNAL];

const read = k => { const v = localStorage.getItem(k); return v === null ? null : JSON.parse(v); };

export function createBackup() {
  const data = {};
  for (const k of KEYS) { const v = read(k); if (v !== null) data[k] = v; }
  return { app: 'fasttrack', format: 1, version: APP_VERSION, exportedAt: new Date().toISOString(), data };
}

// ── Provjera sadržaja ──────────────────────────────────────────────
const isObj  = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum  = v => typeof v === 'number' && Number.isFinite(v);
const isDate = v => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isId   = v => isNum(v) || typeof v === 'string';
const orNull = f => v => v === null || v === undefined || f(v);
const isMark = v => Number.isInteger(v) && v >= 0 && v <= 5;

const okCheckin = c => isObj(c) && isDate(c.datetime) && isNum(c.weight) && orNull(isNum)(c.bodyFat) && orNull(isId)(c.id)
  && orNull(w => isObj(w) && ['energy', 'hunger', 'clarity'].every(f => orNull(isMark)(w[f])))(c.wb);
const okFast = f => isObj(f) && isDate(f.startTime) && isDate(f.endTime) && isNum(f.durationMs)
  && ['startWeight', 'startBodyFat', 'finalWeight', 'finalFat'].every(k => isNum(f[k]))
  && orNull(isId)(f.id) && orNull(a => Array.isArray(a) && a.every(okCheckin))(f.checkins);

const CHECKS = {
  [K.PROF]:      p => isObj(p) && typeof p.name === 'string' && isNum(p.age) && isNum(p.height) && typeof p.gender === 'string',
  [K.STATE]:     s => isObj(s) && isDate(s.startTime) && isNum(s.startWeight) && isNum(s.startBodyFat),
  [K.CHKINS]:    okCheckin,
  [K.DONE]:      okFast,
  [K.HISTORY]:   okFast,
  [K.NOTIF]:     n => isObj(n) && orNull(h => Number.isInteger(h) && h >= 0 && h <= 23)(n.checkinHour),
  [K.LPHASE]:    isNum,
  [K.BADGES]:    b => isObj(b) && typeof b.id === 'string' && typeof b.fastStart === 'string',
  [K.STRUGGLES]: s => isObj(s) && isNum(s.ts),
  [K.JOURNAL]:   j => isObj(j) && typeof j.fastId === 'string' && isNum(j.day) && isDate(j.datetime)
                     && orNull(isMark)(j.mood) && orNull(n => typeof n === 'string')(j.note),
};

/** Vraća provjerenu kopiju ili baca grešku s razumljivom porukom. */
export function parseBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error('Datoteka nije ispravna sigurnosna kopija.'); }
  if (!isObj(b) || b.app !== 'fasttrack' || !isObj(b.data)) throw new Error('Ovo nije FastTrack sigurnosna kopija.');
  if (b.format !== 1) throw new Error('Kopija je iz novije verzije aplikacije.');
  if (!isObj(b.data[K.PROF])) throw new Error('U kopiji nedostaje profil.');
  const data = {};
  for (const k of KEYS) {
    const v = b.data[k];
    if (v === undefined || v === null) continue;
    const ok = LISTS.includes(k) ? Array.isArray(v) && v.every(CHECKS[k]) : CHECKS[k](v);
    if (!ok) throw new Error(`Kopija je oštećena (${k}). Ništa nije promijenjeno.`);
    data[k] = v;
  }
  return { ...b, data };
}

/** Zamjenjuje podatke. Ako upis ne uspije, vraća stanje od prije. */
export function applyBackup(backup) {
  const before = KEYS.map(k => [k, localStorage.getItem(k)]);
  const put = (k, v) => v === null || v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v);
  try {
    KEYS.forEach(k => localStorage.removeItem(k));
    KEYS.forEach(k => put(k, k in backup.data ? JSON.stringify(backup.data[k]) : null));
  } catch (e) {
    KEYS.forEach(k => localStorage.removeItem(k));
    before.forEach(([k, v]) => put(k, v));
    throw new Error('Vraćanje nije uspjelo. Prijašnji podaci su sačuvani.');
  }
}
