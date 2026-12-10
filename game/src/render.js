// Rendering: the ASCII map on the left, everything a player needs to
// decide on the right — seed, region, quest, the true clue, gear, and the
// telegraphed encounter with its answers. Legible at a glance, and legible
// shrunk into a screenshot.
import { W, H, QUESTS } from './world.js';
import { GEAR, PACK_LIMIT, gearName } from './gear.js';
import { region, livingFoes, threatenedTiles, encounterLines, outcomeLines, isSeen, isRemembered } from './engine.js';

const TILE_COLORS = {
  '#': '#46586a', '.': '#8a94a0', ',': '#c2a878', ':': '#dfe9f2',
  '~': '#7fc4e8', '^': '#d8b36a', 'T': '#4e9a5f', '"': '#7ab648',
  'X': '#a8dcff', '*': '#ffb347', '<': '#ffd97a', '>': '#ffd97a',
  '+': '#ffe9a8', 'Y': '#ffd700',
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function bar(value, max, width, full, empty) {
  const filled = Math.max(0, Math.min(width, Math.round((value / max) * width)));
  return full.repeat(filled) + empty.repeat(width - filled);
}

export function renderMap(state) {
  const reg = region(state), p = state.player;
  const threatened = new Set();
  for (const foe of livingFoes(state)) {
    for (const t of threatenedTiles(state, foe)) threatened.add(t.x + ',' + t.y);
  }
  const itemAt = new Map(reg.items.map(it => [it.x + ',' + it.y, it]));
  const foeAtMap = new Map(livingFoes(state).map(f => [f.x + ',' + f.y, f]));
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const key = x + ',' + y;
      let glyph, color, cls = '';
      if (x === p.x && y === p.y) {
        glyph = '@'; color = '#ffffff'; cls = 'player';
      } else if (!isSeen(state, x, y)) {
        if (isRemembered(state, x, y)) {
          glyph = reg.grid[y][x]; color = '#39434e';
        } else { glyph = ' '; color = '#000'; }
      } else if (foeAtMap.has(key)) {
        const foe = foeAtMap.get(key);
        glyph = foe.glyph; color = foe.color; cls = foe.stun > 0 ? 'stunned' : 'foe';
      } else if (itemAt.has(key)) {
        const item = itemAt.get(key);
        glyph = item.glyph;
        color = item.kind === 'gear' ? GEAR[item.id].color : '#e8d8a8';
        cls = 'item';
      } else {
        glyph = reg.grid[y][x];
        color = TILE_COLORS[glyph] || '#8a94a0';
      }
      if (threatened.has(key) && !(x === p.x && y === p.y)) cls += ' threat';
      if (threatened.has(key) && x === p.x && y === p.y) cls += ' threat-player';
      html += '<span class="' + cls + '" style="color:' + color + '">' + esc(glyph) + '</span>';
    }
    html += '\n';
  }
  return html;
}

export function renderPanel(state) {
  const reg = region(state), p = state.player;
  const quest = QUESTS[state.quest];
  const pack = p.pack.length
    ? p.pack.map(id => GEAR[id].glyph + ' ' + gearName(id)).join(' · ')
    : '(empty — gear lies along the pass)';
  const phase = state.returning
    ? '<div class="banner storm">THE RETURN — the pass has changed behind you</div>'
    : '<div class="banner">THE CLIMB — east, region by region</div>';
  const encounter = encounterLines(state)
    .map(l => '<div class="enc-line">' + esc(l) + '</div>').join('');
  const logLines = state.log.slice(-4)
    .map(l => '<div class="log-line">' + esc(l) + '</div>').join('');
  return `
    <h1>WHEN THE MOUNTAIN CALLS</h1>
    <div class="sub">an ASCII roguelike · seed <b>${esc(state.seed)}</b> · turn ${state.turn}</div>
    ${phase}
    <div class="row"><span class="label">Region</span> ${state.regionIndex + 1} of 9 — <b>${esc(reg.name)}</b></div>
    <div class="row"><span class="label">Quest</span> <b>${esc(quest.title)}</b>${state.objectiveDone ? ' ✓ done — get home' : ''}</div>
    <div class="row clue"><span class="label">True clue</span> ${esc(quest.clue)}</div>
    <div class="bars">
      <div>HP&nbsp;&nbsp;&nbsp;<span class="hp">${bar(p.hp, p.maxHp, 16, '█', '░')}</span> ${Math.max(0, p.hp)}/${p.maxHp}</div>
      <div>Stam&nbsp;<span class="stam">${bar(p.stamina, p.maxStamina, 16, '█', '░')}</span> ${p.stamina}/${p.maxStamina}</div>
      <div>Warm&nbsp;<span class="warm">${bar(p.warmth, 100, 16, '█', '░')}</span> ${p.warmth}</div>
    </div>
    <div class="row"><span class="label">Pack ${p.pack.length}/${PACK_LIMIT}</span> ${esc(pack)}</div>
    <div class="row"><span class="label">Supplies</span> % rations ${p.rations} (1 eat) · o stones ${p.stones} (F throw)</div>
    <div class="encounter"><div class="enc-title">ENCOUNTER — intents are telegraphed; choose the answer</div>${encounter}</div>
    <div class="log">${logLines}</div>
    <div class="controls">Move/strike: arrows · WASD · vi-keys &nbsp; Q dodge · E brace · V shove · F throw · B bell · 1 eat · X drop · . wait · Shift+N new seed</div>
    <div class="legend"># rock · . trail · , scree(loud) · : snow · ~ ice · ^ ledge · T pine · " brush(hide) · X cracked ice · * campfire · &lt; west · &gt; east · red tiles = telegraphed danger</div>
    <div class="credits">Original ASCII art &amp; code, drawn for this game; no external assets. Death ends the run.</div>`;
}

export function renderOverlay(state) {
  if (state.phase === 'title') {
    const quest = QUESTS[state.quest];
    return `<div class="overlay"><div class="card">
      <h2>WHEN THE MOUNTAIN CALLS</h2>
      <p>One adventurer (<b>@</b>), a seeded pass of <b>nine connected regions</b>, one keyboard turn at a time.</p>
      <p><b>Quest (seed ${esc(state.seed)}):</b> ${esc(quest.title)}. ${esc(quest.goal)}</p>
      <p class="clue">${esc(quest.clue)}</p>
      <p>Gear gates the danger: rope, crampons, lantern, pick, cloak, bell — and your pack holds only ${PACK_LIMIT}.
      Every foe telegraphs its next move; dodge, brace, shove, throw, or trade blows from high ground.
      Finish the quest and the pass changes behind you for the walk home. Death ends the run.</p>
      <p class="press">Press ENTER to climb · Shift+N for a new seed</p>
    </div></div>`;
  }
  if (state.phase === 'dead' || state.phase === 'won') {
    const won = state.phase === 'won';
    const lines = outcomeLines(state).map(l => '<div>' + esc(l) + '</div>').join('');
    return `<div class="overlay"><div class="card">
      <h2>${won ? 'THE PASS RELEASES YOU' : 'THE MOUNTAIN KEEPS YOU'}</h2>
      <p>${won ? 'Quest done, nine regions crossed twice, and the trailhead under your boots.'
               : esc(state.deathCause) + ' Death ends the run.'}</p>
      <div class="outcome">${lines}</div>
      <p class="press">Press ENTER to climb again on this seed · Shift+N for a new seed</p>
    </div></div>`;
  }
  return '';
}
