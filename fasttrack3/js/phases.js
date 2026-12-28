// phases.js — razdoblja posta, podrška u teškom trenutku, pomoćne funkcije
// Opisi su oprezni: vremena su okvirna i razlikuju se od osobe do osobe.
// Nakon 24 h nema odbrojavanja ni pohvala za dulji post.

export const PHASES = [
  { id:0, h0:0,   h1:12,       color:'#7d7d99', icon:'🔋', range:'0 – 12h',   name:'Rani post',
    bullets:['Tijelo troši energiju zadnjeg obroka i zalihe glikogena','Inzulin postupno pada'],
    desc:'Tijelo koristi energiju iz hrane i glikogena.',
    title:'Post je počeo', body:'Pij dovoljno vode. Prestati možeš u svakom trenutku.' },
  { id:1, h0:12,  h1:24,       color:'#00d4ff', icon:'💧', range:'12 – 24h',  name:'Prijelaz na masti',
    bullets:['Zalihe glikogena u jetri se smanjuju','Udio masti u potrošnji energije raste','Vrijeme prijelaza razlikuje se od osobe do osobe'],
    desc:'Tijelo sve više koristi masti.',
    title:'Tijelo sve više koristi masti', body:'Glad, umor i razdražljivost mogu se pojaviti. Ako ti nije dobro, završi post.' },
  { id:2, h0:24,  h1:48,       color:'#ffb340', icon:'⚠️', range:'24 – 48h',  name:'Dulje od 24 sata',
    bullets:['Dulji post donosi veći rizik od slabosti i gubitka tekućine i minerala','Izgubljena težina velikim je dijelom voda'],
    desc:'Dulji post samo u dogovoru s liječnikom.',
    title:'Razmisli o završetku', body:'Dulje nije nužno bolje. Dulji post ima smisla samo u dogovoru s liječnikom.' },
  { id:3, h0:48,  h1:120,      color:'#ff7043', icon:'⚠️', range:'48 – 120h', name:'Dulje od 48 sati',
    bullets:['Ne nastavljaj bez liječničkog nadzora','Gubi se i mišićna masa, ne samo mast'],
    desc:'Ne nastavljaj bez liječničkog nadzora.',
    title:'Potreban je liječnički nadzor', body:'Tvrdnje da ovako dug post obnavlja imunitet kod zdravih ljudi nisu dokazane.' },
  { id:4, h0:120, h1:Infinity, color:'#ff4569', icon:'⛔', range:'120h+',      name:'Dulje od 5 dana',
    bullets:['Povratak hrani može biti opasan bez nadzora','Javi se liječniku danas'],
    desc:'Javi se liječniku prije ponovnog uzimanja hrane.',
    title:'Javi se liječniku danas', body:'Nakon više od 5 dana bez hrane i povratak hrani traži stručni nadzor.' },
];

export const STRUGGLING = {
  hunger:{ msgs:[
    'Glad često dolazi u valovima. Popij vodu i odmori se. Ako ne prolazi ili ti nije dobro, slobodno jedi.',
    'Glad je normalan signal. Ne moraš je pobijediti. Završiti post sada sasvim je u redu.' ]},
  cravings:{ msgs:[
    'Želja za određenom hranom često prođe kad promijeniš prostor ili se nečim zabaviš. Ako ne prođe, slobodno jedi.' ]},
  energy:{ msgs:[
    'Sjedni ili lezi i popij vodu. Ne vozi i ne vježbaj dok si slab. Ako slabost ne prolazi, završi post.' ]},
  boredom:{ msgs:[
    'Prošetaj, nazovi nekoga ili se pozabavi nečim rukama. Ako si zapravo gladan, slobodno jedi.' ]},
  social:{ msgs:[
    'Obrok s drugima vrijedi više od brojke na satu. Možeš završiti post i jesti s njima.',
    'Ako se netko brine zbog tvog posta, saslušaj ga. Drugi ponekad prije primijete da ti nije dobro.' ]},
  quit:{ msgs:[
    'Završi post kad god želiš. To nije neuspjeh i ne trebaš razlog.' ]},
};

export function getPhase(hrs) {
  let cur = PHASES[0];
  for (const p of PHASES) if (hrs >= p.h0) cur = p;
  return cur;
}

export function phaseProgress(hrs, phase) {
  if (phase.id >= 2) return 1; // nakon 24 h nema napretka prema "sljedećoj razini"
  return Math.min(1, Math.max(0, (hrs - phase.h0) / (phase.h1 - phase.h0)));
}
