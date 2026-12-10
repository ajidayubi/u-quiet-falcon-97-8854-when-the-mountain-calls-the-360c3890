// The turn engine: one keyboard turn at a time. The player acts, then
// every foe carries out the intent it telegraphed last turn and declares
// the next one. That order — see the blow coming, choose the answer — is
// the whole game.
import { makeRng } from './rng.js';
import { W, H, QUESTS, genPass, tileAt, isBlocking } from './world.js';
import { GEAR, PACK_LIMIT, gearName, hasGear } from './gear.js';
import { FOE_TYPES, REGION_FOES, RETURN_FOES, makeFoe, foeTell } from './foes.js';

export const DIRS = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
  upLeft: { x: -1, y: -1 }, upRight: { x: 1, y: -1 },
  downLeft: { x: -1, y: 1 }, downRight: { x: 1, y: 1 },
};

export function newRun(seedText) {
  const rng = makeRng(seedText);
  const pass = genPass(rng);
  const state = {
    seed: seedText, rng, quest: pass.quest, regions: pass.regions,
    regionIndex: 0, turn: 0, phase: 'title', // title | playing | dead | won
    returning: false, objectiveDone: false,
    player: {
      x: 3, y: pass.regions[0].west.y, hp: 24, maxHp: 24,
      stamina: 5, maxStamina: 5, warmth: 100,
      pack: [], rations: 2, stones: 3, facing: 'right',
      braced: false, dodging: false, carryingRelic: false,
    },
    foes: [], log: [], stats: { kills: 0, dodges: 0, shoves: 0, bells: 0, gearFound: 0 },
    deathCause: '', seen: new Set(),
  };
  enterRegion(state, 0, 'west', true);
  log(state, 'The mountain calls. ' + QUESTS[state.quest].goal);
  log(state, 'Clue: ' + QUESTS[state.quest].clue);
  return state;
}

export function region(state) { return state.regions[state.regionIndex]; }
export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

function foeAt(state, x, y) { return state.foes.find(f => f.x === x && f.y === y && f.hp > 0); }
export function livingFoes(state) { return state.foes.filter(f => f.hp > 0); }

function spawnFoes(state, reg) {
  const rng = state.rng.fork('foes-' + (reg.index + 1) + (state.returning ? '-return' : ''));
  const types = REGION_FOES[reg.index + 1].slice();
  if (state.returning) types.push(RETURN_FOES[reg.index % RETURN_FOES.length]);
  if (reg.index === 8 && state.quest === 'beast' && !state.objectiveDone) types.push('beast');
  state.foes = [];
  for (const type of types) {
    for (let tries = 0; tries < 80; tries++) {
      const x = rng.int(8, W - 4), y = rng.int(2, H - 3);
      const t = tileAt(reg, x, y);
      if (isBlocking(t) || t === '<' || t === '>' || foeAt(state, x, y)) continue;
      if (type === 'beast' && reg.objective) {
        state.foes.push(makeFoe('beast', reg.objective.x - 3, reg.objective.y));
      } else {
        state.foes.push(makeFoe(type, x, y));
      }
      break;
    }
  }
}

// The pass changed: storm dressing on regions revisited on the way back.
function changeRegion(state, reg) {
  if (reg.changed) return;
  reg.changed = true;
  const rng = state.rng.fork('storm-' + (reg.index + 1));
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const t = reg.grid[y][x];
    if (t === '.' && rng.chance(0.16)) reg.grid[y][x] = ':';
    else if (t === ',' && rng.chance(0.3)) reg.grid[y][x] = '~';
    else if (t === '"' && rng.chance(0.4)) reg.grid[y][x] = ','; // brush stripped
  }
  log(state, 'The pass has changed behind you: fresh snow, stripped brush, new hunters.');
}

export function enterRegion(state, index, fromSide, first = false) {
  state.regionIndex = index;
  const reg = region(state);
  reg.visited = true;
  if (state.returning) changeRegion(state, reg);
  const mouth = fromSide === 'west' ? reg.west : reg.east;
  state.player.x = mouth.x + (fromSide === 'west' ? 2 : -2);
  state.player.y = mouth.y;
  spawnFoes(state, reg);
  if (!first) log(state, 'Region ' + (index + 1) + ' of 9 — ' + reg.name + '. ' + reg.hint);
  updateSeen(state);
  declareIntents(state);
}

// Sight: the cave is dark without the lantern; elsewhere the whole region
// is legible at a glance, with explored tiles remembered dimly.
export function sightRadius(state) {
  if (region(state).biome === 'cave' && !hasGear(state.player, 'lantern')) return 4;
  return 99;
}
function updateSeen(state) {
  const r = sightRadius(state), p = state.player;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= r) {
      state.seen.add(state.regionIndex + ':' + x + ',' + y);
    }
  }
}
export function isSeen(state, x, y) {
  const r = sightRadius(state), p = state.player;
  return Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= r;
}
export function isRemembered(state, x, y) {
  return state.seen.has(state.regionIndex + ':' + x + ',' + y);
}

// --- Player actions -------------------------------------------------------

function bumpDamage(state) {
  let dmg = 2;
  if (hasGear(state.player, 'pick')) dmg += 1;
  const t = tileAt(region(state), state.player.x, state.player.y);
  if (t === '^') dmg += 1; // high ground
  if ((t === '~' || t === ':') && hasGear(state.player, 'crampons')) dmg += 1;
  return dmg;
}

function hurtFoe(state, foe, dmg, how) {
  foe.hp -= dmg;
  foe.wounded = true;
  foe.state = 'hunting';
  if (foe.hp <= 0) {
    state.stats.kills++;
    log(state, 'The ' + foe.name + ' is down (' + how + ').');
    if (foe.type === 'beast') log(state, 'The Beast falls — but the quest asked to drive it out. Ring the bell (B) over it, or walk out; the pass counts it settled either way.');
    if (state.rng.chance(0.35)) {
      region(state).items.push({ kind: 'ration', x: foe.x, y: foe.y, glyph: '%' });
    }
  } else {
    log(state, how + ' hits the ' + foe.name + ' for ' + dmg + ' (hp ' + foe.hp + '/' + foe.maxHp + ').');
  }
}

function hurtPlayer(state, dmg, source) {
  const p = state.player;
  if (p.dodging) {
    log(state, 'You dodge the ' + source + ' entirely.');
    state.stats.dodges++;
    return;
  }
  if (p.braced) dmg = Math.max(1, Math.ceil(dmg / 2));
  p.hp -= dmg;
  log(state, 'The ' + source + ' hits you for ' + dmg + (p.braced ? ' (braced)' : '') + '. HP ' + Math.max(0, p.hp) + '/' + p.maxHp + '.');
  if (p.hp <= 0) {
    state.phase = 'dead';
    state.deathCause = 'Killed by the ' + source + ' in ' + region(state).name +
      ' (region ' + (state.regionIndex + 1) + ' of 9), turn ' + state.turn + '.';
  }
}

function pickup(state) {
  const reg = region(state), p = state.player;
  const i = reg.items.findIndex(it => it.x === p.x && it.y === p.y);
  if (i < 0) return;
  const item = reg.items[i];
  if (item.kind === 'gear') {
    if (p.pack.length >= PACK_LIMIT) {
      log(state, 'Your pack is full (' + PACK_LIMIT + ' pieces). Press X to drop the last piece, then take the ' + gearName(item.id) + '.');
      return;
    }
    p.pack.push(item.id);
    state.stats.gearFound++;
    log(state, 'You take the ' + gearName(item.id) + '. ' + GEAR[item.id].blurb);
    reg.items.splice(i, 1);
  } else if (item.kind === 'ration') {
    p.rations++; log(state, 'Ration taken (' + p.rations + ' carried). Press 1 to eat.');
    reg.items.splice(i, 1);
  } else if (item.kind === 'stone') {
    p.stones++; log(state, 'Throwing stone taken (' + p.stones + '). Press F to throw.');
    reg.items.splice(i, 1);
  }
}

// One player action = one turn. Returns true if the turn was spent.
export function playerAct(state, action) {
  if (state.phase !== 'playing') return false;
  const p = state.player, reg = region(state);
  p.braced = false; p.dodging = false;
  let spent = false;

  if (DIRS[action]) {
    const d = DIRS[action];
    p.facing = action;
    const nx = p.x + d.x, ny = p.y + d.y;
    const foe = foeAt(state, nx, ny);
    const tile = tileAt(reg, nx, ny);
    if (foe) {
      hurtFoe(state, foe, bumpDamage(state), 'Your strike');
      spent = true;
    } else if (tile === 'X') {
      if (hasGear(p, 'pick')) {
        reg.grid[ny][nx] = '~';
        log(state, 'Your pick splits the cracked ice. The way east is open.');
        spent = true;
      } else {
        log(state, 'Cracked ice X bars the way. Only an ice pick breaks it — one lies in the Echo Cave (region 5).');
      }
    } else if (tile === '^' && !hasGear(p, 'rope')) {
      log(state, 'A cliff ledge ^. With the climbing rope (region 1) you could take the high ground.');
    } else if (isBlocking(tile)) {
      log(state, tile === 'T' ? 'Pines block the way; brush " hides you, trees do not.' : 'Rock. The trail goes around.');
    } else if (tile === '+') {
      spent = altarAct(state);
    } else if (tile === 'Y') {
      p.x = nx; p.y = ny; reg.grid[ny][nx] = '.';
      p.carryingRelic = true;
      completeObjective(state, 'You lift the Sun Relic. It is warm, and heavier than gold should be.');
      spent = true;
    } else {
      p.x = nx; p.y = ny;
      spent = true;
      if (tile === '~' && !hasGear(p, 'crampons')) {
        // Ice without crampons: you slide one extra tile and may fall.
        const sx = p.x + d.x, sy = p.y + d.y;
        if (!isBlocking(tileAt(reg, sx, sy)) && !foeAt(state, sx, sy)) {
          p.x = sx; p.y = sy;
          log(state, 'No crampons: you slide across the ice, out of control.');
        }
        if (state.rng.chance(0.4)) hurtPlayer(state, 1, 'fall on the ice');
      }
      if (tile === ',' ) wakeNearby(state, 'Scree clatters underfoot — nearby foes heard that.');
      if (tile === '*') { p.warmth = 100; log(state, 'The campfire restores your warmth.'); }
      pickup(state);
      // Exits
      const here = tileAt(reg, p.x, p.y);
      if (here === '>' && state.regionIndex < 8) {
        enterRegion(state, state.regionIndex + 1, 'west');
        return finishTurn(state);
      }
      if (here === '<') {
        if (state.regionIndex === 0) {
          if (state.objectiveDone) { winRun(state); return true; }
          log(state, 'The trailhead. Leaving now ends the run with the quest undone — the mountain is still calling.');
        } else {
          enterRegion(state, state.regionIndex - 1, 'east');
          return finishTurn(state);
        }
      }
    }
  } else if (action === 'dodge') {
    if (p.stamina < 2) { log(state, 'Too winded to dodge (needs 2 stamina). Brace (E) or wait (.) to recover.'); return false; }
    p.stamina -= 2; p.dodging = true; spent = true;
    log(state, 'You set your feet to dodge the telegraphed blow.');
  } else if (action === 'brace') {
    p.braced = true; p.stamina = Math.min(p.maxStamina, p.stamina + 2); spent = true;
    log(state, 'You brace: incoming damage halved, stamina recovering.');
  } else if (action === 'wait') {
    p.stamina = Math.min(p.maxStamina, p.stamina + 2); spent = true;
    log(state, 'You wait, watching the intents above each foe.');
  } else if (action === 'shove') {
    const d = DIRS[p.facing] || DIRS.right;
    const foe = foeAt(state, p.x + d.x, p.y + d.y);
    if (!foe) { log(state, 'Nothing to shove in the direction you face. Move toward a foe first.'); return false; }
    if (p.stamina < 1) { log(state, 'Too winded to shove.'); return false; }
    p.stamina -= 1; spent = true; state.stats.shoves++;
    const tx = foe.x + d.x, ty = foe.y + d.y;
    const tt = tileAt(reg, tx, ty);
    if (tt === '^' || tt === '~' || tt === '#') {
      foe.stun = 2;
      hurtFoe(state, foe, 3, 'Your shove sends it crashing');
      log(state, 'Shoved onto bad ground: the ' + foe.name + ' is stunned for 2 turns.');
    } else if (!isBlocking(tt) && !foeAt(state, tx, ty)) {
      foe.x = tx; foe.y = ty; foe.stun = 1;
      log(state, 'You shove the ' + foe.name + ' back a tile and off balance (stunned 1 turn).');
    } else {
      foe.stun = 1;
      log(state, 'You shove the ' + foe.name + ' into the rock; it staggers (stunned 1 turn).');
    }
  } else if (action === 'throw') {
    if (p.stones <= 0) { log(state, 'No stones left. They lie scattered on the trail (o).'); return false; }
    const target = nearestFoe(state, 5);
    if (!target) { log(state, 'No foe within throwing range (5 tiles).'); return false; }
    p.stones--; spent = true;
    if (target.hp > 2 && state.rng.chance(0.6)) {
      target.state = 'distracted'; target.intent = null;
      log(state, 'Your stone clatters past the ' + target.name + '; it turns to look. One free turn.');
    } else {
      hurtFoe(state, target, 1, 'Your thrown stone');
    }
  } else if (action === 'bell') {
    if (!hasGear(p, 'bell')) { log(state, 'You carry no bell. The shrine bell hangs on the Bell Terrace (region 8).'); return false; }
    spent = true; state.stats.bells++;
    let stunned = 0;
    for (const foe of livingFoes(state)) {
      if (dist(p, foe) <= 6) { foe.stun = Math.max(foe.stun, 2); stunned++; }
    }
    log(state, 'The shrine bell rings across ' + reg.name + ': ' + stunned + ' foe(s) stunned.');
    const beast = livingFoes(state).find(f => f.type === 'beast');
    if (state.quest === 'beast' && beast && beast.wounded) {
      beast.hp = 0;
      completeObjective(state, 'Wounded and bell-shy, the Beast breaks and flees over the ridge. The pass is yours.');
    } else if (state.quest === 'beast' && beast) {
      log(state, 'The Beast flinches but holds its ground: wound it first, then ring.');
    }
  } else if (action === 'eat') {
    if (p.rations <= 0) { log(state, 'No rations left.'); return false; }
    p.rations--; spent = true;
    p.hp = Math.min(p.maxHp, p.hp + 7);
    p.warmth = Math.min(100, p.warmth + 25);
    log(state, 'You eat a ration: +7 HP, warmth restored. (' + p.rations + ' left)');
  } else if (action === 'drop') {
    if (!p.pack.length) { log(state, 'Your pack is empty.'); return false; }
    const id = p.pack.pop();
    reg.items.push({ kind: 'gear', id, x: p.x, y: p.y, glyph: GEAR[id].glyph });
    log(state, 'You leave the ' + gearName(id) + ' here. The pack holds ' + PACK_LIMIT + '; choose what the return needs.');
    spent = true;
  }
  if (!spent) return false;
  return finishTurn(state);
}

function altarAct(state) {
  const p = state.player;
  if (state.regionIndex === 8 && state.quest === 'curse' && !state.objectiveDone) {
    if (!hasGear(p, 'bell')) {
      log(state, 'The high altar. The curse knots around it; only the shrine bell (region 8) rung here breaks it.');
      return false;
    }
    completeObjective(state, 'You ring the shrine bell at the high altar. The curse comes apart like ice in spring.');
    return true;
  }
  p.warmth = Math.min(100, p.warmth + 30);
  log(state, 'A wayside shrine. You rest a moment; warmth returns. Clue: ' + QUESTS[state.quest].clue);
  return true;
}

function completeObjective(state, text) {
  state.objectiveDone = true;
  state.returning = true;
  log(state, text);
  log(state, 'Now the return: walk west through all nine regions to the trailhead. The pass will not be as you left it.');
}

function winRun(state) {
  state.phase = 'won';
  log(state, 'You step down to the trailhead. The mountain lets you go — this time.');
}

function wakeNearby(state, text) {
  let woke = false;
  for (const foe of livingFoes(state)) {
    if (dist(state.player, foe) <= 7 && foe.state === 'idle') { foe.state = 'hunting'; woke = true; }
  }
  if (woke) log(state, text);
}

export function dist(a, b) { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); }
export function nearestFoe(state, range) {
  let best = null, bestD = range + 1;
  for (const foe of livingFoes(state)) {
    const d = dist(state.player, foe);
    if (d < bestD) { bestD = d; best = foe; }
  }
  return best;
}

// --- Foe turns ------------------------------------------------------------

export function declareIntents(state) {
  const p = state.player;
  for (const foe of livingFoes(state)) {
    if (foe.stun > 0 || foe.state === 'distracted') { foe.intent = null; continue; }
    const d = dist(p, foe);
    const hidden = tileAt(region(state), p.x, p.y) === '"' && d > 2;
    if (d > foe.sight || hidden) { foe.intent = null; if (foe.state === 'hunting' && hidden) foe.state = 'idle'; continue; }
    foe.state = 'hunting';
    const kind = FOE_TYPES[foe.type].intent;
    foe.intent = kind;
    foe.intentDir = {
      x: Math.sign(p.x - foe.x), y: Math.sign(p.y - foe.y),
    };
  }
}

// The tiles a telegraphed intent threatens, for the map overlay.
export function threatenedTiles(state, foe) {
  if (!foe.intent || foe.stun > 0) return [];
  const d = foe.intentDir || { x: 0, y: 0 };
  const tiles = [];
  if (foe.intent === 'lunge' || foe.intent === 'charge' || foe.intent === 'maul') {
    const len = foe.intent === 'charge' ? 4 : 2;
    for (let i = 1; i <= len; i++) tiles.push({ x: foe.x + d.x * i, y: foe.y + d.y * i });
  } else if (foe.intent === 'slam') {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx || dy) tiles.push({ x: foe.x + dx, y: foe.y + dy });
    }
  } else if (foe.intent === 'blink') {
    tiles.push({ x: state.player.x, y: state.player.y });
  } else if (foe.intent === 'dart') {
    tiles.push({ x: foe.x + d.x, y: foe.y + d.y });
  }
  return tiles;
}

function stepToward(state, foe) {
  const p = state.player, reg = region(state);
  const options = Object.values(DIRS)
    .map(d => ({ x: foe.x + d.x, y: foe.y + d.y }))
    .filter(t => !isBlocking(tileAt(reg, t.x, t.y)) && tileAt(reg, t.x, t.y) !== '^'
      && !(t.x === p.x && t.y === p.y) && !foeAt(state, t.x, t.y))
    .sort((a, b) => dist(a, p) - dist(b, p));
  if (options.length && dist(options[0], p) < dist(foe, p)) {
    foe.x = options[0].x; foe.y = options[0].y;
  }
}

function foeAct(state, foe) {
  const p = state.player, reg = region(state);
  if (foe.hp <= 0 || state.phase !== 'playing') return;
  if (foe.stun > 0) { foe.stun--; return; }
  if (foe.state === 'distracted') { foe.state = 'hunting'; return; }
  if (!foe.intent) return;
  const d = foe.intentDir || { x: 0, y: 0 };
  const adjacent = dist(p, foe) <= 1;

  if (foe.intent === 'lunge' || foe.intent === 'maul') {
    const reach = threatenedTiles(state, foe);
    const hit = reach.some(t => t.x === p.x && t.y === p.y);
    // The foe commits to the line it telegraphed, hit or miss.
    const lx = foe.x + d.x * (hit ? 1 : 2), ly = foe.y + d.y * (hit ? 1 : 2);
    if (!isBlocking(tileAt(reg, lx, ly)) && !(lx === p.x && ly === p.y) && !foeAt(state, lx, ly)) {
      foe.x = lx; foe.y = ly;
    }
    if (hit) hurtPlayer(state, foe.dmg, foe.name + "'s lunge");
    else if (adjacent) hurtPlayer(state, Math.max(1, foe.dmg - 1), foe.name);
  } else if (foe.intent === 'charge') {
    const reach = threatenedTiles(state, foe);
    const hit = reach.some(t => t.x === p.x && t.y === p.y);
    let steps = hit ? Math.max(0, dist(foe, p) - 1) : 3;
    while (steps-- > 0) {
      const nx = foe.x + d.x, ny = foe.y + d.y;
      if (isBlocking(tileAt(reg, nx, ny)) || (nx === p.x && ny === p.y) || foeAt(state, nx, ny)) break;
      foe.x = nx; foe.y = ny;
    }
    if (hit) hurtPlayer(state, foe.dmg, foe.name + "'s charge");
  } else if (foe.intent === 'blink') {
    if (hasGear(p, 'lantern')) {
      log(state, 'The wraith cannot blink into your lantern light; it drifts closer instead.');
      stepToward(state, foe);
    } else {
      const behind = { x: p.x - (DIRS[p.facing]?.x || 1), y: p.y - (DIRS[p.facing]?.y || 0) };
      if (!isBlocking(tileAt(reg, behind.x, behind.y)) && !foeAt(state, behind.x, behind.y)) {
        foe.x = behind.x; foe.y = behind.y;
      }
      hurtPlayer(state, foe.dmg, "wraith's blink-strike");
    }
  } else if (foe.intent === 'slam') {
    if (adjacent) hurtPlayer(state, foe.dmg, "troll's slam");
    else stepToward(state, foe);
  } else if (foe.intent === 'dart') {
    if (adjacent) {
      hurtPlayer(state, foe.dmg, foe.name);
      if (p.rations > 0 && state.rng.chance(0.3)) {
        p.rations--;
        log(state, 'The bat snatches a ration and is gone into the dark!');
        foe.hp = 0;
      }
    } else {
      stepToward(state, foe);
      stepToward(state, foe);
    }
  }
}

function finishTurn(state) {
  state.turn++;
  const p = state.player, reg = region(state);
  // Warmth: the high regions and the storm return bite; cloak and fire answer.
  // A slow clock, not a second health bar: roughly a point every few turns,
  // faster above the icefall and faster still in the storm.
  const period = state.returning ? 2 : (state.regionIndex >= 5 ? 3 : 5);
  let drain = state.turn % period === 0 ? 1 : 0;
  if (hasGear(p, 'cloak') && state.turn % 2 === 0) drain = 0;
  if (tileAt(reg, p.x, p.y) === '*') drain = 0;
  p.warmth -= drain;
  if (p.warmth <= 0) {
    p.warmth = 0;
    hurtPlayer(state, 1, 'mountain cold');
    if (state.phase === 'playing') log(state, 'You are freezing. Eat (1), find a campfire *, or keep moving down.');
  }
  // Wind ridge gusts (and the storm anywhere high): telegraphed by the log.
  if ((reg.biome === 'wind' || (state.returning && state.regionIndex >= 6)) && state.turn % 4 === 0) {
    if (hasGear(p, 'cloak')) {
      log(state, 'A gust breaks over your wind cloak and cannot move you.');
    } else {
      const gx = p.x, gy = p.y + 1;
      if (!isBlocking(tileAt(reg, gx, gy)) && !foeAt(state, gx, gy)) {
        p.y = gy;
        log(state, 'A gust shoves you one tile south! A wind cloak (region 6) would hold you.');
      }
    }
  }
  for (const foe of livingFoes(state)) foeAct(state, foe);
  if (state.phase === 'playing' && p.stamina < p.maxStamina && !p.dodging) {
    // Slow recovery keeps dodge/shove a choice, not a habit.
    if (state.turn % 2 === 0) p.stamina++;
  }
  updateSeen(state);
  declareIntents(state);
  return true;
}

// The encounter panel: what is about to happen, and the answers on offer.
// This is the tactical heart, written out where the player (and a
// screenshot) can read it.
export function encounterLines(state) {
  const p = state.player;
  const near = livingFoes(state)
    .filter(f => dist(p, f) <= 6)
    .sort((a, b) => dist(p, a) - dist(p, b))
    .slice(0, 3);
  if (!near.length) return ['No foe in reach. The pass is quiet — for now.'];
  const lines = near.map(foe =>
    foe.glyph + ' ' + foe.name + ' (hp ' + foe.hp + '/' + foe.maxHp + ') ' + foeTell(foe) + '.');
  const answers = [];
  answers.push('strike: move into a foe (' + bumpDamage(state) + ' dmg' +
    (tileAt(region(state), p.x, p.y) === '^' ? ', high ground' : '') + ')');
  answers.push('Q dodge (' + (p.stamina >= 2 ? '2 stamina' : 'too winded') + ')');
  answers.push('E brace (halve damage)');
  answers.push('V shove onto ice, cliff or rock');
  if (p.stones > 0) answers.push('F throw stone (' + p.stones + ': distract or 1 dmg)');
  if (hasGear(p, 'bell')) answers.push('B ring bell (stun all within 6)');
  lines.push('Your move: ' + answers.join(' · ') + '.');
  return lines;
}

export function outcomeLines(state) {
  const p = state.player;
  const gear = p.pack.length ? p.pack.map(gearName).join(', ') : 'empty pack';
  return [
    'Quest: ' + QUESTS[state.quest].title + (state.objectiveDone ? ' — done' : ' — undone'),
    'Seed ' + state.seed + ' · turns ' + state.turn + ' · regions reached ' +
      (Math.max(...state.regions.map((r, i) => r.visited ? i + 1 : 0))) + ' of 9',
    'Foes down ' + state.stats.kills + ' · dodges ' + state.stats.dodges +
      ' · shoves ' + state.stats.shoves + ' · bell rung ' + state.stats.bells + '×',
    'Carried out: ' + gear + (p.carryingRelic ? ', and the Sun Relic' : ''),
  ];
}
