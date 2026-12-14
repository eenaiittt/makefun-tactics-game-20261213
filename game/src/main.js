// Ember Banner — browser shell. Owns input, animation and the campaign
// flow (title → three battles → boons between → ending); every rule lives
// in engine.js and every pixel in render.js.

import { TILE, BOARD_X, BOARD_Y, VIEW_W, VIEW_H, BOONS } from './config.js';
import {
  createBattle, snapshotHeroes, applyBoonToRoster, reachable, attackTargetsFrom,
  forecast, applyMove, applyAttack, applySkill, applyWait, skillTargets,
  canUseSkill, endPlayerPhase, beginPlayerTurn, enemyActivate, enemyOrder,
  unitAt, byId, living,
} from './engine.js';
import { drawBattle, drawTitle, drawBoons, drawEnd, drawHelp, tileCenter } from './render.js';
import { unlockAudio, setMuted, isMuted, sfx, startMusic } from './audio.js';
import { makeRng, shuffled, seedFromString } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seedBase = params.get('seed') ? seedFromString(params.get('seed')) : (Date.now() % 1000000000);

const game = {
  screen: 'title', // title | battle | boons | end
  state: null,
  mapIdx: 0,
  roster: null,
  boons: [],
  boonChoices: [],
  showHelp: false,
  stats: { turns: 0, kills: 0 },
};

const ui = {
  selected: null,
  selectedId: null,
  hover: null,
  hoverUnit: null,
  cursor: { x: 1, y: 4 },
  reach: null,
  targets: [],
  allyTargets: [],
  skillTiles: null,
  mode: 'select', // select | skill
  path: null,
  forecast: null,
  forecastTarget: null,
  visual: new Map(),
  floats: [],
  particles: [],
  projectiles: [],
  shake: 0,
  busy: false,
  bannerText: null,
  muted: false,
  showHelp: false,
  sky: null,
  boonChoices: [],
  won: false,
  statsLine: '',
};

let buttons = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function syncVisuals() {
  ui.visual.clear();
  if (!game.state) return;
  for (const u of game.state.units) ui.visual.set(u.id, { x: u.x, y: u.y });
}

function startCampaign() {
  game.mapIdx = 0;
  game.roster = null;
  game.boons = [];
  game.stats = { turns: 0, kills: 0 };
  startBattle();
}

function startBattle() {
  game.state = createBattle(game.mapIdx, seedBase + game.mapIdx * 7919, game.roster, game.boons);
  game.screen = 'battle';
  clearSelection();
  ui.floats = [];
  ui.particles = [];
  ui.projectiles = [];
  syncVisuals();
  showBanner(`${game.state.mapName} — your phase`);
  const first = living(game.state, 'hero')[0];
  if (first) select(first);
}

function showBanner(text) {
  ui.bannerText = text;
  setTimeout(() => { if (ui.bannerText === text) ui.bannerText = null; }, 2200);
}

function clearSelection() {
  ui.selected = null;
  ui.selectedId = null;
  ui.reach = null;
  ui.targets = [];
  ui.allyTargets = [];
  ui.skillTiles = null;
  ui.mode = 'select';
  ui.path = null;
  ui.forecast = null;
  ui.forecastTarget = null;
}

function select(unit) {
  ui.selected = unit;
  ui.selectedId = unit ? unit.id : null;
  ui.mode = 'select';
  ui.skillTiles = null;
  ui.allyTargets = [];
  ui.forecast = null;
  ui.forecastTarget = null;
  if (unit && unit.side === 'hero' && !unit.acted && game.state.phase === 'player') {
    ui.reach = unit.moved ? null : reachable(game.state, unit);
    ui.targets = attackTargetsFrom(game.state, unit);
  } else {
    ui.reach = null;
    ui.targets = [];
  }
  if (unit) ui.cursor = { x: unit.x, y: unit.y };
}

function refreshSelection() {
  if (ui.selected && ui.selected.alive) select(ui.selected);
  else {
    const next = living(game.state, 'hero').find((u) => !u.acted);
    if (next) select(next);
    else clearSelection();
  }
}

function addFloat(x, y, text, color, size = 22) {
  const [cx, cy] = tileCenter(x, y);
  ui.floats.push({ x: cx, y: cy - 34, text, color, size, born: performance.now() });
}

function burst(x, y, color, n = 16, speed = 2.6) {
  const [cx, cy] = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    ui.particles.push({
      x: cx, y: cy - 8,
      vx: Math.cos(a) * speed * (0.5 + Math.random()),
      vy: Math.sin(a) * speed * (0.5 + Math.random()) - 1.2,
      r: 2 + Math.random() * 3, color, life: 1,
    });
  }
}

async function animateMove(event) {
  const v = ui.visual.get(event.id);
  if (!v) return;
  sfx.move();
  for (let i = 1; i < event.path.length; i++) {
    const [x0, y0] = event.path[i - 1];
    const [x1, y1] = event.path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      v.x = x0 + ((x1 - x0) * s) / steps;
      v.y = y0 + ((y1 - y0) * s) / steps;
      await sleep(16);
    }
  }
  const unit = byId(game.state, event.id);
  if (unit) { v.x = unit.x; v.y = unit.y; }
}

async function animateProjectile(fromUnit, toUnit, color) {
  if (!fromUnit || !toUnit) return;
  const [x0, y0] = tileCenter(fromUnit.x, fromUnit.y);
  const [x1, y1] = tileCenter(toUnit.x, toUnit.y);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const proj = { x: x0, y: y0 - 14, dx: dx / len, dy: dy / len, color };
  ui.projectiles.push(proj);
  const steps = Math.max(6, Math.floor(len / 34));
  for (let s = 1; s <= steps; s++) {
    proj.x = x0 + (dx * s) / steps;
    proj.y = y0 - 14 + (dy * s) / steps - Math.sin((s / steps) * Math.PI) * 26;
    await sleep(15);
  }
  ui.projectiles = ui.projectiles.filter((p) => p !== proj);
}

const RANGED = new Set(['archer', 'bowman', 'mage', 'hexer', 'cleric']);

// Play engine events back as animation and sound, in order.
async function playEvents(events) {
  for (const ev of events) {
    if (ev.type === 'move') {
      await animateMove(ev);
    } else if (ev.type === 'hit') {
      const from = byId(game.state, ev.from);
      const to = byId(game.state, ev.to);
      if (from && RANGED.has(from.kind)) {
        sfx.bow();
        await animateProjectile(from, to, from.kind === 'mage' || from.kind === 'hexer' ? '#ff9d4d' : '#f6ead2');
      } else {
        sfx.swing();
        await sleep(110);
      }
      if (ev.crit) { sfx.crit(); ui.shake = 9; } else sfx.hit();
      burst(ev.x, ev.y, ev.crit ? '#ffd166' : '#e5484d', ev.crit ? 24 : 14);
      addFloat(ev.x, ev.y, ev.crit ? `${ev.dmg}!` : `${ev.dmg}`, ev.crit ? '#ffd166' : '#fff6e8', ev.crit ? 30 : 23);
      await sleep(300);
      ui.shake = 0;
    } else if (ev.type === 'miss') {
      const to = byId(game.state, ev.to);
      sfx.miss();
      if (to) addFloat(to.x, to.y, 'miss', '#cfe3f5', 19);
      await sleep(240);
    } else if (ev.type === 'heal') {
      sfx.heal();
      burst(ev.x, ev.y, '#9be15d', 18, 1.8);
      addFloat(ev.x, ev.y, `+${ev.amount}`, '#9be15d', 24);
      await sleep(320);
    } else if (ev.type === 'guard') {
      burst(ev.x, ev.y, '#7fc7e8', 10, 1.6);
    } else if (ev.type === 'nova') {
      sfx.nova();
      ui.shake = 12;
      burst(ev.x, ev.y, '#ff9d4d', 42, 4.2);
      burst(ev.x, ev.y, '#ffd166', 26, 3);
      await sleep(380);
      ui.shake = 0;
    } else if (ev.type === 'skill') {
      const unit = byId(game.state, ev.id);
      if (unit) addFloat(unit.x, unit.y, '✦', '#e8b4f0', 28);
      if (ev.skill === 'aegis') sfx.guard();
      await sleep(160);
    } else if (ev.type === 'die') {
      sfx.die();
      burst(ev.x, ev.y, '#b8a88f', 26, 3);
      game.stats.kills += 1;
      await sleep(340);
    } else if (ev.type === 'level') {
      const unit = byId(game.state, ev.id);
      sfx.level();
      if (unit) {
        burst(unit.x, unit.y, '#ffd166', 30, 2.4);
        addFloat(unit.x, unit.y, `Lv ${ev.level}!`, '#ffd166', 26);
      }
      await sleep(360);
    }
  }
}

async function doAction(events) {
  ui.busy = true;
  ui.reach = null;
  ui.targets = [];
  ui.allyTargets = [];
  ui.skillTiles = null;
  ui.path = null;
  ui.forecast = null;
  ui.forecastTarget = null;
  await playEvents(events);
  ui.busy = false;
  if (!await maybeEndBattle()) refreshSelection();
}

async function playerMove(unit, dest) {
  const events = applyMove(game.state, unit, dest);
  if (!events) return;
  ui.busy = true;
  ui.reach = null;
  ui.path = null;
  await playEvents(events);
  ui.busy = false;
  select(unit); // now offer attacks from the new tile
}

async function endTurn() {
  if (game.state.phase !== 'player' || ui.busy) return;
  clearSelection();
  endPlayerPhase(game.state);
  game.stats.turns += 1;
  showBanner('Enemy phase');
  sfx.turn();
  ui.busy = true;
  await sleep(520);
  for (const foe of enemyOrder(game.state)) {
    if (game.state.phase !== 'enemy') break;
    if (!foe.alive) continue;
    const events = enemyActivate(game.state, foe);
    await playEvents(events);
    await sleep(140);
  }
  ui.busy = false;
  if (await maybeEndBattle()) return;
  beginPlayerTurn(game.state);
  showBanner(`Turn ${game.state.turn} — your phase`);
  sfx.turn();
  refreshSelection();
}

// Returns true when the battle ended and the screen changed.
async function maybeEndBattle() {
  const state = game.state;
  if (state.phase === 'won') {
    sfx.victory();
    game.roster = snapshotHeroes(state);
    await sleep(650);
    if (game.mapIdx >= 2) {
      game.screen = 'end';
      ui.won = true;
      ui.statsLine = `Campaign won in ${game.stats.turns} turns · ${game.stats.kills} foes felled`;
    } else {
      const rng = makeRng(seedBase + game.mapIdx * 131 + 17);
      const pool = BOONS.filter((b) => !game.boons.includes(b.id));
      game.boonChoices = shuffled(rng, pool).slice(0, 3);
      ui.boonChoices = game.boonChoices;
      ui.sky = state.sky;
      game.screen = 'boons';
    }
    return true;
  }
  if (state.phase === 'lost') {
    sfx.defeat();
    await sleep(650);
    game.screen = 'end';
    ui.won = false;
    ui.statsLine = `Fell on battle ${game.mapIdx + 1} (${state.mapName}) · ${game.stats.kills} foes felled`;
    return true;
  }
  return false;
}

function chooseBoon(id) {
  game.boons.push(id);
  if (id !== 'ember') applyBoonToRoster(game.roster, id);
  game.mapIdx += 1;
  startBattle();
}

function enterSkillMode() {
  const unit = ui.selected;
  if (!unit || !canUseSkill(game.state, unit) || ui.busy) return;
  const targets = skillTargets(game.state, unit);
  if (unit.skill === 'aegis') {
    doAction(applySkill(game.state, unit, unit));
    return;
  }
  if (!targets.units.length && !targets.tiles.length) {
    addFloat(unit.x, unit.y, 'no target', '#f6ead2', 17);
    return;
  }
  ui.mode = 'skill';
  ui.reach = null;
  ui.path = null;
  ui.targets = unit.skill === 'mend' ? [] : targets.units;
  ui.allyTargets = unit.skill === 'mend' ? targets.units : [];
  ui.skillTiles = unit.skill === 'nova' ? targets.tiles : null;
  sfx.select();
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return [
    ((event.clientX - rect.left) / rect.width) * VIEW_W,
    ((event.clientY - rect.top) / rect.height) * VIEW_H,
  ];
}

function tileAt(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (!game.state || x < 0 || y < 0 || x >= game.state.w || y >= game.state.h) return null;
  return { x, y };
}

function updateHover(tile) {
  ui.hover = tile;
  ui.hoverUnit = tile && game.state ? unitAt(game.state, tile.x, tile.y) : null;
  ui.path = null;
  ui.forecast = null;
  ui.forecastTarget = null;
  const sel = ui.selected;
  if (!tile || !sel || ui.busy || game.screen !== 'battle') return;
  if (ui.mode === 'select' && ui.reach) {
    const node = ui.reach.get(`${tile.x},${tile.y}`);
    if (node && node.path.length > 1) ui.path = node.path;
  }
  const target = ui.targets.find((t) => t.x === tile.x && t.y === tile.y);
  if (target && sel.side === 'hero') {
    const mods = ui.mode === 'skill'
      ? (sel.skill === 'piercing' ? { ignoreTerrain: true }
        : sel.skill === 'backstab' ? { dmgBonus: 6, critBonus: 30 } : {})
      : {};
    ui.forecast = forecast(game.state, sel, target, mods);
    ui.forecastTarget = target;
  }
}

function handleButton(id) {
  unlockAudio();
  if (id === 'start' || id === 'restart') { startMusic(); startCampaign(); }
  else if (id === 'howto') { ui.showHelp = true; }
  else if (id === 'closehelp') { ui.showHelp = false; }
  else if (id === 'help') { ui.showHelp = !ui.showHelp; }
  else if (id === 'mute') {
    ui.muted = !ui.muted;
    setMuted(ui.muted);
  } else if (id === 'endturn') endTurn();
  else if (id === 'skill') enterSkillMode();
  else if (id === 'wait' && ui.selected && !ui.busy) {
    doAction(applyWait(game.state, ui.selected));
  } else if (id.startsWith('boon:')) chooseBoon(id.slice(5));
}

function handleTile(tile) {
  if (!tile || ui.busy || game.screen !== 'battle' || game.state.phase !== 'player') return;
  const state = game.state;
  const clicked = unitAt(state, tile.x, tile.y);
  const sel = ui.selected;
  if (ui.mode === 'skill' && sel) {
    if (sel.skill === 'nova') {
      if (ui.skillTiles && ui.skillTiles.some(([x, y]) => x === tile.x && y === tile.y)) {
        ui.mode = 'select';
        doAction(applySkill(state, sel, tile));
      }
      return;
    }
    const pool = sel.skill === 'mend' ? ui.allyTargets : ui.targets;
    const target = pool.find((t) => t.x === tile.x && t.y === tile.y);
    if (target) {
      ui.mode = 'select';
      doAction(applySkill(state, sel, target));
    }
    return;
  }
  if (sel && sel.side === 'hero' && !sel.acted) {
    const target = ui.targets.find((t) => t.x === tile.x && t.y === tile.y);
    if (target) {
      doAction(applyAttack(state, sel, target));
      return;
    }
    if (ui.reach && ui.reach.has(`${tile.x},${tile.y}`) &&
        !(tile.x === sel.x && tile.y === sel.y)) {
      playerMove(sel, tile);
      return;
    }
  }
  if (clicked) {
    sfx.select();
    select(clicked);
  }
}

canvas.addEventListener('pointermove', (event) => {
  const [px, py] = canvasPos(event);
  updateHover(tileAt(px, py));
});

canvas.addEventListener('pointerdown', (event) => {
  unlockAudio();
  const [px, py] = canvasPos(event);
  const hit = buttons.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (hit) { handleButton(hit.id); return; }
  if (ui.showHelp) { ui.showHelp = false; return; }
  handleTile(tileAt(px, py));
});

window.addEventListener('keydown', (event) => {
  unlockAudio();
  const key = event.key.toLowerCase();
  if (key === 'm') { handleButton('mute'); return; }
  if (key === 'h') { ui.showHelp = !ui.showHelp; return; }
  if (game.screen === 'title' && (key === 'enter' || key === ' ')) {
    startMusic(); startCampaign(); return;
  }
  if (game.screen !== 'battle' || ui.busy) return;
  const state = game.state;
  if (key === 'e') { endTurn(); return; }
  if (key === 'escape') {
    if (ui.showHelp) ui.showHelp = false;
    else if (ui.mode === 'skill') select(ui.selected);
    else clearSelection();
    return;
  }
  if (key === 'tab') {
    event.preventDefault();
    const ready = living(state, 'hero').filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.findIndex((u) => ui.selected && u.id === ui.selected.id);
      select(ready[(idx + 1) % ready.length]);
      sfx.select();
    }
    return;
  }
  const dirs = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  if (dirs[key]) {
    event.preventDefault();
    ui.cursor = {
      x: Math.max(0, Math.min(state.w - 1, ui.cursor.x + dirs[key][0])),
      y: Math.max(0, Math.min(state.h - 1, ui.cursor.y + dirs[key][1])),
    };
    updateHover(ui.cursor);
    return;
  }
  if (key === 'enter' || key === ' ') {
    event.preventDefault();
    handleTile(ui.cursor);
  }
});

// Screenshot staging: ?shot=title|battle|forecast|boons stages a real game
// state (no mock art) so the shipped screenshots show the game itself.
function stageShot(name) {
  if (name === 'title') return;
  startCampaign();
  const state = game.state;
  if (name === 'battle' || name === 'forecast') {
    // March the company to the river so both armies share the frame.
    const spots = { knight: [5, 4], archer: [4, 3], mage: [4, 5], cleric: [3, 4], rogue: [6, 3] };
    for (const hero of living(state, 'hero')) {
      const [x, y] = spots[hero.kind];
      hero.x = x; hero.y = y;
    }
    const foeSpots = [[9, 2], [10, 5], [10, 3], [10, 7], [11, 6], [9, 1]];
    living(state, 'foe').forEach((foe, i) => { foe.x = foeSpots[i][0]; foe.y = foeSpots[i][1]; });
    state.turn = 3;
    syncVisuals();
    const knight = living(state, 'hero').find((u) => u.kind === 'knight');
    select(knight);
    if (name === 'forecast') {
      const archer = living(state, 'hero').find((u) => u.kind === 'archer');
      archer.x = 7; archer.y = 3;
      syncVisuals();
      select(archer);
      const target = ui.targets[0];
      if (target) updateHover({ x: target.x, y: target.y });
    }
  } else if (name === 'boons') {
    game.roster = snapshotHeroes(state);
    ui.boonChoices = BOONS.slice(0, 3);
    ui.sky = state.sky;
    game.screen = 'boons';
  }
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  for (const p of ui.particles) {
    p.x += p.vx * (dt / 16);
    p.y += p.vy * (dt / 16);
    p.vy += 0.05 * (dt / 16);
    p.life -= dt / 750;
  }
  ui.particles = ui.particles.filter((p) => p.life > 0);
  ui.floats = ui.floats.filter((f) => now - f.born < 1300);
  if (game.screen === 'title') buttons = drawTitle(ctx, ui, now);
  else if (game.screen === 'battle') {
    buttons = drawBattle(ctx, game.state, ui, now);
    if (ui.showHelp) drawHelp(ctx, buttons);
  } else if (game.screen === 'boons') buttons = drawBoons(ctx, ui, now);
  else if (game.screen === 'end') buttons = drawEnd(ctx, ui, now);
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);
