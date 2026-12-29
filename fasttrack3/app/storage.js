// storage.js — localStorage wrapper + all data accessors

export const APP_VERSION = 'v3.3.0';

export const K = {
  PROF:      'ft_profile',
  STATE:     'ft_state',
  CHKINS:    'ft_checkins',
  DONE:      'ft_done',
  HISTORY:   'ft_history',
  QUOTE:     'ft_quote',
  NOTIF:     'ft_notif',
  LPHASE:    'ft_lphase',
  GFIT:      'ft_gfit',
  BADGES:    'ft_badges',
  LBADGE:    'ft_lbadge',
  STRUGGLES: 'ft_struggles',
  JOURNAL:   'ft_journal',
};

export const ls = {
  get: (k, d = null) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
  },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k)    => localStorage.removeItem(k),
};

export const getProfile       = ()    => ls.get(K.PROF);
export const fastState        = ()    => ls.get(K.STATE);
export const checkins         = ()    => ls.get(K.CHKINS, []);
export const doneFast         = ()    => ls.get(K.DONE);
export const fastHistory      = ()    => ls.get(K.HISTORY, []);
export const getJournal       = ()    => ls.get(K.JOURNAL, []);
export const saveJournal      = (arr) => ls.set(K.JOURNAL, arr);
export const earnedBadges     = ()    => ls.get(K.BADGES, []);
export const saveEarnedBadges = (arr) => ls.set(K.BADGES, arr);
export const getGFitCfg       = ()    => ls.get(K.GFIT, {});
export const saveGFitCfg      = (cfg) => ls.set(K.GFIT, cfg);
export const isGFitConnected  = ()    => {
  const g = getGFitCfg();
  return !!(g.token && g.expiresAt > Date.now());
};

const ms = d => { const t = Date.parse(d); return Number.isNaN(t) ? null : t; };

/** Redoslijed po vremenu. Zapisi s neispravnim datumom idu na početak i ostaju sačuvani. */
export const byTime = (a, b) => (ms(a.datetime) ?? 0) - (ms(b.datetime) ?? 0);

/** Mjerenja jednog posta: po vremenu, a početno mjerenje i po oznaci (zapisano je na minutu). */
export function checkinsOf(list, fast) {
  // Kod pomaknutog sata kraj nije pouzdan, pa ne smije izbaciti mjerenja.
  const from = ms(fast.startTime), to = fast.original ? Infinity : ms(fast.endTime) ?? Date.now();
  return (list || []).filter(c => {
    if (fast.startCheckinId != null && c.id === fast.startCheckinId) return true;
    const t = ms(c.datetime);
    return t !== null && t >= from && t <= to;
  });
}

/**
 * Bilješke jednog posta. Oznaka posta ima prednost. Vrijeme se koristi samo za bilješke čija oznaka
 * ne odgovara nijednom poznatom postu (stara verzija gubila je vezu pri promjeni početka).
 */
export function journalOf(fast) {
  const known = new Set([...fastHistory().map(f => f.startTime), fastState()?.startTime]);
  const from = ms(fast.startTime), to = ms(fast.endTime) ?? Date.now();
  return getJournal().filter(e => {
    if (e.fastId === fast.startTime) return true;
    if (known.has(e.fastId)) return false;
    const t = ms(e.datetime);
    return t !== null && t >= from && t <= to;
  });
}

/** Početak koji se ne preklapa s dovršenim postovima, ili null. Unos je na minutu, pa se ista minuta pomiče na kraj prošlog posta. */
export function fitStart(date) {
  const ends = fastHistory().map(f => ms(f.endTime)).filter(t => t !== null && t <= Date.now());
  const last = ends.length ? Math.max(...ends) : 0;
  if (date.getTime() >= last) return date;
  return Math.floor(date.getTime() / 60000) === Math.floor(last / 60000) ? new Date(last) : null;
}

/**
 * Sat uređaja pomaknut unatrag tijekom posta daje kraj prije početka. Početak i mjerenja ostaju kako su
 * zabilježeni, trajanje je 0, a `original` čuva izmjereni kraj i označava da trajanje nije pouzdano.
 */
export const fixClock = f => f && f.durationMs < 0
  ? { ...f, original: { endTime: f.endTime, durationMs: f.durationMs }, endTime: f.startTime, durationMs: 0 } : f;

/** Migrate legacy ft_done → ft_history (one-time, v2.0+) */
export function migrateLegacy() {
  const legacyDone = ls.get(K.DONE);
  const hist = ls.get(K.HISTORY);
  if (legacyDone && !hist) ls.set(K.HISTORY, [legacyDone]);
  if (hist?.some(f => f?.durationMs < 0)) ls.set(K.HISTORY, hist.map(fixClock));
  if (legacyDone?.durationMs < 0) ls.set(K.DONE, fixClock(legacyDone));
}
