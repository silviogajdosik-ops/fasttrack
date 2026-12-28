// Most za v3.2.0. Kod aplikacije je u app/.
// Preglednik može imati spremljen dio starih modula, a ostatak zatražiti s mreže. Ovdje zato postoje sva
// stara imena, da povezivanje modula ne padne, a await nikad ne završava, pa se stara verzija ne pokreće.
// Umjesto toga preuzima se nova verzija i stranica se jednom osvježi.
import { upgradeFromOld } from '../app/update.js?v=3.3.0';
export const APP_VERSION = undefined, K = undefined, ls = undefined, getProfile = undefined, fastState = undefined, checkins = undefined, doneFast = undefined, fastHistory = undefined, getJournal = undefined, saveJournal = undefined, earnedBadges = undefined, saveEarnedBadges = undefined, getGFitCfg = undefined, saveGFitCfg = undefined, isGFitConnected = undefined, migrateLegacy = undefined;
await upgradeFromOld();
