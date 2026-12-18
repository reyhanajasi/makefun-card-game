// EMBER LEDGER — table rendering, input and procedural sound.
// Rules live in logic.js; this file only draws state and forwards clicks/keys.
import {
  SUITS, WARDENS, KNOWN_AT, KNOWN_ARMOUR, newGame, playCard, endTurn,
  preview, isKnown, wardenIntent, suitById, draw,
} from './logic.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');
let state = newGame(seed);
let audio = null;
let busy = false;

// ---- deterministic screenshot scenes (real state, real render, fixed seed) ----
function setHand(uids) {
  // Search deck + discard + current hand: a wanted design may already be dealt.
  const pool = [...state.deck, ...state.discard, ...state.hand];
  state.hand = uids.map((uid) => {
    const i = pool.findIndex((c) => c.uid === uid);
    return i >= 0 ? pool.splice(i, 1)[0] : null;
  }).filter(Boolean);
  state.deck = pool.slice(0, 26); // 36 cards = 5 in hand + 26 deck + 5 discard
  state.discard = pool.slice(26);
}
function shotScene(name) {
  state.screen = 'duel';
  if (name === 'cover') {
    // Mid-duel: Ember chain at Echo x3, ledger filling up, Warden hurt.
    state.warden.hp = 16; state.player.hp = 31; state.player.block = 5;
    state.player.energy = 2; state.turn = 4;
    state.ledger = { ember: 2, tide: 1, thorn: 1, gale: 0 };
    state.echoSuit = 'ember'; state.echoChain = 3; state.bestEcho = 3; state.cardsPlayed = 9;
    setHand(['ember-3', 'ember-0', 'tide-0', 'gale-6', 'thorn-4']); // Forge Blow echoes for 14
    state.log = 'Forge Blow: 12 damage. Echo ×3! One more Ember and the Ledger will know it…';
  } else if (name === 'ledger') {
    // Second Warden: two suits already KNOWN, armour active, Gale chain running.
    state.wardenIndex = 1;
    state.warden = { ...WARDENS[1], hp: 24, maxHp: WARDENS[1].hp, block: 0, intentIndex: 1 };
    state.player.hp = 23; state.player.block = 0; state.player.energy = 3; state.turn = 9;
    state.ledger = { ember: 3, tide: 3, thorn: 2, gale: 1 };
    state.echoSuit = 'gale'; state.echoChain = 2; state.bestEcho = 4; state.cardsPlayed = 21;
    setHand(['gale-3', 'ember-3', 'tide-5', 'thorn-3', 'gale-1']); // known Ember attack shows -3
    state.log = 'The Ledger KNOWS Ember and Tide — armour +3 vs both. Switch suits or bleed value.';
  } else if (name === 'victory') {
    state.screen = 'victory'; state.wardenIndex = 2; state.player.hp = 18;
    state.turn = 17; state.cardsPlayed = 41; state.bestEcho = 5;
    state.warden = { ...WARDENS[2], hp: 0, maxHp: WARDENS[2].hp, block: 0, intentIndex: 0 };
  } else if (name === 'defeat') {
    state.screen = 'defeat'; state.wardenIndex = 1; state.player.hp = 0;
    state.warden = { ...WARDENS[1], hp: 19, maxHp: WARDENS[1].hp, block: 0, intentIndex: 2 };
    state.turn = 11; state.cardsPlayed = 26; state.bestEcho = 3;
  } else if (name === 'title') {
    state.screen = 'title';
  }
}
if (shot) shotScene(shot);

// ---- procedural WebAudio (no files, no network) ----
function tone(freq, dur = 0.14, type = 'triangle', gain = 0.12, when = 0) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + when;
    const osc = audio.createOscillator(), g = audio.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audio.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch { /* sound is decoration; never break the game for it */ }
}
const SUIT_NOTE = { ember: 392, tide: 330, thorn: 294, gale: 494 };
const sfx = {
  play: (card, echo) => { tone(SUIT_NOTE[card.suit] * (1 + (echo - 1) * 0.12), 0.16); tone(SUIT_NOTE[card.suit] * 2, 0.1, 'sine', 0.05); },
  known: () => { tone(185, 0.3, 'sawtooth', 0.07); tone(174, 0.36, 'sawtooth', 0.07, 0.12); },
  hit: () => tone(120, 0.22, 'square', 0.09),
  end: () => tone(262, 0.12, 'sine', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, i * 0.16)),
};

// ---- rendering ----
const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function effectHtml(card) {
  const p = preview(state, card);
  const plus = p.bonus ? ` <span class="echo-plus">+${p.bonus} ECHO</span>` : '';
  const minus = p.known && p.attack ? ` <span class="known-minus">KNOWN −${KNOWN_ARMOUR}</span>` : '';
  if (card.kind === 'attack') return `⚔ ${p.attack} DAMAGE${plus}${minus}${p.draw ? `<br>✚ DRAW ${p.draw}` : ''}`;
  if (card.kind === 'block') return `⛨ ${p.block} BLOCK${plus}`;
  if (card.kind === 'heal') return `♥ HEAL ${p.heal}${plus}`;
  return `⚔ ${p.attack} DAMAGE${minus}<br>⛨ ${p.block} BLOCK${plus}`; // ward
}
const FLAVOUR = {
  attack: 'Strike the page-keeper.', block: 'Hide behind the margin.',
  heal: 'Mend what was written.', ward: 'Hit, and hold the line.',
};

function cardHtml(card, i) {
  const suit = suitById(card.suit);
  const affordable = card.cost <= state.player.energy;
  const known = isKnown(state, card.suit) && (card.kind === 'attack' || card.kind === 'ward');
  return `<button class="card dealt ${affordable ? 'playable' : 'unaffordable'}" data-play="${i}"
      style="--suit:${suit.color};--deep:${suit.deep};animation-delay:${i * 55}ms"
      aria-label="Play ${esc(card.name)}, ${suit.name}, cost ${card.cost}">
    <span class="cost">${card.cost}</span>
    <span class="suit-tag">${suit.glyph} ${suit.name.toUpperCase()}</span>
    ${known ? `<span class="known-ribbon">KNOWN −${KNOWN_ARMOUR}</span>` : ''}
    <div class="cname">${esc(card.name)}</div>
    <div class="art">${suit.glyph}</div>
    <div class="effect">${effectHtml(card)}</div>
    <div class="flavour">${FLAVOUR[card.kind]}</div>
    <span class="hotkey">${i + 1}</span>
  </button>`;
}

function ledgerHtml() {
  const rows = SUITS.map((suit) => {
    const n = state.ledger[suit.id], known = n >= KNOWN_AT;
    const tally = [0, 1, 2].map((i) => `<i class="${n > i ? 'on' : ''}"></i>`).join('');
    return `<div class="ledger-row ${known ? 'known' : ''}">
      <div class="lr-head"><span class="lr-glyph" style="background:linear-gradient(160deg,${suit.color},${suit.deep})">${suit.glyph}</span>
      ${suit.name}<span class="lr-count">${n}</span></div>
      <div class="tally">${tally}${known ? `<span class="known-tag">KNOWN · ARMOUR +${KNOWN_ARMOUR}</span>` : ''}</div>
    </div>`;
  }).join('');
  return `<aside id="ledger"><h2>THE LEDGER</h2>
    <div class="sub">every suit you play, written down</div>${rows}
    <p class="rule">A suit recorded <b>${KNOWN_AT}×</b> becomes <b>KNOWN</b>: the Warden armours
    <b>+${KNOWN_ARMOUR}</b> against it. Chain for Echo — then switch before it learns you.</p>
    <div class="ledger-foot">
      <div><div class="n">×${Math.max(1, state.echoChain)}</div><div class="l">ECHO NOW</div></div>
      <div><div class="n">×${Math.max(1, state.bestEcho)}</div><div class="l">BEST ECHO</div></div>
      <div><div class="n">${state.cardsPlayed}</div><div class="l">CARDS PLAYED</div></div>
    </div></aside>`;
}

function duelHtml() {
  const w = state.warden, pl = state.player;
  const echoSuit = state.echoSuit ? suitById(state.echoSuit) : null;
  const echoHtml = state.echoChain > 1
    ? `<div class="echo-big" style="color:${echoSuit.color}">ECHO ×${state.echoChain} ${echoSuit.glyph}</div>
       <div class="echo-sub">${echoSuit.name.toUpperCase()} CHAIN — NEXT ${echoSuit.name.toUpperCase()} CARD +${Math.min(state.echoChain, 3) * 2}</div>`
    : state.echoChain === 1
      ? `<div class="echo-big" style="color:${echoSuit.color};font-size:34px">ECHO ×1 ${echoSuit.glyph}</div>
         <div class="echo-sub">PLAY ANOTHER ${echoSuit.name.toUpperCase()} CARD TO ECHO LOUDER</div>`
      : `<div class="echo-sub" style="font-size:17px">CHAIN ONE SUIT TO ECHO LOUDER</div>`;
  const backs = Array.from({ length: 5 }, (_, i) =>
    `<div class="card-back" style="transform:rotate(${(i - 2) * 6}deg) translateY(${Math.abs(i - 2) * 5}px)">✦</div>`).join('');
  const orbs = Array.from({ length: pl.maxEnergy }, (_, i) =>
    `<span class="orb ${i < pl.energy ? '' : 'spent'}">${i < pl.energy ? '◆' : '·'}</span>`).join('');
  return `
  <div id="topbar">
    <div class="brand">EMBER LEDGER<small>CHAIN ONE SUIT · THE WARDEN WRITES IT DOWN</small></div>
    <div class="pips">WARDENS ${WARDENS.map((wd, i) =>
      `<span class="pip ${i < state.wardenIndex || state.screen === 'victory' ? 'done' : i === state.wardenIndex ? 'now' : ''}">${i < state.wardenIndex ? '✓' : wd.glyph}</span>`).join('')}
      <span>${state.wardenIndex + 1} / 3</span></div>
    <div class="spacer"></div>
    <span class="chip">TURN <b>${state.turn}</b></span>
    <button class="ghost-btn" data-action="restart">↻ RESTART (R)</button>
  </div>
  ${ledgerHtml()}
  <main id="field">
    <div id="table-felt"></div>
    <div id="warden-zone">
      <div id="opp-hand" aria-label="Opponent hand, face down">${backs}</div>
      <div id="warden-card">
        <div id="warden-face" style="background:radial-gradient(circle at 38% 30%, ${w.hue}, #241022 78%)">${w.glyph}</div>
        <div id="warden-meta">
          <h1>${esc(w.name)}</h1><div class="wtitle">${esc(w.title)}</div>
          <div class="hpbar"><div class="fill" style="width:${Math.max(0, w.hp / w.maxHp * 100)}%"></div>
            <div class="hptext">♥ ${w.hp} / ${w.maxHp}${w.block ? ` &nbsp;⛨ ${w.block}` : ''}</div></div>
        </div>
        <div id="intent"><div class="i-label">NEXT ATTACK</div>
          <div class="i-value">⚔ ${wardenIntent(state)}</div><div class="i-sub">when you end turn</div></div>
      </div>
    </div>
    <div id="echo-banner">${echoHtml}</div>
    <p id="logline">${esc(state.log)}</p>
    <div id="player-strip">
      <div id="player-hp"><span class="heart">♥</span><span class="php">${pl.hp}<small> / ${pl.maxHp} LIFE</small></span>
        ${pl.block ? `<span class="pblock">⛨ ${pl.block} BLOCK</span>` : ''}</div>
      <div id="energy">ENERGY ${orbs}</div>
      <div id="deck-info"><span class="chip">DECK <b>${state.deck.length}</b></span>
        <span class="chip">DISCARD <b>${state.discard.length}</b></span></div>
      <button id="end-turn" data-action="end">END TURN<small>SPACE / ENTER</small></button>
    </div>
    <div id="hand">${state.hand.map(cardHtml).join('')}</div>
  </main>`;
}

function overlayHtml() {
  const fan = SUITS.map((s, i) =>
    `<div class="mini" style="background:linear-gradient(165deg,${s.color},${s.deep});transform:rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 9}px)">${s.glyph}</div>`).join('');
  if (state.screen === 'title') return `<div class="overlay">
    <div class="fan">${fan}</div>
    <h1>EMBER <span class="thin">LEDGER</span></h1>
    <p class="pitch">Chain one suit to <b>Echo</b> louder — but the Warden <b>writes down</b> every suit you repeat, and armours against it.</p>
    <div class="stats-row">
      <div class="stat"><div class="n">36</div><div class="l">CARDS · 4 SUITS</div></div>
      <div class="stat"><div class="n">3</div><div class="l">WARDENS</div></div>
      <div class="stat"><div class="n">×5</div><div class="l">ECHO CHAINS</div></div>
      <div class="stat"><div class="n">3×</div><div class="l">RECORDED = KNOWN</div></div>
    </div>
    <p class="how">Play cards with <b>mouse</b> or keys <b>1–5</b>. Same suit back-to-back raises <b>Echo</b> (+2 per link).
    But a suit played <span class="red">3 times</span> becomes <span class="red">KNOWN</span> — the Warden gains +${KNOWN_ARMOUR} armour against it.
    Beat all <b>3 Wardens</b> before your 40 life runs out.</p>
    <button class="big-btn" data-action="start">OPEN THE LEDGER<small>CLICK OR PRESS ENTER</small></button>
  </div>`;
  if (state.screen === 'victory') return `<div class="overlay victory">
    <div class="fan">${fan}</div>
    <h1>LEDGER BURNED</h1>
    <p class="pitch">All <b>3 Wardens</b> beaten. The last page curls, blackens, and lets you go.</p>
    <div class="stats-row">
      <div class="stat"><div class="n">${state.player.hp}</div><div class="l">LIFE LEFT</div></div>
      <div class="stat"><div class="n">${state.turn}</div><div class="l">TURNS</div></div>
      <div class="stat"><div class="n">${state.cardsPlayed}</div><div class="l">CARDS PLAYED</div></div>
      <div class="stat"><div class="n">×${state.bestEcho}</div><div class="l">BEST ECHO</div></div>
    </div>
    <button class="big-btn" data-action="restart">PLAY AGAIN<small>PRESS R</small></button>
  </div>`;
  return `<div class="overlay defeat">
    <div class="fan">${fan}</div>
    <h1>ENTERED IN RED</h1>
    <p class="pitch">${esc(state.warden.name)} closes the book on you. Your suits were <b>too easy to read</b>.</p>
    <div class="stats-row">
      <div class="stat"><div class="n">${state.wardenIndex + 1} / 3</div><div class="l">WARDEN REACHED</div></div>
      <div class="stat"><div class="n">${state.turn}</div><div class="l">TURNS</div></div>
      <div class="stat"><div class="n">${state.cardsPlayed}</div><div class="l">CARDS PLAYED</div></div>
      <div class="stat"><div class="n">×${state.bestEcho}</div><div class="l">BEST ECHO</div></div>
    </div>
    <p class="how">Tip: bank a big Echo, then <b>switch suits</b> before the third recording makes it KNOWN.</p>
    <button class="big-btn" data-action="restart">TRY AGAIN<small>PRESS R</small></button>
  </div>`;
}

function render() {
  app.innerHTML = state.screen === 'duel' ? duelHtml() : duelHtml() + overlayHtml();
  document.getElementById('status').textContent = state.log;
  fit();
}
function fit() {
  const s = Math.min(innerWidth / 1280, innerHeight / 720);
  app.style.transform = `scale(${s})`;
}
addEventListener('resize', fit);

function floater(text, color, x, y, size = 34) {
  const el = document.createElement('div');
  el.className = 'floater'; el.textContent = text;
  el.style.cssText = `left:${x}px;top:${y}px;color:${color};font-size:${size}px`;
  app.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

// ---- actions ----
function doPlay(i) {
  if (busy || state.screen !== 'duel') return;
  const el = app.querySelector(`[data-play="${i}"]`);
  const res = playCard(state, i);
  if (!res.ok) { if (res.why === 'energy') { state.log = 'Not enough energy for that card — end the turn or pick a cheaper one.'; render(); } return; }
  sfx.play(res.card, state.echoChain);
  if (res.becameKnown) setTimeout(sfx.known, 160);
  render();
  const banner = document.getElementById('echo-banner');
  if (banner && state.echoChain > 1) banner.classList.add('pop');
  if (res.dealt) {
    document.getElementById('warden-card')?.classList.add('shake');
    floater(`−${res.dealt}`, '#ffb45e', 800, 150, 42);
  }
  if (res.becameKnown) floater(`${suitById(res.card.suit).name.toUpperCase()} KNOWN!`, '#ff6a5c', 120, 210, 30);
  if (state.screen === 'victory') sfx.win();
}
function doEnd() {
  if (busy || state.screen !== 'duel') return;
  busy = true; sfx.end();
  const res = endTurn(state);
  render();
  if (res.dealt) { sfx.hit(); floater(`−${res.dealt} LIFE`, '#ff6a5c', 430, 400, 38); }
  else if (res.absorbed) floater('BLOCKED', '#9fd8ff', 430, 400, 32);
  if (state.screen === 'defeat') sfx.lose();
  setTimeout(() => { busy = false; }, 260);
}
function restart() {
  state = newGame((Math.random() * 1e9) | 0);
  state.screen = 'duel';
  render();
}

app.addEventListener('click', (e) => {
  const play = e.target.closest('[data-play]');
  if (play) return doPlay(Number(play.dataset.play));
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'start') { state.screen = 'duel'; tone(523, 0.18); render(); }
  else if (action === 'end') doEnd();
  else if (action === 'restart') restart();
});
addEventListener('keydown', (e) => {
  if (e.key >= '1' && e.key <= '7') doPlay(Number(e.key) - 1);
  else if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (state.screen === 'title') { state.screen = 'duel'; render(); }
    else if (state.screen === 'duel') doEnd();
    else restart();
  } else if (e.key === 'r' || e.key === 'R') restart();
});

render();
// Test/debug handle (also lets a headless playtest drive real clicks and read state).
window.__ember = { get state() { return state; }, play: doPlay, end: doEnd, restart };
