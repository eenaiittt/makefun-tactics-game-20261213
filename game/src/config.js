// Ember Banner — static game data: terrain, classes, foes and the three battles.
// Everything the engine needs to know about the world lives here so the rules
// in engine.js stay small and testable.

export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 84;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Terrain legend for the map strings below.
//   .  meadow   plain ground
//   F  forest   slow to cross, strong cover
//   H  hill     slow to cross, high ground for ranged units
//   ~  river    impassable
//   =  bridge   plain ground over water
//   #  ruin     impassable stone
//   *  banner   the old standard: plain ground, heroes heal beside it
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avoid: 0, pass: true },
  F: { name: 'Forest', cost: 2, def: 2, avoid: 20, pass: true },
  H: { name: 'Hill', cost: 2, def: 1, avoid: 10, pass: true, high: true },
  '~': { name: 'River', cost: 99, def: 0, avoid: 0, pass: false },
  '=': { name: 'Bridge', cost: 1, def: 0, avoid: 0, pass: true },
  '#': { name: 'Ruins', cost: 99, def: 0, avoid: 0, pass: false },
  '*': { name: 'Old Banner', cost: 1, def: 1, avoid: 5, pass: true, banner: true },
};

// The five heroes of the Ember Banner. `range` is [min, max] in tiles.
// Every hero also has one signature skill (see SKILLS in engine.js).
export const HEROES = [
  {
    kind: 'knight', name: 'Ser Branna', title: 'Knight of the Banner',
    hp: 34, atk: 11, def: 6, spd: 5, move: 5, range: [1, 1], hit: 90, crit: 5,
    skill: 'aegis', color: '#e8b34b', cloak: '#8a3324',
    blurb: 'A wall with a sword. Holds the line so others do not have to.',
  },
  {
    kind: 'archer', name: 'Wren', title: 'Thorn Archer',
    hp: 24, atk: 10, def: 3, spd: 8, move: 5, range: [2, 3], hit: 88, crit: 15,
    skill: 'piercing', color: '#7fb069', cloak: '#33523a',
    blurb: 'Counts arrows the way misers count coins. Never wastes either.',
  },
  {
    kind: 'mage', name: 'Odric', title: 'Ember Mage',
    hp: 22, atk: 13, def: 2, spd: 6, move: 5, range: [1, 2], hit: 85, crit: 10,
    skill: 'nova', color: '#e07a5f', cloak: '#5b2a4a',
    blurb: 'Carries the last ember of the old hall in a brass lantern.',
  },
  {
    kind: 'cleric', name: 'Mira', title: 'Dawn Cleric',
    hp: 26, atk: 7, def: 4, spd: 7, move: 5, range: [1, 2], hit: 85, crit: 0,
    skill: 'mend', color: '#f2e6c9', cloak: '#7a6a9b',
    blurb: 'Patches banner and soldier with the same steady stitches.',
  },
  {
    kind: 'rogue', name: 'Pell', title: 'Banner Rogue',
    hp: 25, atk: 10, def: 3, spd: 10, move: 6, range: [1, 1], hit: 92, crit: 25,
    skill: 'backstab', color: '#6c8ebf', cloak: '#24344d',
    blurb: 'Fastest feet in the company, and the least honest smile.',
  },
];

// Enemy kinds. `ai` hints how the planner in engine.js uses them:
// 'rush' closes in, 'hold' keeps its ground until a hero is near,
// 'snipe' prefers the frailest hero it can reach.
export const FOES = {
  spearman: {
    kind: 'spearman', name: 'Ash Spearman', hp: 26, atk: 10, def: 4, spd: 5,
    move: 5, range: [1, 1], hit: 86, crit: 5, ai: 'rush',
    color: '#9b8ea6', cloak: '#3d3654',
  },
  brute: {
    kind: 'brute', name: 'Cinder Brute', hp: 40, atk: 13, def: 5, spd: 3,
    move: 4, range: [1, 1], hit: 80, crit: 5, ai: 'rush',
    color: '#b08968', cloak: '#4a2f23',
  },
  bowman: {
    kind: 'bowman', name: 'Grey Bowman', hp: 22, atk: 10, def: 2, spd: 7,
    move: 5, range: [2, 3], hit: 86, crit: 10, ai: 'snipe',
    color: '#8d99ae', cloak: '#2b2d42',
  },
  hexer: {
    kind: 'hexer', name: 'Pale Hexer', hp: 21, atk: 12, def: 2, spd: 6,
    move: 5, range: [1, 2], hit: 84, crit: 10, ai: 'snipe',
    color: '#c9ada7', cloak: '#4a1942',
  },
  warlord: {
    kind: 'warlord', name: 'Vaskar the Ashen', hp: 58, atk: 15, def: 7, spd: 6,
    move: 5, range: [1, 1], hit: 90, crit: 15, ai: 'rush', boss: true,
    color: '#d64541', cloak: '#2d0a0a',
  },
};

// The three battles of the campaign. Hero spawns are listed in HEROES order;
// foe spawns name a kind from FOES. Maps are 12 wide, 9 tall.
export const MAPS = [
  {
    name: 'Verdant Crossing',
    intro: 'Ashen scouts hold the river road. Take the crossing back.',
    sky: ['#f7d9a8', '#e8906f'],
    grid: [
      '....FF......',
      '..F....~~.F.',
      '.....H.~~...',
      '.F......==..',
      '.....*..~~.H',
      '..H.....~~..',
      '.....F..~~F.',
      '.F......~~..',
      '....FF......',
    ],
    heroes: [[1, 2], [0, 4], [1, 6], [0, 3], [2, 4]],
    foes: [
      ['spearman', 9, 2], ['spearman', 10, 5], ['bowman', 11, 3],
      ['spearman', 10, 7], ['hexer', 11, 6], ['bowman', 10, 1],
    ],
  },
  {
    name: 'The Ashen Ford',
    intro: 'Cinder brutes have dammed the ford with broken carts. Clear it.',
    sky: ['#f2b880', '#c65d3b'],
    grid: [
      '..F...~~..F.',
      '.....H~~....',
      '.##...~~.##.',
      '......==....',
      '.F..*....F..',
      '....H.~~....',
      '..##..~~.##.',
      '......==..H.',
      '.F....~~....',
    ],
    heroes: [[1, 4], [0, 2], [0, 6], [1, 3], [2, 5]],
    foes: [
      ['brute', 9, 3], ['spearman', 8, 5], ['bowman', 11, 2],
      ['hexer', 11, 6], ['spearman', 10, 4], ['bowman', 11, 7],
      ['brute', 8, 6],
    ],
  },
  {
    name: 'Bannerfall Keep',
    intro: 'Vaskar waits under the fallen standard. End the ash war here.',
    sky: ['#8e6bbf', '#3d2c5a'],
    grid: [
      '.##..FF..##.',
      '....F..F....',
      '..H......H..',
      '.#...**...#.',
      '....F..F....',
      '..#......#..',
      '....H..H....',
      '.F........F.',
      '.....FF.....',
    ],
    heroes: [[5, 8], [3, 8], [7, 8], [4, 7], [6, 7]],
    foes: [
      ['warlord', 5, 1], ['hexer', 3, 1], ['hexer', 7, 1],
      ['brute', 4, 3], ['brute', 6, 3], ['bowman', 1, 2],
      ['bowman', 10, 2], ['spearman', 3, 5], ['spearman', 8, 5],
    ],
  },
];

// Boons offered between battles: pick one of three. `apply` names are
// interpreted by engine.js when the next battle is created.
export const BOONS = [
  { id: 'edge', name: 'Whetstone Oath', text: 'Every hero gains +2 attack for the rest of the campaign.' },
  { id: 'mail', name: 'Riveted Mail', text: 'Every hero gains +2 defence for the rest of the campaign.' },
  { id: 'boots', name: 'Marching Boots', text: 'Every hero gains +1 movement for the rest of the campaign.' },
  { id: 'feast', name: 'Banner Feast', text: 'The company rests: +8 max HP and full healing.' },
  { id: 'eye', name: 'Hawkeye Charm', text: 'Every hero gains +8 hit and +8 crit for the rest of the campaign.' },
  { id: 'ember', name: 'Second Ember', text: 'Skills recharge one turn faster (minimum 1).' },
];

export const SKILL_INFO = {
  aegis: { name: 'Aegis Wall', cd: 3, text: 'Branna and adjacent allies gain +3 defence until your next turn.' },
  piercing: { name: 'Piercing Shot', cd: 2, text: 'A shot at +1 range that ignores terrain defence.' },
  nova: { name: 'Ember Nova', cd: 3, text: 'Blast a tile within 2: foes on it and beside it take heavy damage.' },
  mend: { name: 'Mend', cd: 1, text: 'Restore 14 HP to an ally within 2 tiles.' },
  backstab: { name: 'Backstab', cd: 2, text: 'Strike a flanked foe for +6 damage and +30 crit.' },
};
