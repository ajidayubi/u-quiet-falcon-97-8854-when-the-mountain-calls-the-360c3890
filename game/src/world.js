// The seeded mountain pass: nine connected regions, west trailhead to the
// heart of the mountain, generated from the seed and nothing else.
//
// Tile legend (the map must read at a glance):
//   # rock wall    . packed trail   , loose scree (loud)   : deep snow (slow)
//   ~ ice          ^ cliff ledge    T pine (cover)         " brush (hide)
//   X cracked ice  * campfire       < west exit            > east exit
//   + shrine altar Y the relic      @ you
import { GEAR, GEAR_REGION } from './gear.js';

export const W = 54;
export const H = 25;

export const REGIONS = [
  { name: 'Trailhead Pines', biome: 'pines', hint: 'The rope hangs where the trail forks.' },
  { name: 'Scree Slopes', biome: 'scree', hint: 'Loose stone talks. Crampons wait in the lee of the cliffs.' },
  { name: 'Frozen Creek', biome: 'ice', hint: 'Ice remembers every careless step.' },
  { name: 'Shrine Steps', biome: 'shrine', hint: 'A lantern still burns for whoever climbs next.' },
  { name: 'Echo Cave', biome: 'cave', hint: 'Dark, and something in it is listening.' },
  { name: 'The Icefall', biome: 'icefall', hint: 'Cracked ice X yields to a pick, nothing else.' },
  { name: 'Wind Ridge', biome: 'wind', hint: 'Gusts shove the unwary toward the drop.' },
  { name: 'Bell Terrace', biome: 'terrace', hint: 'The shrine bell hangs above the last climb.' },
  { name: 'Heart of the Mountain', biome: 'heart', hint: 'Whatever the seed promised, it waits here.' },
];

export const QUESTS = {
  relic: {
    title: 'Recover the Sun Relic',
    goal: 'Take the Sun Relic (Y) in region 9, then carry it back west to the trailhead.',
    clue: '“The relic sleeps where the pass ends. What you carry out, the mountain tries to keep.”',
  },
  curse: {
    title: 'Break the Pass Curse',
    goal: 'Ring the shrine bell at the altar (+) in region 9, then return west to the trailhead.',
    clue: '“No blade cuts a curse. A bell rung at the high altar, then walk out before it re-knits.”',
  },
  beast: {
    title: 'Drive Out the Beast',
    goal: 'Face the Beast (B) in region 9: wound it and ring the bell to drive it from the pass, then return west.',
    clue: '“It fears two things: a pick that has tasted it, and the bell. Bring both.”',
  },
};

const BLOCKING = new Set(['#', 'T', 'X']);
export function isBlocking(tile) { return BLOCKING.has(tile); }

// One region: a carved west-east trail with biome dressing around it.
// The trail guarantees the region is crossable; the dressing is where the
// tactical choices live (cover, scree, ice, ledges, brush).
function genRegion(rng, index, quest) {
  const meta = REGIONS[index];
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) row.push('#');
    grid.push(row);
  }
  // Carve the trail: a wandering corridor from the west mouth to the east.
  let y = rng.int(8, H - 9);
  const westY = y;
  const trail = [];
  for (let x = 1; x < W - 1; x++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (y + dy > 0 && y + dy < H - 1) grid[y + dy][x] = '.';
    }
    trail.push({ x, y });
    if (rng.chance(0.42)) y += rng.pick([-1, 1]);
    y = Math.max(3, Math.min(H - 4, y));
  }
  const eastY = y;
  // Chambers: open ground around the trail where fights actually happen —
  // room to step off a charge line, circle to high ground, or break away.
  for (let i = 0; i < 15; i++) {
    const c = rng.pick(trail);
    const rx = rng.int(2, 5), ry = rng.int(1, 3);
    for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
      const x = c.x + dx, yy = c.y + dy;
      if (x < 1 || x > W - 2 || yy < 1 || yy > H - 2) continue;
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1 && rng.chance(0.85)) {
        grid[yy][x] = '.';
      }
    }
  }
  // Side pockets: short branches that hold gear, rations and trouble.
  const pockets = [];
  for (let i = 0; i < 8; i++) {
    let p = { ...rng.pick(trail) };
    const dir = rng.pick([{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }]);
    const len = rng.int(3, 7);
    for (let s = 0; s < len; s++) {
      p = { x: p.x + dir.x, y: p.y + dir.y };
      if (p.x < 2 || p.x > W - 3 || p.y < 2 || p.y > H - 3) break;
      grid[p.y][p.x] = '.';
      if (rng.chance(0.5) && grid[p.y][p.x + 1] === '#') grid[p.y][p.x + 1] = '.';
    }
    pockets.push(p);
  }
  // Biome dressing on and around the carved floor.
  const dress = (tile, count, onTrail) => {
    for (let i = 0; i < count; i++) {
      const x = rng.int(2, W - 3), yy = rng.int(2, H - 3);
      const cur = grid[yy][x];
      if (onTrail ? cur === '.' : cur === '#') grid[yy][x] = tile;
    }
  };
  const biome = meta.biome;
  if (biome === 'pines') { dress('T', 46, false); dress('"', 16, true); dress(',', 8, true); }
  if (biome === 'scree') { dress(',', 60, true); dress('^', 26, false); dress('"', 6, true); }
  if (biome === 'ice') { dress('~', 90, true); dress(':', 26, true); dress('T', 10, false); }
  if (biome === 'shrine') { dress('T', 22, false); dress('"', 10, true); dress(':', 12, true); }
  if (biome === 'cave') { dress(',', 30, true); dress(':', 8, true); }
  if (biome === 'icefall') { dress('~', 60, true); dress(':', 30, true); dress('^', 18, false); }
  if (biome === 'wind') { dress('^', 34, false); dress(',', 34, true); dress(':', 16, true); }
  if (biome === 'terrace') { dress('T', 16, false); dress('"', 12, true); dress(':', 18, true); }
  if (biome === 'heart') { dress('~', 26, true); dress(',', 22, true); dress('^', 14, false); }

  // The icefall gate: a cracked-ice wall across the trail in region 6.
  // The pick (region 5) is the only way through; the clue says so plainly.
  if (biome === 'icefall') {
    const gx = Math.floor(W * 0.62);
    for (let yy = 1; yy < H - 1; yy++) {
      if (grid[yy][gx] !== '#') grid[yy][gx] = 'X';
    }
    // Keep a one-tile-deep crack visible so the wall reads as a wall.
    for (let yy = 1; yy < H - 1; yy++) {
      if (grid[yy][gx - 1] === '#') grid[yy][gx - 1] = ':';
    }
  }

  // Exits. Region 1's west mouth is the way home; region 9 has no east.
  grid[westY][1] = '<';
  grid[westY][2] = '.';
  if (index < 8) { grid[eastY][W - 2] = '>'; grid[eastY][W - 3] = '.'; }

  // A campfire in the calmer regions: warmth and a breath.
  let camp = null;
  if ([0, 3, 6].includes(index)) {
    camp = rng.pick(pockets);
    grid[camp.y][camp.x] = '*';
  }

  // Gear for this region, in a pocket off the trail.
  const items = [];
  for (const [id, regionNo] of Object.entries(GEAR_REGION)) {
    if (regionNo === index + 1) {
      const spot = findFloor(rng, grid, pockets);
      items.push({ kind: 'gear', id, x: spot.x, y: spot.y, glyph: GEAR[id].glyph });
    }
  }
  // Rations and throwing stones: small mercies, unevenly spread.
  const rationCount = rng.int(0, 2);
  for (let i = 0; i < rationCount; i++) {
    const spot = findFloor(rng, grid, pockets);
    items.push({ kind: 'ration', x: spot.x, y: spot.y, glyph: '%' });
  }
  const stoneCount = rng.int(1, 3);
  for (let i = 0; i < stoneCount; i++) {
    const spot = findFloor(rng, grid, trail);
    items.push({ kind: 'stone', x: spot.x, y: spot.y, glyph: 'o' });
  }

  // The quest's end in region 9.
  let objective = null;
  if (index === 8) {
    const spot = { x: W - 6, y: eastY };
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = spot.x + dx, yy = spot.y + dy;
      if (xx > 0 && xx < W - 1 && yy > 0 && yy < H - 1 && grid[yy][xx] === '#') grid[yy][xx] = '.';
    }
    if (quest === 'relic') { grid[spot.y][spot.x] = 'Y'; objective = { kind: 'relic', ...spot }; }
    if (quest === 'curse') { grid[spot.y][spot.x] = '+'; objective = { kind: 'altar', ...spot }; }
    if (quest === 'beast') objective = { kind: 'beast', x: spot.x, y: spot.y };
  }
  // A lesser shrine on the Shrine Steps, for flavour and a true clue stone.
  if (biome === 'shrine') {
    const spot = findFloor(rng, grid, pockets);
    grid[spot.y][spot.x] = '+';
  }

  return {
    index, name: meta.name, biome, hint: meta.hint, grid, items,
    west: { x: 1, y: westY }, east: { x: W - 2, y: eastY },
    camp, objective, changed: false, visited: false,
  };
}

function findFloor(rng, grid, spots) {
  for (let tries = 0; tries < 60; tries++) {
    const s = rng.pick(spots);
    const x = Math.max(2, Math.min(W - 3, s.x + rng.int(-1, 1)));
    const y = Math.max(2, Math.min(H - 3, s.y + rng.int(-1, 1)));
    if (grid[y][x] === '.' || grid[y][x] === ',' || grid[y][x] === ':') return { x, y };
  }
  return { x: 4, y: Math.floor(H / 2) };
}

// The whole pass for a seed: quest first, then the nine regions.
export function genPass(rng) {
  const quest = rng.pick(['relic', 'curse', 'beast']);
  const regions = REGIONS.map((_, i) => genRegion(rng.fork('region-' + (i + 1)), i, quest));
  return { quest, regions };
}

export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return '#';
  return region.grid[y][x];
}
