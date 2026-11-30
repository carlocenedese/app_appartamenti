/* eslint-disable -- file di prova per il browser o per use_figma, non codice dell'app */
// Robin · collegamenti del prototipo (pagina «Schermate · Banca Indaco chiaro», file opA0ze2GoaeMdNWvWKNuvI).
// Script per use_figma: si può rilanciare quando si vuole, rimette tutti i collegamenti
// (setReactionsAsync sostituisce quelli del nodo). Non crea né cancella nodi.
// Ogni riga: [schermata, cosa cliccare, azione, destinazione, opzioni].
//   cosa cliccare: testo esatto (spazi normali), "#id" per un nodo, "@frame" per tutta la schermata.
//   azione: go (vai a), ov (apri sopra), sw (sostituisci il pannello), close (chiudi il pannello), back, none (togli).
//   opzioni: n = quale occorrenza del testo (da 0), tr = transizione (avanti, indietro), hover = al passaggio, card = card con passaggio del mouse,
//   click = anche al clic (con hover), up = livelli da risalire, crumb = solo nella fascia delle briciole.

const S = {
  b1: '62:3502',
  b2: '62:3547',
  b3: '62:3612',
  b4: '62:3656',
  b5: '62:3708',
  s01a: '59:3435',
  s01b: '60:3451',
  s01c: '60:3503',
  s01d: '60:3550',
  home: '26:1105',
  s03: '27:276',
  s04: '27:556',
  s05: '43:2989',
  s05b: '27:754',
  s06: '28:814',
  s07: '44:3324',
  s07b: '50:2990',
  s08: '45:3587',
  s09: '31:1163',
  s10: '52:3657',
  s11: '31:1696',
  s12: '31:1954',
  s12b: '56:3466',
  s12c: '56:3793',
  s13: '32:2128',
  s14: '32:2394',
  s15: '33:1915',
  s16: '33:2251',
  s17: '33:2464',
  s18: '33:2746',
  s19: '34:2605',
  s20: '34:2774',
  s14_1: '179:7646',
  s14_2: '179:7895',
  s14_4: '179:8121',
  s14_5: '179:8352',
  s14_6: '179:8579',
  s20_2: '180:5190',
  s20_3: '180:5405',
  s20_4: '180:5614',
  s20_5: '180:5853',
  home_car: '180:6064',
  home_err: '180:6378',
  p2: '82:4238',
  p3a: '83:4894',
  p3b: '83:4926',
  p4a: '83:4947',
  p4b: '83:4493',
  p5: '83:4880',
};

// Barra laterale, ricerca, briciole e schede: uguali in tutte le schermate dell'app.
const NAV = {
  Home: S.home,
  'Da rivedere': S.s03,
  Appartamenti: S.s05,
  'Scadenze e pagamenti': S.s15,
  'Saldo tra conti': S.s16,
  'Tasse e stime': S.s17,
};
// Impostazioni: la riga dell'account in fondo alla barra laterale (come in Claude)
const TABS = {
  'Affitti e pagamenti': S.s06,
  Bollette: S.s07,
  Conguaglio: S.s08,
  Inquilini: S.s09,
  Condominio: S.s11,
  Excel: S.s13,
  Storico: S.s12,
};

const L = [
  // 1 · Primo avvio: benvenuto, poi «Apri una cartella di Robin»
  [S.b1, 'Avanti', 'go', S.b2, { tr: 'avanti' }],
  [S.b1, 'Salta', 'go', S.b5, { tr: 'avanti' }],
  [S.b2, 'Avanti', 'go', S.b3, { tr: 'avanti' }],
  [S.b2, 'Indietro', 'go', S.b1, { tr: 'indietro' }],
  [S.b3, 'Avanti', 'go', S.b4, { tr: 'avanti' }],
  [S.b3, 'Indietro', 'go', S.b2, { tr: 'indietro' }],
  [S.b4, 'Avanti', 'go', S.b5, { tr: 'avanti' }],
  [S.b4, 'Indietro', 'go', S.b3, { tr: 'indietro' }],
  [S.b5, 'Apri una cartella di Robin', 'go', S.s01b, { tr: 'avanti' }],
  [S.b5, 'Inizia da zero', 'go', S.s01a, { tr: 'avanti' }],
  [S.b5, 'Indietro', 'go', S.b4, { tr: 'indietro' }],
  [S.s01b, 'Avanti', 'go', S.s01c, { tr: 'avanti' }],
  [S.s01b, 'Indietro', 'go', S.b5, { tr: 'indietro' }],
  [S.s01c, 'Apri Robin', 'go', S.s01d, { tr: 'avanti' }],
  [S.s01c, 'Indietro', 'go', S.s01b, { tr: 'indietro' }],
  [S.s01d, 'Vai alla Home', 'go', S.home],
  [S.s01a, '@frame', 'back'],
  [S.s19, '@frame', 'back'], // schermate senza seguito: un clic torna indietro

  // 2 · Confermare una bolletta arrivata
  [S.home, 'Rivedi (5)', 'go', S.s03],
  [S.home, 'Rivedi', 'go', S.s03],
  [S.s03, 'Conferma la bolletta', 'go', S.p2],
  [S.s03, 'Salta per ora', 'go', S.home],
  [S.s03, 'Movimenti (2)', 'go', S.s04],
  [S.s04, 'Documenti (3)', 'go', S.s03],
  // P2: «Annulla» 0 = la conferma appena fatta, 1 = quella di Paolo (nessun collegamento), 2 = l'avviso in basso
  [S.p2, 'Annulla', 'go', S.home, { n: 0 }],
  [S.p2, 'Annulla', 'none', null, { n: 1 }],
  [S.p2, 'Annulla', 'go', S.home, { n: 2 }],
  [S.p2, 'Rivedi (4)', 'none', null], // la bolletta in 03 è quella appena confermata
  [S.p2, 'Rivedi', 'none', null], // riga «4 voci da rivedere»: la prima è la bolletta appena confermata
  [S.p2, 'Controlla il bonifico', 'go', S.s04],
  [S.p2, 'Apri la scadenza', 'go', S.s15],
  [S.p2, 'Apri il conguaglio', 'go', S.s08],
  [S.p2, 'Via dei Tigli 4', 'go', S.s08],
  [S.p2, 'Vicolo del Pozzo 7', 'go', S.s06],

  // 3 · Affitto di Giulia: prima il bonifico da verificare, il sollecito solo dalla 06
  [S.home, 'Controlla il bonifico', 'go', S.s04],
  [S.s06, 'Controlla il bonifico', 'go', S.s04],
  [S.s06, 'Prepara sollecito', 'ov', S.p3a],
  [S.p3a, 'Copia il testo', 'sw', S.p3b],
  [S.p3a, 'Chiudi', 'close'],
  [S.p3b, 'Chiudi', 'close'],
  [S.p3b, 'Testo copiato', 'close'],
  ['83:4894', '#83:4897', 'close'],
  ['83:4926', '#83:4929', 'close'],
  ['83:4947', '#83:4950', 'close'],
  ['83:4880', '#83:4883', 'close'], // le ✕

  [S.p3a, 'Prima controlla: un bonifico del 05/11 potrebbe essere suo', 'go', S.s04],
  [S.p3b, 'Prima controlla: un bonifico del 05/11 potrebbe essere suo', 'go', S.s04],
  [S.home, 'Vicolo del Pozzo 7', 'go', S.s06],

  // 4 · Segnare un saldo del conguaglio
  [S.home, 'Apri il conguaglio', 'go', S.s08],
  [S.home, 'Apri la scadenza', 'go', S.s15],
  [S.home, 'Via dei Tigli 4', 'go', S.s08],
  [S.s08, 'Segna un saldo', 'ov', S.p4a],
  [S.p4a, 'Annulla', 'close'],
  [S.p4a, 'Segna saldato', 'go', S.p4b],
  [S.p4b, 'Annulla', 'go', S.s08],
  [S.s08, 'Anna V.', 'go', S.s10],
  [S.p4b, 'Anna V.', 'go', S.s10],

  // 5 · Correggere un mese di Anna
  [S.s10, 'nov', 'ov', S.p5, { n: 1, up: 1 }],
  [S.p5, 'Annulla', 'close'],
  [S.p5, 'Salva la correzione', 'close'],
  [S.s10, 'Inquilini', 'go', S.s09, { n: 0, crumb: true }],
  [S.s10, 'Via dei Tigli 4', 'go', S.s08, { crumb: true }],
  [S.s09, 'Anna V.', 'go', S.s10],
  [S.s09, 'Continua il subentro', 'go', S.s14],
  [S.s10, 'Continua il subentro', 'go', S.s14],
  [S.s14, 'Salva ed esci', 'go', S.s09],

  // 6 · Girare in un appartamento
  // card cliccabili intere: il passaggio del mouse (bordo indaco) resta del componente
  [S.s05, '#150:5958', 'go', S.s07, { card: true }],
  [S.s05, '#150:6016', 'go', S.s06, { card: true }],
  [S.s05, 'Tabella', 'go', S.s05b, { up: 1 }],
  [S.s05b, 'Card', 'go', S.s05, { up: 1 }],
  [S.s07, 'Tipologia: tutte', 'go', S.s07b],
  [S.s07b, '@frame', 'go', S.s07],
  [S.s12, '#56:3428', 'go', S.s12b, { hover: true, click: true }],
  [S.s12b, '@frame', 'go', S.s12],
  [S.s12c, '@frame', 'go', S.s12], // la legenda degli stati si apre al passaggio sulla «i» (componente Info legenda)

  // 7 · Subentro, i sei passi: frecce ‹ e › in fondo (per id: sono Pulsante icona senza testo)
  [S.s14_1, '#179:7715', 'go', S.s14_2, { tr: 'avanti' }],
  [S.s14_2, '#179:7961', 'go', S.s14_1, { tr: 'indietro' }],
  [S.s14_2, '#179:7964', 'go', S.s14, { tr: 'avanti' }],
  [S.s14, '#172:4818', 'go', S.s14_2, { tr: 'indietro' }],
  [S.s14, '#172:4822', 'go', S.s14_4, { tr: 'avanti' }],
  [S.s14_4, '#179:8187', 'go', S.s14, { tr: 'indietro' }],
  [S.s14_4, '#179:8190', 'go', S.s14_5, { tr: 'avanti' }],
  [S.s14_5, '#179:8418', 'go', S.s14_4, { tr: 'indietro' }],
  [S.s14_5, '#179:8421', 'go', S.s14_6, { tr: 'avanti' }],
  [S.s14_6, '#179:8645', 'go', S.s14_5, { tr: 'indietro' }],
  [S.s14_6, '#179:8826', 'go', S.s09],
  [S.s14_1, 'Salva ed esci', 'go', S.s09],
  [S.s14_2, 'Salva ed esci', 'go', S.s09],
  [S.s14_4, 'Salva ed esci', 'go', S.s09],
  [S.s14_5, 'Salva ed esci', 'go', S.s09],
  [S.s14_6, 'Salva ed esci', 'go', S.s09],

  // 8 · Aggiungi appartamento, cinque passi nella finestra
  [S.s05, '#43:2999', 'go', S.s20],
  [S.s20, '#172:4826', 'go', S.s20_2, { tr: 'avanti' }],
  [S.s20, 'Annulla', 'go', S.s05],
  [S.s20, '#172:4772', 'go', S.s05],
  [S.s20_2, '#180:5402', 'go', S.s20, { tr: 'indietro' }],
  [S.s20_2, '#180:5234', 'go', S.s20_3, { tr: 'avanti' }],
  [S.s20_2, '#180:5210', 'go', S.s05],
  [S.s20_3, '#180:5611', 'go', S.s20_2, { tr: 'indietro' }],
  [S.s20_3, '#180:5449', 'go', S.s20_4, { tr: 'avanti' }],
  [S.s20_3, '#180:5425', 'go', S.s05],
  [S.s20_4, '#180:5850', 'go', S.s20_3, { tr: 'indietro' }],
  [S.s20_4, '#180:5658', 'go', S.s20_5, { tr: 'avanti' }],
  [S.s20_4, '#180:5634', 'go', S.s05],
  [S.s20_5, '#180:6055', 'go', S.s20_4, { tr: 'indietro' }],
  [S.s20_5, '#180:6058', 'go', S.s05],
  [S.s20_5, '#180:5873', 'go', S.s05],

  // 9 · Stati della Home: un clic torna alla Home normale
  [S.home_car, '@frame', 'go', S.home],
  [S.home_err, 'Riprova', 'go', S.home],
];

const FLOWS = [
  ['1 · Primo avvio', S.b1],
  ['2 · Una mattina dalla Home', S.home],
  ['3 · Conguaglio: segnare un saldo', S.s08],
  ['4 · Girare in un appartamento', S.s05],
  ['5 · Subentro, dal primo passo', S.s14_1],
  ['6 · Aggiungi appartamento', S.s20],
];

// ---------------------------------------------------------------------------------------------
const pg = await figma.getNodeByIdAsync('22:679');
await figma.setCurrentPageAsync(pg);
const norm = (s) => s.replace(/\s/g, ' ');
const ease = { type: 'EASE_OUT' };
const TR = {
  avanti: { type: 'PUSH', direction: 'LEFT', matchLayers: false, easing: ease, duration: 0.3 },
  indietro: { type: 'PUSH', direction: 'RIGHT', matchLayers: false, easing: ease, duration: 0.3 },
  ov: { type: 'DISSOLVE', easing: ease, duration: 0.15 },
};
const act = (a, dest, o = {}) => {
  if (a === 'close') return { type: 'CLOSE' };
  if (a === 'back') return { type: 'BACK' };
  const navigation = { go: 'NAVIGATE', ov: 'OVERLAY', sw: 'SWAP' }[a];
  const transition = o.tr ? TR[o.tr] : a === 'go' ? null : TR.ov;
  return { type: 'NODE', destinationId: dest, navigation, transition, resetScrollPosition: true };
};
const reaction = (a, dest, o = {}) => ({
  trigger: { type: o.hover ? 'ON_HOVER' : 'ON_CLICK' },
  actions: [act(a, dest, o)],
});
const sideOf = (f) => f.children.find((c) => c.name === 'Barra laterale');
const inSide = (f, n) => {
  const s = sideOf(f);
  for (let p = n; p; p = p.parent) if (p === s) return true;
  return false;
};
const target = (t, o) => {
  let n = t;
  if (o.up) for (let i = 0; i < o.up; i++) n = n.parent;
  else if (t.parent.type === 'INSTANCE') n = t.parent;
  return n;
};
const done = [],
  miss = [];
const apply = async (node, r, tag) => {
  await node.setReactionsAsync(r ? [].concat(r) : []);
  done.push(tag);
};

// collegamenti comuni
const app = [];
for (const id of Object.values(S)) {
  const f = await figma.getNodeByIdAsync(id);
  if (!f) {
    miss.push('schermata ' + id);
    continue;
  }
  if (sideOf(f)) app.push(f);
}
for (const f of app) {
  const side = sideOf(f);
  for (const t of side.findAll((n) => n.type === 'TEXT' && NAV[norm(n.characters)]))
    if (NAV[t.characters] !== f.id)
      await apply(
        t.parent.type === 'INSTANCE' ? t.parent : t,
        reaction('go', NAV[t.characters]),
        f.name + ' › ' + t.characters,
      );
  const acc = side.findOne((n) => n.name === 'Account e impostazioni');
  if (acc && f.id !== S.s18)
    await apply(acc, reaction('go', S.s18), f.name + ' › account e impostazioni');
  const search = f.findOne(
    (n) => n.type === 'TEXT' && norm(n.characters).startsWith('Cerca bollette'),
  );
  if (search && f.id !== S.s19)
    await apply(search.parent, reaction('go', S.s19), f.name + ' › ricerca');
  for (const t of f.findAll(
    (n) => n.type === 'TEXT' && n.parent.name === 'Scheda' && TABS[norm(n.characters)],
  ))
    if (TABS[norm(t.characters)] !== f.id)
      await apply(
        t.parent,
        reaction('go', TABS[norm(t.characters)]),
        f.name + ' › scheda ' + t.characters,
      );
  // briciole: «Appartamenti» fuori dalla barra laterale, nella fascia alta
  const crumb = f.findOne(
    (n) =>
      n.type === 'TEXT' &&
      n.characters === 'Appartamenti' &&
      !inSide(f, n) &&
      n.absoluteBoundingBox.y - f.absoluteBoundingBox.y < 130 &&
      n.absoluteBoundingBox.height < 20,
  );
  if (crumb && f.id !== S.s05) await apply(crumb, reaction('go', S.s05), f.name + ' › briciola');
}

// collegamenti dei flussi
for (const [src, what, a, dest, o = {}] of L) {
  const f = await figma.getNodeByIdAsync(src);
  const tag = f.name + ' › ' + what;
  let node = null;
  if (what === '@frame') node = f;
  else if (what.startsWith('#')) node = await figma.getNodeByIdAsync(what.slice(1));
  else {
    const all = f.findAll(
      (n) =>
        n.type === 'TEXT' &&
        norm(n.characters) === what &&
        !inSide(f, n) &&
        (!o.crumb ||
          (n.absoluteBoundingBox.y - f.absoluteBoundingBox.y > 64 &&
            n.absoluteBoundingBox.y - f.absoluteBoundingBox.y < 130)),
    );
    const t = all[o.n || 0];
    if (t) node = target(t, o);
  }
  if (!node) {
    miss.push(tag);
    continue;
  }
  let r =
    a === 'none'
      ? null
      : o.click
        ? [reaction(a, dest, o), reaction(a, dest, { ...o, hover: false })]
        : reaction(a, dest, o);
  if (o.card)
    r = [
      {
        trigger: { type: 'ON_HOVER' },
        actions: [
          {
            type: 'NODE',
            destinationId: node.mainComponent.parent.children.find((c) => c.name === 'Stato=Sopra')
              .id,
            navigation: 'CHANGE_TO',
            transition: null,
          },
        ],
      },
      r,
    ];
  await apply(node, r, tag);
}

pg.flowStartingPoints = FLOWS.map(([name, nodeId]) => ({ name, nodeId }));
const nodiCliccabili = pg.findAll((n) => 'reactions' in n && n.reactions.length > 0).length;
return {
  collegamenti: done.length,
  nodiCliccabili,
  schermateApp: app.length,
  mancanti: miss,
  flussi: pg.flowStartingPoints.length,
};
