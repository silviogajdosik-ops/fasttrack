// safety.js — sigurnosna pravila, upozorenja i provjera unosa
// Jedini izvor sigurnosnih tekstova: Home, podrška, završetak i izvještaj koriste iste.
// Izvori: NHS (palpitacije, hipoglikemija), Johns Hopkins (tko ne bi trebao postiti), NICE CG32 (refeeding).

export const MIN_AGE = 18;
export const MIN_BMI = 18.5;

export const validAge    = a => Number.isFinite(a) && a >= MIN_AGE && a <= 120;
export const validHeight = h => Number.isFinite(h) && h >= 100 && h <= 250;
export const validWeight = w => Number.isFinite(w) && w >= 30 && w <= 350;
export const validFat    = f => Number.isFinite(f) && f >= 2 && f <= 70;
export const validDate   = d => typeof d === 'string' && !Number.isNaN(Date.parse(d));

export const MEASURE_ERR = '⚠️ Težina mora biti 30–350 kg, a masnoća 2–70 %';

/** Razlog zbog kojeg post ne smije započeti, ili null. */
export function startBlocker(profile, weight) {
  if (!profile || !validAge(Number(profile.age))) return 'Aplikacija je samo za punoljetne osobe.';
  const height = Number(profile.height);
  if (!validHeight(height)) return 'Visina u profilu nije ispravna. Ispravi je prije početka.';
  if (!validWeight(weight)) return 'Težina nije ispravna.';
  if (weight / Math.pow(height / 100, 2) < MIN_BMI) return `BMI ti je ispod ${String(MIN_BMI).replace('.', ',')}. Post se ne preporučuje, razgovaraj s liječnikom.`;
  return null;
}

export const STOP_HTML = `<div class="safety-card danger">
  <strong>Odmah zovi 112</strong> ako imaš bol u prsima, otežano disanje, lupanje srca koje ne prestaje, smetenost, ili ako si se onesvijestio ili osjećaš da ćeš se onesvijestiti.
  <br><strong>Prekini post</strong> kod vrtoglavice, slabosti, drhtanja, povraćanja ili bilo kojeg neuobičajenog simptoma. Ne čekaj da prođe. Ako se ne oporaviš brzo, javi se liječniku.
</div>`;

const REFEED_RISK = 'Rizik je veći i nakon kraćeg posta ako si mršav, nedavno si puno smršavio, piješ puno alkohola ili uzimaš inzulin, diuretike, antacide ili kemoterapiju.';

/** Upozorenje ovisno o trajanju. Prazno do 24 h, što ne znači da je kraći post zajamčeno siguran. */
export function durationWarning(hrs) {
  if (hrs >= 120) return `<div class="safety-card danger">
    <strong>Više od 5 dana posta.</strong> Javi se liječniku danas, prije nego što ponovno počneš normalno jesti.
    Nagli povratak hrani tada može opasno poremetiti minerale u krvi (refeeding sindrom).</div>`;
  if (hrs >= 48) return `<div class="safety-card danger">
    <strong>Više od 48 sati posta.</strong> Završi post ili se javi liječniku. Ne nastavljaj bez njegova nadzora.</div>`;
  if (hrs >= 24) return `<div class="safety-card warn">
    <strong>Prošla su 24 sata.</strong> Završi post, osim ako ti je liječnik odobrio dulji. Dulje nije bolje, a može biti opasno.</div>`;
  return '';
}

/** Kartica o povratku hrani u izvještaju. */
export function refeedHtml(hrs, unreliable = false) {
  if (hrs >= 120) return durationWarning(hrs);
  return `<div class="safety-card warn">
    <strong>Povratak hrani.</strong> ${hrs >= 24 || unreliable
      ? 'Nakon posta duljeg od jednog dana pitaj liječnika kako se vratiti prehrani, osobito ako pripadaš rizičnoj skupini.'
      : 'Ako pripadaš rizičnoj skupini, pitaj liječnika kako se vratiti prehrani.'} ${REFEED_RISK}
    <br>Ako se nakon jela pojave slabost, smetenost, otekline ili lupanje srca, odmah potraži hitnu pomoć.</div>`;
}
