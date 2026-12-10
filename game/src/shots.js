// Deterministic screenshot scenes. Each one stages a real run through the
// engine's own state — same seed, same frame — so the four screenshots
// show the game itself: the climb, an ordinary encounter with its choices,
// the changed pass on the return, and the run's outcome.
import { newRun, enterRegion, log, declareIntents } from './engine.js';
import { makeFoe } from './foes.js';

// Put the player on open trail near the middle of the current region.
function placePlayer(state, fx = 0.42) {
  const reg = state.regions[state.regionIndex];
  const targetX = Math.floor(54 * fx);
  for (let dx = 0; dx < 20; dx++) {
    for (const x of [targetX + dx, targetX - dx]) {
      for (let y = 3; y < 22; y++) {
        if (reg.grid[y][x] === '.' || reg.grid[y][x] === ',') {
          state.player.x = x; state.player.y = y;
          return;
        }
      }
    }
  }
}

function clearAround(state, radius = 3) {
  const reg = state.regions[state.regionIndex];
  const p = state.player;
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const x = p.x + dx, y = p.y + dy;
    if (x > 0 && x < 53 && y > 0 && y < 24 && reg.grid[y][x] === '#') reg.grid[y][x] = '.';
  }
}

export function buildShot(kind, seed) {
  const state = newRun(seed || 'PASS-4812');
  state.phase = 'playing';
  const p = state.player;

  if (kind === 'cover') {
    // Region 6, the Icefall: cracked-ice gate ahead, pack half full.
    enterRegion(state, 5, 'west');
    placePlayer(state, 0.4); clearAround(state);
    p.pack = ['rope', 'crampons', 'lantern', 'pick'];
    p.hp = 19; p.stamina = 4; p.warmth = 72; p.rations = 2; p.stones = 4;
    state.turn = 118;
    state.foes = [makeFoe('goat', p.x + 5, p.y), makeFoe('wraith', p.x + 7, p.y - 3), makeFoe('wolf', p.x - 6, p.y + 2)];
    log(state, 'You take the ice pick. Break X cracked ice; every bump attack deals +1 damage.');
    log(state, 'Region 6 of 9 — The Icefall. Cracked ice X yields to a pick, nothing else.');
  } else if (kind === 'encounter') {
    // An ordinary fight, mid-choice: wolf lunging, goat charging.
    enterRegion(state, 2, 'west');
    placePlayer(state, 0.45); clearAround(state, 4);
    p.pack = ['rope', 'crampons'];
    p.hp = 21; p.stamina = 5; p.warmth = 88; p.stones = 3;
    state.turn = 47;
    const wolf = makeFoe('wolf', p.x + 2, p.y);
    const goat = makeFoe('goat', p.x, p.y - 4);
    state.foes = [wolf, goat];
    log(state, 'Scree clatters underfoot — nearby foes heard that.');
    log(state, 'The wolf crouches on the ice. Step off its line, dodge (Q), or shove it sliding.');
  } else if (kind === 'return') {
    // The storm return through region 3, relic in hand, pack chosen for home.
    state.objectiveDone = true;
    state.returning = true;
    enterRegion(state, 2, 'east');
    placePlayer(state, 0.55); clearAround(state);
    p.pack = ['crampons', 'cloak', 'bell', 'pick'];
    p.carryingRelic = true;
    p.hp = 14; p.stamina = 3; p.warmth = 41; p.rations = 1; p.stones = 2;
    state.turn = 263;
    state.stats = { kills: 9, dodges: 6, shoves: 3, bells: 2, gearFound: 6 };
    state.foes = [makeFoe('wraith', p.x - 5, p.y - 2), makeFoe('wolf', p.x - 3, p.y + 1), makeFoe('goat', p.x + 6, p.y)];
    log(state, 'You lift the Sun Relic. It is warm, and heavier than gold should be.');
    log(state, 'The pass has changed behind you: fresh snow, stripped brush, new hunters.');
  } else if (kind === 'end') {
    // The outcome screen over the trailhead, run report and all.
    state.objectiveDone = true;
    state.returning = true;
    enterRegion(state, 0, 'east');
    placePlayer(state, 0.3); clearAround(state);
    p.pack = ['crampons', 'cloak', 'bell'];
    p.carryingRelic = true;
    p.hp = 11; p.warmth = 58;
    state.turn = 341;
    state.stats = { kills: 13, dodges: 9, shoves: 5, bells: 4, gearFound: 6 };
    for (const reg of state.regions) reg.visited = true;
    state.foes = [];
    state.phase = 'won';
    log(state, 'You step down to the trailhead. The mountain lets you go — this time.');
  }
  declareIntents(state);
  return state;
}
