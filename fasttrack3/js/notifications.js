// Most za v3.2.0. Kod aplikacije je u app/.
// Preglednik može imati spremljen dio starih modula, a ostatak zatražiti s mreže. Ovdje zato postoje sva
// stara imena, da povezivanje modula ne padne, a await nikad ne završava, pa se stara verzija ne pokreće.
// Umjesto toga preuzima se nova verzija i stranica se jednom osvježi.
import { upgradeFromOld } from '../app/update.js?v=3.3.0';
export const getNotifSettings = undefined, saveNotifSettings = undefined, initNotifications = undefined, requestNotifPermission = undefined, scheduleCheckinReminder = undefined, checkPhaseMilestone = undefined, setCheckinHour = undefined, toggleMilestones = undefined, enableNotifications = undefined, disableNotifications = undefined, renderNotifSettings = undefined;
await upgradeFromOld();
