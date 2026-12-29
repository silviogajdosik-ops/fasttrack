// Most za v3.2.0. Kod aplikacije je u app/.
// Preglednik može imati spremljen dio starih modula, a ostatak zatražiti s mreže. Ovdje zato postoje sva
// stara imena, da povezivanje modula ne padne, a await nikad ne završava, pa se stara verzija ne pokreće.
// Umjesto toga preuzima se nova verzija i stranica se jednom osvježi.
import { upgradeFromOld } from '../app/update.js?v=3.3.0';
export const onTab = undefined, getActiveTab = undefined, showTab = undefined, moveNavPill = undefined, onModalOpen = undefined, openModal = undefined, closeModal = undefined, toast = undefined, showScreen = undefined, updateHeaderName = undefined, dtLocalStr = undefined, fmtDate = undefined, fmtDur = undefined, fmtDurStr = undefined;
await upgradeFromOld();
