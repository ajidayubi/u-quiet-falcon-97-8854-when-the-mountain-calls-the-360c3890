// The gear of the pass. Decisions in this game come from what you carry:
// every piece opens one kind of danger and changes how an ordinary fight
// is best fought, and the pack holds only four pieces plus rations, so
// finding a fifth thing means leaving something behind.

export const PACK_LIMIT = 4;

export const GEAR = {
  rope: {
    glyph: '&', name: 'climbing rope', color: '#d8b36a',
    blurb: 'Climb ^ cliffs: shortcuts, high ground, shove foes off ledges.',
  },
  crampons: {
    glyph: '=', name: 'crampons', color: '#bfe3ff',
    blurb: 'Walk ~ ice without sliding; kick for +1 damage on ice or snow.',
  },
  lantern: {
    glyph: '(', name: 'storm lantern', color: '#ffd97a',
    blurb: 'See far in the Echo Cave; wraiths cannot blink beside its light.',
  },
  cloak: {
    glyph: ']', name: 'wind cloak', color: '#9fd8c9',
    blurb: 'Wind gusts cannot push you; warmth drains half as fast.',
  },
  pick: {
    glyph: '/', name: 'ice pick', color: '#e8e8f0',
    blurb: 'Break X cracked ice; every bump attack deals +1 damage.',
  },
  bell: {
    glyph: '!', name: 'shrine bell', color: '#ffe9a8',
    blurb: 'Ring (B): stuns every foe in earshot; settles curse and beast.',
  },
};

export const GEAR_IDS = Object.keys(GEAR);

// Where each piece waits, by region number (1-based). Mandatory pieces sit
// one region before the danger they gate, so the pass is always crossable
// and the clue can honestly point at them.
export const GEAR_REGION = {
  rope: 1,       // before the scree cliffs of region 2
  crampons: 2,   // before the frozen creek of region 3
  lantern: 4,    // before the dark Echo Cave of region 5
  pick: 5,       // in the cave, before the icefall wall of region 6
  cloak: 6,      // before the wind ridge of region 7 (and the storm return)
  bell: 8,       // before whatever waits in region 9
};

export function gearName(id) { return GEAR[id] ? GEAR[id].name : id; }
export function hasGear(player, id) { return player.pack.includes(id); }
