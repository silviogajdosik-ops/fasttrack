// update.js — siguran prijelaz na novu verziju
// index.html i moduli moraju biti iste verzije. Ako stari service worker posluži stari
// index.html uz novi kod, aplikacija se NE pokreće, nego prvo preuzme novu verziju i osvježi se.

import { APP_VERSION } from './storage.js?v=3.3.0';

const TRY = 'ft_update_try';
const wait = ms => new Promise(r => setTimeout(r, ms));
const session = {
  get: () => { try { return sessionStorage.getItem(TRY); } catch { return null; } },
  set: v  => { try { sessionStorage.setItem(TRY, v); return true; } catch { return false; } },
  del: () => { try { sessionStorage.removeItem(TRY); } catch { /* nije važno */ } },
};

const reached = (sw, states) => new Promise(r => {
  const chk = () => { if (states.includes(sw.state)) r(); };
  sw.addEventListener('statechange', chk); chk();
});

async function activateNew() {
  const reg = await navigator.serviceWorker.register('./sw.js');
  await reg.update().catch(() => {});
  const sw = reg.installing || reg.waiting;
  if (!sw) return;
  await reached(sw, ['installed', 'activating', 'activated', 'redundant']);
  if (sw.state === 'installed') sw.postMessage({ type: 'SKIP_WAITING' });
  await reached(sw, ['activated', 'redundant']);
}

function notice(text, button) {
  document.getElementById('update-notice')?.remove();
  document.querySelectorAll('.screen').forEach(s => { s.style.display = 'none'; });
  const el = document.createElement('div');
  el.id = 'update-notice';
  el.style.cssText = 'padding:40vh 24px 0;text-align:center;color:#eeeeff';
  el.textContent = text;
  if (button) {
    const b = document.createElement('button');
    b.className = 'btn btn-primary'; b.textContent = 'Osvježi'; b.style.marginTop = '16px';
    b.addEventListener('click', () => { session.del(); location.reload(); });
    el.appendChild(b);
  }
  document.body.appendChild(el);
}

/** Preuzima novu verziju i jednom osvježava stranicu. Vraća false ako to nije moguće bez petlje. */
async function refreshOnce(ms) {
  if (session.get()) return false;
  if ('serviceWorker' in navigator) await Promise.race([activateNew().catch(() => {}), wait(ms)]);
  if (!session.set('1')) return false;
  location.reload();
  return true;
}

let upgrading = null;
/** Zovu je mostovi u js/ kad se učita stara verzija. Namjerno nikad ne završava. */
export function upgradeFromOld() {
  upgrading ??= (async () => {
    notice('Preuzimam novu verziju…');
    if (!await refreshOnce(15000)) notice('Nova verzija se nije mogla učitati. Provjeri internet pa osvježi. Podaci su sačuvani.', true);
  })();
  return new Promise(() => {});
}

/** true: aplikacija se smije pokrenuti. false: u tijeku je osvježavanje. */
export async function readyToStart() {
  const same = 'v' + document.documentElement.dataset.version === APP_VERSION;
  const hasSW = 'serviceWorker' in navigator;
  const reg = hasSW ? await Promise.race([navigator.serviceWorker.getRegistration().catch(() => null), wait(1500)]) : null;
  if (same && !reg?.waiting) { session.del(); return true; }

  if (same) return !await refreshOnce(4000); // čeka nova verzija; ako ne uspije, ova je i dalje cjelovita
  upgradeFromOld();
  return false;
}

export function registerSW() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
