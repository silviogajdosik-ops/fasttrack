// backup.js — potpuna sigurnosna kopija (JSON) i vraćanje
// Kopija uvijek sadrži SVA polja; prazno polje je null. Polje koje nedostaje znači nepotpunu kopiju.
// Google Fit pristup namjerno ne ulazi u kopiju.

import { K, APP_VERSION } from './storage.js?v=3.3.0';
import { validHeight } from './safety.js?v=3.3.0';

const KEYS  = [K.PROF, K.STATE, K.CHKINS, K.DONE, K.HISTORY, K.NOTIF, K.LPHASE, K.BADGES, K.STRUGGLES, K.JOURNAL];
const LISTS = [K.CHKINS, K.HISTORY, K.BADGES, K.STRUGGLES, K.JOURNAL];
const UNDO  = 'ft_restore_undo'; // stanje prije vraćanja, postoji samo dok vraćanje traje

const read = k => { const v = localStorage.getItem(k); return v === null ? null : JSON.parse(v); };

/** Vraća { text, restorable }. Kopija se odmah provjerava istim pravilima kao pri vraćanju. */
export function createBackup(source = read) {
  const data = {};
  for (const k of KEYS) data[k] = source(k);
  const text = JSON.stringify({ app: 'fasttrack', format: 1, version: APP_VERSION, exportedAt: new Date().toISOString(), data }, null, 2);
  let restorable = true;
  try { parseBackup(text); } catch { restorable = false; }
  const start = data[K.STATE]?.startTime;
  return { text, restorable, futureStart: isDate(start) && !notFuture(start) };
}

// ── Provjera sadržaja ──────────────────────────────────────────────
const isObj  = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum  = v => typeof v === 'number' && Number.isFinite(v);
const isStr  = v => typeof v === 'string';
const isDate = v => isStr(v) && !Number.isNaN(Date.parse(v));
const isId   = v => isNum(v) || isStr(v);
const orNull = f => v => v === null || v === undefined || f(v);
const isMark = v => Number.isInteger(v) && v >= 0 && v <= 5;
const notFuture = v => Date.parse(v) <= Date.now();

// Datum mjerenja i bilješke smije biti neispravan: starije verzije spremale su i prazan datum.
// Takav se zapis čuva i prikazuje kao "Nepoznat datum", a ne ulazi u izračune po vremenu.
const okCheckin = c => isObj(c) && isStr(c.datetime) && isNum(c.weight) && orNull(isNum)(c.bodyFat) && orNull(isId)(c.id)
  && orNull(w => isObj(w) && ['energy', 'hunger', 'clarity'].every(f => orNull(isMark)(w[f])))(c.wb);
// Dovršeni post smije biti ispred sata: bio je valjan kad je spremljen, a sat se poslije mogao pomaknuti.
const okFast = f => isObj(f) && isDate(f.startTime) && isDate(f.endTime)
  && isNum(f.durationMs) && f.durationMs >= 0
  && Math.abs(Date.parse(f.endTime) - Date.parse(f.startTime) - f.durationMs) < 60000
  && isNum(f.startWeight) && isNum(f.startBodyFat) && orNull(isNum)(f.finalWeight) && orNull(isNum)(f.finalFat)
  && orNull(o => isObj(o) && isDate(o.endTime) && isNum(o.durationMs))(f.original)
  && orNull(isId)(f.id) && orNull(isId)(f.startCheckinId)
  && orNull(a => Array.isArray(a) && a.every(okCheckin))(f.checkins);

const CHECKS = {
  [K.PROF]:      p => isObj(p) && isStr(p.name) && isNum(p.age) && p.age >= 1 && p.age <= 120 && validHeight(p.height) && isStr(p.gender),
  [K.STATE]:     s => isObj(s) && isDate(s.startTime) && notFuture(s.startTime) && isNum(s.startWeight) && isNum(s.startBodyFat) && orNull(isId)(s.startCheckinId),
  [K.CHKINS]:    okCheckin,
  [K.DONE]:      okFast,
  [K.HISTORY]:   okFast,
  [K.NOTIF]:     n => isObj(n) && orNull(h => Number.isInteger(h) && h >= 0 && h <= 23)(n.checkinHour),
  [K.LPHASE]:    isNum,
  [K.BADGES]:    b => isObj(b) && isStr(b.id) && isStr(b.fastStart),
  [K.STRUGGLES]: s => isObj(s) && isNum(s.ts),
  [K.JOURNAL]:   j => isObj(j) && isStr(j.fastId) && isNum(j.day) && isStr(j.datetime) && orNull(isMark)(j.mood) && orNull(isStr)(j.note),
};

/** Vraća provjerenu kopiju ili baca grešku s razumljivom porukom. */
export function parseBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error('Datoteka nije ispravna sigurnosna kopija.'); }
  if (!isObj(b) || b.app !== 'fasttrack' || !isObj(b.data)) throw new Error('Ovo nije FastTrack sigurnosna kopija.');
  if (b.format !== 1) throw new Error('Kopija je iz novije verzije aplikacije.');
  if (!isStr(b.version) || !isDate(b.exportedAt)) throw new Error('Kopija je nepotpuna. Ništa nije promijenjeno.');
  const missing = KEYS.filter(k => !Object.hasOwn(b.data, k));
  if (missing.length || !isObj(b.data[K.PROF])) throw new Error('Kopija je nepotpuna. Ništa nije promijenjeno.');
  const start = b.data[K.STATE]?.startTime;
  if (isDate(start) && !notFuture(start)) throw new Error('Početak posta u kopiji je u budućnosti. Provjeri sat uređaja. Ništa nije promijenjeno.');
  const data = {};
  for (const k of KEYS) {
    const v = b.data[k];
    if (v !== null && !(LISTS.includes(k) ? Array.isArray(v) && v.every(CHECKS[k]) : CHECKS[k](v)))
      throw new Error(`Kopija je oštećena (${k}). Ništa nije promijenjeno.`);
    data[k] = v;
  }
  return { ...b, data };
}

// ── Zamjena podataka ───────────────────────────────────────────────
const put = (k, raw) => raw === null ? localStorage.removeItem(k) : localStorage.setItem(k, raw);

/** Vraća stanje zapisano prije vraćanja. true samo ako je svako polje provjereno jednako. */
function undo() {
  const before = JSON.parse(localStorage.getItem(UNDO));
  KEYS.forEach(k => { if (localStorage.getItem(k) !== before[k]) localStorage.removeItem(k); });
  KEYS.forEach(k => { if (localStorage.getItem(k) !== before[k]) put(k, before[k]); });
  if (!KEYS.every(k => localStorage.getItem(k) === before[k])) return false;
  localStorage.removeItem(UNDO);
  return true;
}

/** Postoji li nedovršeno vraćanje. Dok postoji, aplikacija se ne smije koristiti ni pisati podatke. */
export const restorePending = () => localStorage.getItem(UNDO) !== null;

/** true ako nema nedovršenog vraćanja ili je prijašnje stanje vraćeno i provjereno. Inače zapis UNDO ostaje netaknut. */
export function recoverInterruptedRestore() {
  if (!restorePending()) return true;
  try { return undo(); } catch { return false; }
}

/** Kopija stanja prije vraćanja, za spremanje u datoteku kad oporavak na uređaju ne uspijeva. */
export function createUndoBackup() {
  const before = JSON.parse(localStorage.getItem(UNDO));
  return createBackup(k => before[k] == null ? null : JSON.parse(before[k]));
}

export function applyBackup(chosen) {
  const backup = parseBackup(JSON.stringify(chosen)); // sat se mogao pomaknuti između odabira i potvrde
  // Postojeći UNDO jedina je kopija izvornih podataka: nikad se ne prepisuje, prvo se mora potvrđeno oporaviti.
  if (!recoverInterruptedRestore()) throw new Error('Prijašnje vraćanje nije dovršeno.');
  try { localStorage.setItem(UNDO, JSON.stringify(Object.fromEntries(KEYS.map(k => [k, localStorage.getItem(k)])))); }
  catch { throw new Error('Nema dovoljno prostora. Ništa nije promijenjeno.'); }
  const next = Object.fromEntries(KEYS.map(k => [k, backup.data[k] === null ? null : JSON.stringify(backup.data[k])]));
  try {
    KEYS.forEach(k => put(k, next[k]));
    if (!KEYS.every(k => localStorage.getItem(k) === next[k])) throw new Error('provjera');
  } catch {
    throw new Error(recoverInterruptedRestore() ? 'Vraćanje nije uspjelo. Prijašnji podaci su sačuvani.' : 'Vraćanje nije uspjelo.');
  }
  localStorage.removeItem(UNDO);
}
