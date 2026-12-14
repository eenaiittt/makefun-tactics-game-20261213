// Ember Banner rules engine. Pure logic, no DOM: the same module drives
// the browser game and the Node test suite. Every action returns a list of
// events ({type:'move'|'hit'|'miss'|'heal'|'die'|'skill'|'level', ...})
// so the renderer can animate what the rules decided.

import { TERRAIN, HEROES, FOES, MAPS, SKILL_INFO } from './config.js';
import { makeRng, rollPct } from './random.js';

let nextId = 1;

function makeUnit(side, base, x, y, saved) {
  const u = {
    id: nextId++,
    side,
    kind: base.kind,
    name: base.name,
    title: base.title || base.name,
    x, y,
    maxHp: base.hp,
    hp: base.hp,
    atk: base.atk,
    def: base.def,
    spd: base.spd,
    move: base.move,
    range: base.range.slice(),
    hit: base.hit,
    crit: base.crit,
    skill: base.skill || null,
    ai: base.ai || null,
    boss: !!base.boss,
    color: base.color,
    cloak: base.cloak,
    level: 1,
    xp: 0,
    acted: false,
    moved: false,
    cd: 0,
    guard: 0, // temporary defence from Aegis Wall
    alive: true,
  };
  if (saved) {
    // A hero carried over from an earlier battle keeps level and wounds.
    u.level = saved.level;
    u.xp = saved.xp;
    u.maxHp = saved.maxHp;
    u.hp = Math.max(1, Math.min(saved.hp, saved.maxHp));
    u.atk = saved.atk;
    u.def = saved.def;
    u.spd = saved.spd;
    u.move = saved.move;
    u.hit = saved.hit;
    u.crit = saved.crit;
  }
  return u;
}

// Create a battle. `savedHeroes` is null for the first battle, otherwise
// the roster snapshot from snapshotHeroes(). `boons` is a list of boon ids
// already chosen; their bonuses are baked into hero stats here, except
// 'ember', which shortens skill cooldowns (see skillCooldown).
export function createBattle(mapIdx, seed, savedHeroes = null, boons = []) {
  const map = MAPS[mapIdx];
  const state = {
    mapIdx,
    mapName: map.name,
    intro: map.intro,
    sky: map.sky,
    grid: map.grid.map((row) => row.split('')),
    w: map.grid[0].length,
    h: map.grid.length,
    units: [],
    turn: 1,
    phase: 'player', // 'player' | 'enemy' | 'won' | 'lost'
    boons: boons.slice(),
    rng: makeRng(seed),
    log: [`${map.name} — ${map.intro}`],
  };
  HEROES.forEach((base, i) => {
    const [x, y] = map.heroes[i];
    const saved = savedHeroes ? savedHeroes.find((s) => s.kind === base.kind) : null;
    const u = makeUnit('hero', base, x, y, saved);
    if (!saved) applyBoons(u, boons);
    state.units.push(u);
  });
  for (const [kind, x, y] of map.foes) {
    state.units.push(makeUnit('foe', FOES[kind], x, y, null));
  }
  return state;
}

function applyBoons(u, boons) {
  for (const b of boons) {
    if (b === 'edge') u.atk += 2;
    else if (b === 'mail') u.def += 2;
    else if (b === 'boots') u.move += 1;
    else if (b === 'eye') { u.hit += 8; u.crit += 8; }
    else if (b === 'feast') { u.maxHp += 8; u.hp += 8; }
  }
}

// Apply a freshly chosen boon to a saved roster between battles.
export function applyBoonToRoster(roster, boonId) {
  for (const u of roster) {
    if (boonId === 'feast') { u.maxHp += 8; u.hp = u.maxHp; }
    else applyBoons(u, [boonId]);
  }
  return roster;
}

export function snapshotHeroes(state) {
  return state.units
    .filter((u) => u.side === 'hero')
    .map((u) => ({
      kind: u.kind, level: u.level, xp: u.xp, maxHp: u.maxHp,
      hp: u.alive ? u.hp : Math.ceil(u.maxHp / 2), // the fallen are carried home
      atk: u.atk, def: u.def, spd: u.spd, move: u.move, hit: u.hit, crit: u.crit,
    }));
}

export function terrainAt(state, x, y) {
  if (x < 0 || y < 0 || x >= state.w || y >= state.h) return null;
  return TERRAIN[state.grid[y][x]];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function byId(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function living(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}

// Turn order for display: fastest first, heroes win ties.
export function turnOrder(state) {
  return state.units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
}

// Dijkstra over terrain costs. Allies may be passed through but not stopped
// on; enemies block both. Returns a Map keyed "x,y" -> {x, y, cost, path},
// including the unit's own tile at cost 0.
export function reachable(state, unit) {
  const key = (x, y) => `${x},${y}`;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx;
      const y = cur.y + dy;
      const t = terrainAt(state, x, y);
      if (!t || !t.pass) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      const prev = best.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, [x, y]] };
      best.set(key(x, y), node);
      queue.push(node);
    }
  }
  // Tiles occupied by allies are pass-through only, never a destination.
  for (const [k, node] of best) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from (fx, fy): foes inside its range band.
// Ranged units on a hill reach one tile farther.
export function attackTargetsFrom(state, unit, fx = unit.x, fy = unit.y, rangeBonus = 0) {
  const [lo, hi] = effectiveRange(state, unit, fx, fy, rangeBonus);
  return living(state, unit.side === 'hero' ? 'foe' : 'hero')
    .filter((t) => {
      const d = dist(fx, fy, t.x, t.y);
      return d >= lo && d <= hi;
    });
}

export function effectiveRange(state, unit, fx = unit.x, fy = unit.y, rangeBonus = 0) {
  let [lo, hi] = unit.range;
  const t = terrainAt(state, fx, fy);
  if (t && t.high && hi > 1) hi += 1;
  hi += rangeBonus;
  return [lo, hi];
}

// Is `target` flanked for `attacker`? Another ally of the attacker stands
// beside the target, so it cannot watch both.
export function isFlanked(state, attacker, target) {
  return state.units.some(
    (u) => u.alive && u.side === attacker.side && u.id !== attacker.id &&
      dist(u.x, u.y, target.x, target.y) === 1,
  );
}

// What an attack would look like, before dice. `mods` may carry
// {dmgBonus, critBonus, ignoreTerrain} from skills.
export function forecast(state, attacker, defender, mods = {}) {
  const ground = terrainAt(state, defender.x, defender.y);
  const terrainDef = mods.ignoreTerrain ? 0 : (ground ? ground.def : 0);
  const avoid = ground ? ground.avoid : 0;
  const flank = isFlanked(state, attacker, defender);
  const dmg = Math.max(
    1,
    attacker.atk + (mods.dmgBonus || 0) - defender.def - defender.guard - terrainDef,
  );
  const hit = clamp(attacker.hit + (flank ? 10 : 0) - avoid, 5, 100);
  const crit = clamp(attacker.crit + (mods.critBonus || 0), 0, 100);
  // Counterattack: the defender strikes back if the attacker is in its band.
  const [lo, hi] = effectiveRange(state, defender);
  const d = dist(attacker.x, attacker.y, defender.x, defender.y);
  let counter = null;
  if (d >= lo && d <= hi && defender.hp > dmg) {
    const aGround = terrainAt(state, attacker.x, attacker.y);
    counter = {
      dmg: Math.max(1, Math.floor((defender.atk - attacker.def - attacker.guard - (aGround ? aGround.def : 0)) * 0.6)),
      hit: clamp(defender.hit - (aGround ? aGround.avoid : 0), 5, 100),
    };
  }
  return { dmg, hit, crit, flank, counter, lethal: dmg >= defender.hp };
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function applyMove(state, unit, dest) {
  const reach = reachable(state, unit);
  const node = reach.get(`${dest.x},${dest.y}`);
  if (!node) return null;
  unit.x = dest.x;
  unit.y = dest.y;
  unit.moved = true;
  return [{ type: 'move', id: unit.id, path: node.path }];
}

function gainXp(state, unit, amount, events) {
  if (unit.side !== 'hero' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level += 1;
    unit.maxHp += 3;
    unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    unit.atk += 1;
    if (unit.level % 2 === 0) unit.def += 1;
    else unit.spd += 1;
    events.push({ type: 'level', id: unit.id, level: unit.level });
    log(state, `${unit.name} reaches level ${unit.level}!`);
  }
}

function strike(state, attacker, defender, mods, events, isCounter = false) {
  const f = forecast(state, attacker, defender, mods);
  if (!rollPct(state.rng, f.hit)) {
    events.push({ type: 'miss', from: attacker.id, to: defender.id });
    log(state, `${attacker.name} misses ${defender.name}.`);
    return;
  }
  const crit = rollPct(state.rng, f.crit);
  let dmg = f.dmg;
  if (crit) dmg = Math.floor(dmg * 1.5);
  if (isCounter) dmg = Math.max(1, Math.floor(dmg * 0.6));
  defender.hp -= dmg;
  events.push({
    type: 'hit', from: attacker.id, to: defender.id, dmg, crit, counter: isCounter,
    x: defender.x, y: defender.y,
  });
  log(state, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  gainXp(state, attacker, 10, events);
  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.alive = false;
    events.push({ type: 'die', id: defender.id, x: defender.x, y: defender.y });
    log(state, `${defender.name} falls.`);
    gainXp(state, attacker, 30, events);
  }
}

// A basic attack (or a skill attack when mods are passed). The attacker is
// spent afterwards, win or lose, unless it dies to the counter.
export function applyAttack(state, attacker, defender, mods = {}) {
  const events = [];
  strike(state, attacker, defender, mods, events);
  if (defender.alive && attacker.alive) {
    const [lo, hi] = effectiveRange(state, defender);
    const d = dist(attacker.x, attacker.y, defender.x, defender.y);
    if (d >= lo && d <= hi) strike(state, defender, attacker, {}, events, true);
  }
  attacker.acted = true;
  attacker.moved = true;
  checkEnd(state, events);
  return events;
}

export function skillCooldown(state, unit) {
  const base = SKILL_INFO[unit.skill].cd;
  return state.boons.includes('ember') ? Math.max(1, base - 1) : base;
}

export function canUseSkill(state, unit) {
  return unit.side === 'hero' && unit.alive && !unit.acted && unit.cd === 0;
}

// Skill targeting rules, shared by UI highlighting and the AI-free checks:
// returns {tiles: [[x,y]...], units: [unit...]} the player may pick.
export function skillTargets(state, unit) {
  if (!canUseSkill(state, unit)) return { tiles: [], units: [] };
  switch (unit.skill) {
    case 'aegis':
      return { tiles: [[unit.x, unit.y]], units: [unit] };
    case 'piercing':
      return { tiles: [], units: attackTargetsFrom(state, unit, unit.x, unit.y, 1) };
    case 'backstab':
      return {
        tiles: [],
        units: attackTargetsFrom(state, unit).filter((t) => isFlanked(state, unit, t)),
      };
    case 'mend':
      return {
        tiles: [],
        units: living(state, 'hero').filter(
          (t) => dist(unit.x, unit.y, t.x, t.y) <= 2 && t.hp < t.maxHp,
        ),
      };
    case 'nova': {
      const tiles = [];
      for (let y = 0; y < state.h; y++) {
        for (let x = 0; x < state.w; x++) {
          if (dist(unit.x, unit.y, x, y) <= 2) tiles.push([x, y]);
        }
      }
      return { tiles, units: [] };
    }
    default:
      return { tiles: [], units: [] };
  }
}

// Use a skill. `target` is a unit for aegis/piercing/backstab/mend and an
// {x, y} tile for nova.
export function applySkill(state, unit, target) {
  const events = [{ type: 'skill', id: unit.id, skill: unit.skill }];
  unit.cd = skillCooldown(state, unit);
  if (unit.skill === 'aegis') {
    for (const ally of living(state, 'hero')) {
      if (dist(unit.x, unit.y, ally.x, ally.y) <= 1) {
        ally.guard = 3;
        events.push({ type: 'guard', id: ally.id, x: ally.x, y: ally.y });
      }
    }
    log(state, `${unit.name} raises the Aegis Wall.`);
  } else if (unit.skill === 'mend') {
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed;
    events.push({ type: 'heal', from: unit.id, to: target.id, amount: healed, x: target.x, y: target.y });
    log(state, `${unit.name} mends ${target.name} for ${healed}.`);
    gainXp(state, unit, 15, events);
  } else if (unit.skill === 'nova') {
    events.push({ type: 'nova', x: target.x, y: target.y });
    const caught = living(state, 'foe').filter((t) => dist(target.x, target.y, t.x, t.y) <= 1);
    for (const foe of caught) {
      const dmg = Math.max(2, unit.atk + 2 - Math.floor(foe.def / 2));
      foe.hp -= dmg;
      events.push({ type: 'hit', from: unit.id, to: foe.id, dmg, crit: false, x: foe.x, y: foe.y });
      log(state, `Ember Nova sears ${foe.name} for ${dmg}.`);
      if (foe.hp <= 0) {
        foe.hp = 0;
        foe.alive = false;
        events.push({ type: 'die', id: foe.id, x: foe.x, y: foe.y });
        log(state, `${foe.name} falls.`);
        gainXp(state, unit, 30, events);
      }
    }
    gainXp(state, unit, 10, events);
  } else if (unit.skill === 'piercing') {
    return finishSkillAttack(state, unit, target, { ignoreTerrain: true }, events);
  } else if (unit.skill === 'backstab') {
    return finishSkillAttack(state, unit, target, { dmgBonus: 6, critBonus: 30 }, events);
  }
  unit.acted = true;
  unit.moved = true;
  checkEnd(state, events);
  return events;
}

function finishSkillAttack(state, unit, target, mods, events) {
  const rest = applyAttack(state, unit, target, mods);
  return [...events, ...rest];
}

export function applyWait(state, unit) {
  unit.acted = true;
  unit.moved = true;
  return [{ type: 'wait', id: unit.id }];
}

export function checkEnd(state, events = []) {
  if (state.phase === 'won' || state.phase === 'lost') return events;
  if (living(state, 'foe').length === 0) {
    state.phase = 'won';
    events.push({ type: 'won' });
    log(state, 'The field is yours. The banner stands.');
  } else if (living(state, 'hero').length === 0) {
    state.phase = 'lost';
    events.push({ type: 'lost' });
    log(state, 'The banner falls...');
  }
  return events;
}

// Hand over to the enemy. Guard and cooldowns tick at the start of the
// heroes' next turn (beginPlayerTurn), so Aegis covers the enemy phase.
export function endPlayerPhase(state) {
  if (state.phase !== 'player') return;
  state.phase = 'enemy';
  for (const u of living(state, 'foe')) { u.acted = false; u.moved = false; }
  log(state, `— Enemy phase, turn ${state.turn} —`);
}

export function beginPlayerTurn(state) {
  state.turn += 1;
  state.phase = 'player';
  for (const u of living(state, 'hero')) {
    u.acted = false;
    u.moved = false;
    u.guard = 0;
    if (u.cd > 0) u.cd -= 1;
    // Resting beside the old banner knits wounds.
    const nearBanner = state.units.length && bannerTiles(state).some(
      ([x, y]) => dist(u.x, u.y, x, y) <= 1,
    );
    if (nearBanner && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 4);
      log(state, `${u.name} rests by the banner (+4 HP).`);
    }
  }
  log(state, `— Your phase, turn ${state.turn} —`);
}

export function bannerTiles(state) {
  const tiles = [];
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      if (state.grid[y][x] === '*') tiles.push([x, y]);
    }
  }
  return tiles;
}

// ---- Enemy planner -------------------------------------------------------
// For one foe, score every (destination, target) pair it can reach this
// turn and keep the best. Scoring favours expected damage, kills and
// frail targets, and mildly avoids ending its move surrounded. A foe with
// no shot advances toward the nearest hero instead; 'hold' foes (none in
// the shipped maps, kept for completeness) stay put until heroes are near.

function dangerAt(state, foe, x, y) {
  // How many heroes could hit this tile next turn, roughly.
  let danger = 0;
  for (const hero of living(state, 'hero')) {
    const reach = hero.move + hero.range[1];
    if (dist(x, y, hero.x, hero.y) <= reach) danger += 1;
  }
  return danger;
}

export function planEnemy(state, foe) {
  const heroes = living(state, 'hero');
  if (!heroes.length) return { dest: { x: foe.x, y: foe.y }, targetId: null };
  const nearest = Math.min(...heroes.map((h) => dist(foe.x, foe.y, h.x, h.y)));
  if (foe.ai === 'hold' && nearest > 6) {
    return { dest: { x: foe.x, y: foe.y }, targetId: null };
  }
  const reach = reachable(state, foe);
  let best = null;
  for (const node of reach.values()) {
    const targets = attackTargetsFrom(state, foe, node.x, node.y);
    for (const target of targets) {
      // Forecast from the destination tile, not the current one.
      const saved = { x: foe.x, y: foe.y };
      foe.x = node.x; foe.y = node.y;
      const f = forecast(state, foe, target);
      foe.x = saved.x; foe.y = saved.y;
      let score = (f.dmg * f.hit) / 100;
      if (f.lethal) score += 40;
      if (foe.ai === 'snipe') score += (30 - target.hp) * 0.25;
      if (target.kind === 'cleric' || target.kind === 'mage') score += 4;
      score -= dangerAt(state, foe, node.x, node.y) * 0.6;
      const ground = terrainAt(state, node.x, node.y);
      if (ground) score += ground.def * 0.8 + ground.avoid * 0.02;
      if (!best || score > best.score) {
        best = { score, dest: { x: node.x, y: node.y }, targetId: target.id };
      }
    }
  }
  if (best) return { dest: best.dest, targetId: best.targetId };
  // No shot: advance on the nearest hero, preferring cover on the way.
  let advance = null;
  for (const node of reach.values()) {
    const d = Math.min(...heroes.map((h) => dist(node.x, node.y, h.x, h.y)));
    const ground = terrainAt(state, node.x, node.y);
    const score = -d * 10 + (ground ? ground.def : 0) - node.cost * 0.1;
    if (!advance || score > advance.score) {
      advance = { score, dest: { x: node.x, y: node.y }, targetId: null };
    }
  }
  return advance || { dest: { x: foe.x, y: foe.y }, targetId: null };
}

// Run one foe's whole activation through the normal action functions, so
// counters, deaths and the win/lose check all behave identically.
export function enemyActivate(state, foe) {
  const plan = planEnemy(state, foe);
  let events = [];
  if (plan.dest.x !== foe.x || plan.dest.y !== foe.y) {
    events = events.concat(applyMove(state, foe, plan.dest) || []);
  }
  const target = plan.targetId ? byId(state, plan.targetId) : null;
  if (target && target.alive && foe.alive) {
    events = events.concat(applyAttack(state, foe, target));
  } else {
    foe.acted = true;
    foe.moved = true;
  }
  checkEnd(state, events);
  return events;
}

// Enemy activation order: fastest first, like the displayed turn order.
export function enemyOrder(state) {
  return living(state, 'foe').sort((a, b) => b.spd - a.spd || a.id - b.id);
}
