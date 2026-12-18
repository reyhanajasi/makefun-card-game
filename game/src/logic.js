// EMBER LEDGER — pure game rules. No DOM here, so Node tests import this file directly.
//
// One mechanic, two edges:
//   ECHO   — playing the same suit back-to-back in a turn raises the Echo chain;
//            every link past the first adds +2 to that card's attack / block / heal.
//   LEDGER — the Warden writes down every suit you play. A suit recorded 3 times
//            becomes KNOWN: the Warden gains 3 armour against that suit's attacks
//            for the rest of the duel. Chain loud, then switch suits before it learns you.

export const SUITS = [
  { id: 'ember', name: 'Ember', glyph: '▲', color: '#ff7a2f', deep: '#8a2408' },
  { id: 'tide',  name: 'Tide',  glyph: '≈', color: '#35b6ff', deep: '#0a3d66' },
  { id: 'thorn', name: 'Thorn', glyph: '◆', color: '#7ee05a', deep: '#1d4d12' },
  { id: 'gale',  name: 'Gale',  glyph: '✦', color: '#c99aff', deep: '#3d1a66' },
];
export const suitById = (id) => SUITS.find((s) => s.id === id);

// 9 designs per suit × 4 suits = a 36-card deck. [cost, kind, value, draw]
const DESIGNS = [
  [1, 'attack', 4, 0],
  [1, 'block', 5, 0],
  [1, 'attack', 3, 1],
  [2, 'attack', 8, 0],
  [2, 'block', 9, 0],
  [2, 'heal', 5, 0],
  [2, 'attack', 6, 1],
  [3, 'attack', 13, 0],
  [3, 'ward', 7, 0], // attack 7 and block 7
];
const NAMES = {
  ember: ['Cinder Jab', 'Ashen Veil', 'Spark Slip', 'Forge Blow', 'Coal Wall', 'Warmth', 'Flare Step', 'Pyre Fall', 'Brand & Bulwark'],
  tide: ['Ripple Cut', 'Mist Veil', 'Current Slip', 'Breaker Blow', 'Reef Wall', 'Spring Mend', 'Undertow', 'Deluge Fall', 'Tide & Bulwark'],
  thorn: ['Briar Jab', 'Bark Veil', 'Seed Slip', 'Root Blow', 'Hedge Wall', 'Sap Mend', 'Vine Step', 'Canopy Fall', 'Thorn & Bulwark'],
  gale: ['Gust Jab', 'Cloud Veil', 'Draft Slip', 'Cyclone Blow', 'Sky Wall', 'Breath Mend', 'Tailwind', 'Tempest Fall', 'Gale & Bulwark'],
};

export function buildDeck() {
  const deck = [];
  for (const suit of SUITS)
    DESIGNS.forEach(([cost, kind, value, draw], i) =>
      deck.push({ uid: `${suit.id}-${i}`, suit: suit.id, name: NAMES[suit.id][i], cost, kind, value, draw }));
  return deck;
}

export const WARDENS = [
  { name: 'Warden Ashka', title: 'Keeper of the First Page', hp: 28, intent: [6, 8, 7, 9], hue: '#ff7a2f', glyph: '▲' },
  { name: 'Warden Morvain', title: 'The Tide Accountant', hp: 38, intent: [8, 10, 7, 11], hue: '#35b6ff', glyph: '≈' },
  { name: 'Warden Vesskar', title: 'High Auditor of Thorns', hp: 48, intent: [10, 12, 9, 13], hue: '#7ee05a', glyph: '◆' },
];

export const KNOWN_AT = 3;      // ledger entries before a suit becomes known
export const KNOWN_ARMOUR = 3;  // damage shaved off attacks of a known suit
export const ECHO_BONUS = 2;    // +value per echo link past the first

// Small deterministic RNG (mulberry32) so ?seed= and tests reproduce a run exactly.
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function newGame(seed = 1) {
  const rand = rng(seed);
  const state = {
    seed, rand,
    screen: 'title', // title | duel | victory | defeat
    wardenIndex: 0,
    player: { hp: 40, maxHp: 40, block: 0, energy: 3, maxEnergy: 3 },
    warden: null,
    deck: shuffled(buildDeck(), rand),
    hand: [], discard: [],
    ledger: { ember: 0, tide: 0, thorn: 0, gale: 0 },
    echoSuit: null, echoChain: 0,
    turn: 1, cardsPlayed: 0, bestEcho: 0,
    log: 'Chain one suit to Echo louder — but the Warden is writing it down.',
    lastEvent: null,
  };
  startDuel(state, 0);
  return state;
}

export function startDuel(state, index) {
  const w = WARDENS[index];
  state.wardenIndex = index;
  state.warden = { ...w, hp: w.hp, maxHp: w.hp, block: 0, intentIndex: 0 };
  state.ledger = { ember: 0, tide: 0, thorn: 0, gale: 0 }; // each Warden keeps its own page
  state.echoSuit = null; state.echoChain = 0;
  state.player.block = 0; state.player.energy = state.player.maxEnergy;
  state.discard.push(...state.hand); state.hand = [];
  draw(state, 5);
  state.log = `${w.name}, ${w.title}, opens a fresh page.`;
}

export function draw(state, n) {
  for (let i = 0; i < n; i++) {
    if (state.hand.length >= 7) return;
    if (!state.deck.length) {
      if (!state.discard.length) return;
      state.deck = shuffled(state.discard, state.rand);
      state.discard = [];
    }
    state.hand.push(state.deck.pop());
  }
}

export const isKnown = (state, suit) => state.ledger[suit] >= KNOWN_AT;
export const echoBonusFor = (state, card) =>
  state.echoSuit === card.suit ? Math.min(state.echoChain, 3) * ECHO_BONUS : 0;

// Preview of what a card would do right now — the UI prints this on the card face.
export function preview(state, card) {
  const bonus = echoBonusFor(state, card);
  const known = isKnown(state, card.suit);
  const attack = card.kind === 'attack' || card.kind === 'ward'
    ? Math.max(1, card.value + bonus - (known ? KNOWN_ARMOUR : 0)) : 0;
  const block = card.kind === 'block' ? card.value + bonus
    : card.kind === 'ward' ? card.value + bonus : 0;
  const heal = card.kind === 'heal' ? card.value + bonus : 0;
  return { bonus, known, attack, block, heal, draw: card.draw };
}

export function playCard(state, handIndex) {
  if (state.screen !== 'duel') return { ok: false, why: 'not-duelling' };
  const card = state.hand[handIndex];
  if (!card) return { ok: false, why: 'no-card' };
  if (card.cost > state.player.energy) return { ok: false, why: 'energy' };

  const p = preview(state, card);
  state.player.energy -= card.cost;
  state.hand.splice(handIndex, 1);
  state.discard.push(card);
  state.cardsPlayed++;

  // Echo chain first (bonus was computed from the chain before this card)…
  state.echoChain = state.echoSuit === card.suit ? state.echoChain + 1 : 1;
  state.echoSuit = card.suit;
  state.bestEcho = Math.max(state.bestEcho, state.echoChain);
  // …then the Ledger records the suit, possibly making it known from the NEXT card on.
  const wasKnown = isKnown(state, card.suit);
  state.ledger[card.suit]++;
  const becameKnown = !wasKnown && isKnown(state, card.suit);

  let dealt = 0;
  if (p.attack) {
    const absorbed = Math.min(state.warden.block, p.attack);
    state.warden.block -= absorbed;
    dealt = p.attack - absorbed;
    state.warden.hp -= dealt;
  }
  if (p.block) state.player.block += p.block;
  if (p.heal) state.player.hp = Math.min(state.player.maxHp, state.player.hp + p.heal);
  if (p.draw) draw(state, p.draw);

  const bits = [];
  if (p.attack) bits.push(`${dealt} damage${p.known ? ` (known suit: −${KNOWN_ARMOUR} armour)` : ''}`);
  if (p.block) bits.push(`+${p.block} block`);
  if (p.heal) bits.push(`healed ${p.heal}`);
  if (p.draw) bits.push(`drew ${p.draw}`);
  state.log = `${card.name}: ${bits.join(', ')}.` +
    (state.echoChain > 1 ? ` Echo ×${state.echoChain}!` : '') +
    (becameKnown ? ` The Ledger now KNOWS ${suitById(card.suit).name} — armour +${KNOWN_ARMOUR} vs it.` : '');
  state.lastEvent = { type: 'play', card, dealt, becameKnown, echo: state.echoChain };

  if (state.warden.hp <= 0) {
    state.warden.hp = 0;
    if (state.wardenIndex >= WARDENS.length - 1) {
      state.screen = 'victory';
      state.log = 'The last page burns. All three Wardens are beaten.';
    } else {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 8);
      startDuel(state, state.wardenIndex + 1);
      state.log = `Warden beaten — you mend 8 life. ${state.log}`;
      state.lastEvent = { type: 'warden-down', card, dealt };
    }
  }
  return { ok: true, card, ...p, dealt, becameKnown };
}

export const wardenIntent = (state) =>
  state.warden.intent[state.warden.intentIndex % state.warden.intent.length];

export function endTurn(state) {
  if (state.screen !== 'duel') return { ok: false };
  const raw = wardenIntent(state);
  const absorbed = Math.min(state.player.block, raw);
  state.player.block -= absorbed;
  const dealt = raw - absorbed;
  state.player.hp -= dealt;
  state.warden.intentIndex++;
  state.lastEvent = { type: 'warden-hit', dealt, absorbed };

  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.screen = 'defeat';
    state.log = 'Your name is entered in the Ledger, in red.';
    return { ok: true, dealt, absorbed, defeated: true };
  }
  // Fresh turn: hand is discarded and redrawn, energy refills, Echo chain resets.
  // The Ledger does NOT reset — that is the whole point.
  state.discard.push(...state.hand); state.hand = [];
  state.player.block = 0;
  state.player.energy = state.player.maxEnergy;
  state.echoSuit = null; state.echoChain = 0;
  state.turn++;
  draw(state, 5);
  state.log = `${state.warden.name} strikes for ${raw}${absorbed ? ` (${absorbed} blocked)` : ''} — you take ${dealt}.`;
  return { ok: true, dealt, absorbed };
}
