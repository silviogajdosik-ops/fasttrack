// badges.js — značke samo za redovito bilježenje
// Namjerno nema nagrada za trajanje ni broj postova, ni za gubitak težine ili masti.
// Stari zapisi o takvim značkama ostaju spremljeni, ali se ne prikazuju.

import { checkins, earnedBadges, saveEarnedBadges } from './storage.js?v=3.3.0';
import { toast } from './ui.js?v=3.3.0';

export const BADGES = [
  { id:'consist',  icon:'📅', name:'7 mjerenja',  color:'#a78bfa', n:7  },
  { id:'dedicatd', icon:'📒', name:'14 mjerenja', color:'#00d4ff', n:14 },
  { id:'commited', icon:'🗂️', name:'30 mjerenja', color:'#ffb340', n:30 },
];

export function checkBadges() {
  const total = checkins().length;
  for (const b of BADGES) {
    const arr = earnedBadges();
    if (total < b.n || arr.some(x => x.id === b.id)) continue;
    arr.push({ id: b.id, earnedAt: Date.now(), fastStart: 'lifetime' });
    saveEarnedBadges(arr);
    toast(`${b.icon} Zabilježeno: ${b.name}`);
  }
}

export function buildBadgeGrid() {
  const ids = new Set(earnedBadges().map(b => b.id));
  return BADGES.map(b => `<div class="bg-badge ${ids.has(b.id) ? 'earned' : 'locked'}">
      <div class="bg-icon">${b.icon}</div>
      <div class="bg-name">${b.name}</div>
    </div>`).join('');
}
