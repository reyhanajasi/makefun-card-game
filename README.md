# Ember Ledger

[![rank](https://make.fun/badge/best-card-game-20261218-0000/reyhanajasi/makefun-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/reyhanajasi/makefun-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Chain one suit to Echo louder — but the Warden writes down every suit you repeat, and armours against it.**

A complete card duel in the browser: 36 cards, 4 suits (Ember ▲, Tide ≈, Thorn ◆, Gale ✦),
3 Wardens in a row, one mechanic with two edges.

## How to play

- Open `game/index.html` in desktop Chrome (static files, no build, no network).
- You have **40 life**, **3 energy** per turn and a hand of 5 cards. Click a card, or press **1–5**.
  **Space/Enter** ends the turn, **R** restarts.
- **Echo:** playing the same suit back-to-back in a turn raises the Echo chain — each link past
  the first adds **+2** to that card's attack, block or heal.
- **The Ledger:** the Warden records every suit you play in the panel on the left. A suit recorded
  **3 times** becomes **KNOWN** — the Warden gains **+3 armour** against that suit's attacks for
  the rest of the duel. Bank a big Echo, then switch suits before it learns you.
- The Warden's next attack is shown as its intent. Beat all **3 Wardens** (28 → 38 → 48 life)
  before your life runs out; you mend 8 life between Wardens. Each Warden keeps its own page —
  the Ledger resets, your life does not.

Cards cost 1–3 energy and attack, block, draw or heal; every card face prints exactly what it
would do right now, Echo bonus and KNOWN armour included.

## Layout

- `game/` — the static game (`index.html`, `src/logic.js` pure rules, `src/main.js` table + sound,
  `src/style.css`). Zero network requests; art is CSS gradients, sound is procedural WebAudio.
- `main.ts` + `vendor/makefun-game.ts` — hands the game in: copies `game/` and `screenshots/`
  to `/output` and writes `dossier.json` (`MAKEFUN_OUTPUT_DIR=out node main.ts` locally).
- `screenshots/` — real renders of the game (cover duel, title, known-suit ledger, victory).

MIT licensed. Original game, names and art.
