// The things that hunt the pass. Every foe telegraphs its next move —
// the intent is shown on the map panel before it happens — so an ordinary
// encounter is a real choice: step off the line, dodge, brace, shove the
// foe onto bad ground, throw a stone to turn its head, or trade blows
// from high ground. Gear changes which answer is best.

export const FOE_TYPES = {
  wolf: {
    glyph: 'w', name: 'pass wolf', hp: 5, dmg: 3, color: '#c9ced6',
    intent: 'lunge', sight: 9,
    tell: 'crouches, ready to LUNGE two tiles in a straight line',
  },
  goat: {
    glyph: 'g', name: 'ridge goat', hp: 6, dmg: 3, color: '#e3d3ae',
    intent: 'charge', sight: 8,
    tell: 'paws the ground, ready to CHARGE along its row or column',
  },
  wraith: {
    glyph: 'W', name: 'echo wraith', hp: 4, dmg: 4, color: '#a8c8ff',
    intent: 'blink', sight: 10,
    tell: 'thins into mist, ready to BLINK behind you and strike',
  },
  troll: {
    glyph: 'O', name: 'stone troll', hp: 12, dmg: 5, color: '#9db38a',
    intent: 'slam', sight: 7,
    tell: 'hefts both fists for a SLAM that shakes every adjacent tile',
  },
  bat: {
    glyph: 'b', name: 'cave bat', hp: 2, dmg: 1, color: '#b39ddb',
    intent: 'dart', sight: 8,
    tell: 'flutters erratically; a hit may snatch a ration',
  },
  beast: {
    glyph: 'B', name: 'the Beast of the Pass', hp: 16, dmg: 5, color: '#ff9d7a',
    intent: 'maul', sight: 12,
    tell: 'circles, ready to MAUL; it fears the bell once wounded',
  },
};

// Which foes live where, by region number. The first region is gentle on
// purpose: one wolf teaches the telegraph before the pass gets serious.
export const REGION_FOES = {
  1: ['wolf'],
  2: ['wolf', 'goat'],
  3: ['wolf', 'wolf', 'goat'],
  4: ['goat', 'wolf'],
  5: ['bat', 'bat', 'wraith'],
  6: ['goat', 'wraith', 'wolf'],
  7: ['goat', 'goat', 'wraith'],
  8: ['troll', 'wolf', 'wraith'],
  9: ['wraith', 'wolf'],
};

// Extra hunters that move in when the pass changes behind you.
export const RETURN_FOES = ['wolf', 'wraith', 'goat'];

let foeSeq = 0;
export function makeFoe(type, x, y) {
  const base = FOE_TYPES[type];
  return {
    id: ++foeSeq, type, x, y,
    glyph: base.glyph, name: base.name, color: base.color,
    hp: base.hp, maxHp: base.hp, dmg: base.dmg, sight: base.sight,
    state: 'idle',        // idle | hunting | stunned | distracted
    stun: 0,              // turns remaining stunned
    intent: null,         // telegraphed next move, shown to the player
    intentDir: null,
    wounded: false,
  };
}

export function foeTell(foe) {
  if (foe.stun > 0) return 'is stunned and will miss its turn';
  if (foe.state === 'distracted') return 'is watching the stone you threw';
  return FOE_TYPES[foe.type].tell;
}
