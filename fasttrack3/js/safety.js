// safety.js — sigurnosna pravila, upozorenja i provjera unosa
// Tekstovi su namjerno kratki i bez motivacije za dulji post.

export const MIN_AGE = 18;
export const MIN_BMI = 18.5;

export const validAge    = a => Number.isFinite(a) && a >= MIN_AGE && a <= 120;
export const validWeight = w => Number.isFinite(w) && w >= 30 && w <= 350;
export const validFat    = f => Number.isFinite(f) && f >= 2 && f <= 70;

export const MEASURE_ERR = '⚠️ Težina mora biti 30–350 kg, a masnoća 2–70 %';

/** Razlog zbog kojeg post ne smije započeti, ili null. */
export function startBlocker(profile, weight) {
  if (!profile || !validAge(Number(profile.age))) return 'Aplikacija je samo za punoljetne osobe.';
  const bmi = weight / Math.pow(profile.height / 100, 2);
  if (bmi < MIN_BMI) return `BMI ti je ispod ${String(MIN_BMI).replace('.', ',')}. Post se ne preporučuje, razgovaraj s liječnikom.`;
  return null;
}

export const STOP_HTML = `<div class="safety-card">
  <strong>Prekini post ako osjetiš:</strong> vrtoglavicu, izrazitu slabost, lupanje srca, drhtanje ili uporno povraćanje. Ako ne prođe, javi se liječniku.
  <br><strong>Nesvjestica, smetenost ili bol u prsima: zovi 112.</strong>
</div>`;

/** Upozorenje ovisno o trajanju. Prazno do 24 h. */
export function durationWarning(hrs) {
  if (hrs >= 120) return `<div class="safety-card danger">
    <strong>Više od 5 dana posta.</strong> Javi se liječniku danas, prije nego što ponovno počneš normalno jesti.
    Nagli povratak hrani tada može opasno poremetiti minerale u krvi (refeeding sindrom).</div>`;
  if (hrs >= 48) return `<div class="safety-card danger">
    <strong>Više od 48 sati posta.</strong> Ne nastavljaj bez liječničkog nadzora.</div>`;
  if (hrs >= 24) return `<div class="safety-card warn">
    <strong>Prošla su 24 sata.</strong> Dobar je trenutak za završetak. Dulji post samo u dogovoru s liječnikom.</div>`;
  return '';
}
