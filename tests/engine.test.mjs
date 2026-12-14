// Engine tests: run with `node tests/engine.test.mjs` (no dependencies).
import assert from 'node:assert/strict';
import { MAPS, HEROES, FOES, TERRAIN } from '../game/src/config.js';
import {
  createBattle, reachable, attackTargetsFrom, forecast, applyMove, applyAttack,
  applySkill, skillTargets, endPlayerPhase, beginPlayerTurn, enemyActivate,
  enemyOrder, living, unitAt, terrainAt, snapshotHeroes, applyBoonToRoster,
  turnOrder, isFlanked,
} from '../game/src/engine.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

test('every map is 12x9 with valid terrain and spawns', () => {
  MAPS.forEach((map, i) => {
    assert.equal(map.grid.length, 9, `map ${i} height`);
    for (const row of map.grid) {
      assert.equal(row.length, 12, `map ${i} width`);
      for (const ch of row) assert.ok(TERRAIN[ch], `terrain ${ch}`);
    }
    assert.equal(map.heroes.length, HEROES.length);
    const taken = new Set();
    for (const [x, y] of map.heroes) {
      assert.ok(TERRAIN[map.grid[y][x]].pass, 'hero spawn passable');
      assert.ok(!taken.has(`${x},${y}`), 'hero spawn unique');
      taken.add(`${x},${y}`);
    }
    for (const [kind, x, y] of map.foes) {
      assert.ok(FOES[kind], `foe kind ${kind}`);
      assert.ok(TERRAIN[map.grid[y][x]].pass, 'foe spawn passable');
      assert.ok(!taken.has(`${x},${y}`), 'foe spawn unique');
      taken.add(`${x},${y}`);
    }
  });
});

test('a battle starts on the player phase with both armies alive', () => {
  const s = createBattle(0, 42);
  assert.equal(s.phase, 'player');
  assert.equal(s.turn, 1);
  assert.equal(living(s, 'hero').length, 5);
  assert.equal(living(s, 'foe').length, MAPS[0].foes.length);
  assert.equal(turnOrder(s)[0].kind, 'rogue', 'fastest unit leads turn order');
});

test('movement respects terrain cost, water and enemy blocking', () => {
  const s = createBattle(0, 42);
  const knight = living(s, 'hero').find((u) => u.kind === 'knight');
  const reach = reachable(s, knight);
  assert.ok(reach.has(`${knight.x},${knight.y}`), 'own tile included');
  for (const node of reach.values()) {
    assert.ok(node.cost <= knight.move, 'within move budget');
    assert.ok(terrainAt(s, node.x, node.y).pass, 'only passable tiles');
    const occupant = unitAt(s, node.x, node.y);
    assert.ok(!occupant || occupant.id === knight.id, 'no occupied destination');
  }
  // The river column (x=7..8 on map 1 rows without a bridge) is unreachable.
  assert.ok(!reach.has('7,0'));
  // A forest tile costs 2 to enter.
  knight.x = 3; knight.y = 1;
  const reach2 = reachable(s, knight);
  assert.equal(reach2.get('2,1').cost, 2, 'forest entry costs 2');
});

test('archers cannot shoot adjacent foes but reach three tiles', () => {
  const s = createBattle(0, 42);
  const archer = living(s, 'hero').find((u) => u.kind === 'archer');
  const foe = living(s, 'foe')[0];
  foe.x = archer.x + 1; foe.y = archer.y;
  assert.ok(!attackTargetsFrom(s, archer).includes(foe), 'too close');
  foe.x = archer.x + 3;
  assert.ok(attackTargetsFrom(s, archer).includes(foe), 'in band');
  foe.x = archer.x + 4;
  assert.ok(!attackTargetsFrom(s, archer).includes(foe), 'out of band');
  // From a hill the band stretches to 4.
  archer.x = 5; archer.y = 2; // hill on map 1
  assert.equal(s.grid[2][5], 'H');
  foe.x = 9; foe.y = 2;
  assert.ok(attackTargetsFrom(s, archer).includes(foe), 'hill extends range');
});

test('forecast accounts for terrain, flanking and counters', () => {
  const s = createBattle(0, 42);
  const knight = living(s, 'hero').find((u) => u.kind === 'knight');
  const rogue = living(s, 'hero').find((u) => u.kind === 'rogue');
  const foe = living(s, 'foe').find((u) => u.kind === 'spearman');
  knight.x = 4; knight.y = 4;
  foe.x = 5; foe.y = 4; // banner tile: +1 def, +5 avoid
  assert.equal(s.grid[4][5], '*');
  const plain = forecast(s, knight, foe);
  assert.equal(plain.dmg, Math.max(1, knight.atk - foe.def - 1));
  assert.equal(plain.hit, knight.hit - 5);
  assert.ok(plain.counter, 'adjacent foe counters');
  assert.equal(plain.flank, false);
  rogue.x = 6; rogue.y = 4;
  assert.ok(isFlanked(s, knight, foe));
  assert.equal(forecast(s, knight, foe).hit, knight.hit + 10 - 5, 'flank adds hit');
  // A lethal forecast promises no counter.
  foe.hp = 1;
  const lethal = forecast(s, knight, foe);
  assert.ok(lethal.lethal);
  assert.equal(lethal.counter, null);
});

test('attacks spend the attacker and can kill', () => {
  const s = createBattle(0, 7);
  const knight = living(s, 'hero').find((u) => u.kind === 'knight');
  const foe = living(s, 'foe')[0];
  knight.x = 4; knight.y = 4;
  foe.x = 5; foe.y = 4;
  foe.hp = 1;
  knight.hit = 100;
  const events = applyAttack(s, knight, foe);
  assert.ok(events.some((e) => e.type === 'die'));
  assert.equal(foe.alive, false);
  assert.equal(knight.acted, true);
  assert.ok(knight.xp > 0, 'killer gains xp');
});

test('skills: aegis guards, mend heals, nova blasts, backstab needs a flank', () => {
  const s = createBattle(0, 11);
  const [knight, , mage, cleric, rogue] = living(s, 'hero');
  knight.x = 4; knight.y = 4;
  cleric.x = 4; cleric.y = 5;
  applySkill(s, knight, knight);
  assert.equal(knight.guard, 3);
  assert.equal(cleric.guard, 3, 'adjacent ally guarded');
  assert.ok(knight.cd > 0, 'cooldown started');

  cleric.hp = 10;
  const mendTargets = skillTargets(s, cleric).units;
  assert.ok(mendTargets.includes(cleric), 'cleric can mend herself');
  applySkill(s, cleric, cleric);
  assert.equal(cleric.hp, 24);

  const foe = living(s, 'foe')[0];
  mage.x = 4; mage.y = 6;
  foe.x = 5; foe.y = 6;
  const before = foe.hp;
  const events = applySkill(s, mage, { x: 5, y: 6 });
  assert.ok(events.some((e) => e.type === 'nova'));
  assert.ok(foe.hp < before, 'nova damages the tile');

  const foe2 = living(s, 'foe')[1];
  rogue.x = 4; rogue.y = 2;
  foe2.x = 5; foe2.y = 2;
  assert.equal(skillTargets(s, rogue).units.length, 0, 'no flank, no backstab');
  knight.x = 6; knight.y = 2;
  assert.ok(skillTargets(s, rogue).units.includes(foe2), 'flank enables backstab');
});

test('enemy phase: foes advance and strike, then heroes refresh', () => {
  const s = createBattle(0, 99);
  endPlayerPhase(s);
  assert.equal(s.phase, 'enemy');
  for (const foe of enemyOrder(s)) enemyActivate(s, foe);
  // After one activation each, at least the nearest foes have closed in.
  const heroXs = living(s, 'hero').map((u) => u.x);
  const foeXs = living(s, 'foe').map((u) => u.x);
  assert.ok(Math.min(...foeXs) < 9, 'foes advanced toward the heroes');
  assert.ok(Math.max(...heroXs) <= 2);
  beginPlayerTurn(s);
  assert.equal(s.turn, 2);
  assert.equal(s.phase, 'player');
  for (const hero of living(s, 'hero')) {
    assert.equal(hero.acted, false);
    assert.equal(hero.guard, 0);
  }
});

test('a full simulated battle terminates with a winner', () => {
  // Heroes play greedily through the same planner shape as foes: move to
  // the nearest foe and hit it. Either side may win; it must end.
  const s = createBattle(0, 20261214);
  let guard = 0;
  while (s.phase === 'player' || s.phase === 'enemy') {
    guard += 1;
    assert.ok(guard < 80, 'battle ends within 80 rounds');
    for (const hero of living(s, 'hero')) {
      if (s.phase !== 'player') break;
      const foes = living(s, 'foe');
      if (!foes.length) break;
      let targets = attackTargetsFrom(s, hero);
      if (!targets.length) {
        const reach = reachable(s, hero);
        let best = null;
        for (const node of reach.values()) {
          const d = Math.min(...foes.map((f) => Math.abs(node.x - f.x) + Math.abs(node.y - f.y)));
          if (!best || d < best.d) best = { d, node };
        }
        if (best) applyMove(s, hero, best.node);
        targets = attackTargetsFrom(s, hero);
      }
      if (targets.length) applyAttack(s, hero, targets[0]);
      else hero.acted = true;
    }
    if (s.phase !== 'player') break;
    endPlayerPhase(s);
    for (const foe of enemyOrder(s)) {
      if (s.phase !== 'enemy') break;
      if (foe.alive) enemyActivate(s, foe);
    }
    if (s.phase === 'enemy') beginPlayerTurn(s);
  }
  assert.ok(s.phase === 'won' || s.phase === 'lost', `ended as ${s.phase}`);
});

test('roster snapshots and boons carry into the next battle', () => {
  const s = createBattle(0, 5);
  const knight = living(s, 'hero').find((u) => u.kind === 'knight');
  knight.hp = 9;
  knight.level = 3;
  const roster = snapshotHeroes(s);
  applyBoonToRoster(roster, 'edge');
  applyBoonToRoster(roster, 'feast');
  const s2 = createBattle(1, 6, roster, ['edge', 'feast']);
  const k2 = living(s2, 'hero').find((u) => u.kind === 'knight');
  assert.equal(k2.level, 3);
  assert.equal(k2.atk, knight.atk + 2);
  assert.equal(k2.hp, k2.maxHp, 'feast heals fully');
  assert.equal(k2.maxHp, knight.maxHp + 8);
});

console.log(`\n${passed} tests passed`);
