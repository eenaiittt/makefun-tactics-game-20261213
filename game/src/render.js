// Canvas renderer for Ember Banner. Pure drawing: it reads the engine
// state plus a `ui` object from main.js (selection, highlights, floating
// text, particles, visual unit positions) and returns the clickable
// button rectangles it drew, so input handling stays in main.js.

import { TILE, BOARD_X, BOARD_Y, VIEW_W, VIEW_H, SKILL_INFO } from './config.js';
import { terrainAt, turnOrder, living } from './engine.js';

export const tileToPx = (x, y) => [BOARD_X + x * TILE, BOARD_Y + y * TILE];
export const tileCenter = (x, y) => [BOARD_X + x * TILE + TILE / 2, BOARD_Y + y * TILE + TILE / 2];

const INK = '#2b2118';
const PAPER = '#f6ead2';
const GOLD = '#e8b34b';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Deterministic per-tile jitter so terrain decoration never shimmers
// between frames.
function hash2(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const ch = state.grid[y][x];
      const [px, py] = tileToPx(x, y);
      const checker = (x + y) % 2 === 0;
      // Base meadow with a warm checker so the grid reads at a glance.
      ctx.fillStyle = checker ? '#a8bf7a' : '#9ab56e';
      ctx.fillRect(px, py, TILE, TILE);
      // Grass flecks.
      ctx.strokeStyle = 'rgba(90,120,55,0.5)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const gx = px + 8 + hash2(x, y, i) * (TILE - 16);
        const gy = py + 10 + hash2(x, y, i + 9) * (TILE - 18);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 2, gy - 6);
        ctx.stroke();
      }
      if (ch === 'F') drawForest(ctx, px, py, x, y);
      else if (ch === 'H') drawHill(ctx, px, py, x, y);
      else if (ch === '~') drawRiver(ctx, px, py, x, y, time);
      else if (ch === '=') drawBridge(ctx, px, py, time);
      else if (ch === '#') drawRuin(ctx, px, py, x, y);
      else if (ch === '*') drawBannerTile(ctx, px, py, time);
    }
  }
  // Board frame.
  ctx.strokeStyle = '#5a4028';
  ctx.lineWidth = 4;
  ctx.strokeRect(BOARD_X - 2, BOARD_Y - 2, state.w * TILE + 4, state.h * TILE + 4);
}

function drawForest(ctx, px, py, x, y) {
  ctx.fillStyle = 'rgba(52,84,44,0.35)';
  ctx.fillRect(px, py, TILE, TILE);
  for (let i = 0; i < 3; i++) {
    const cx = px + 16 + hash2(x, y, i + 20) * 32;
    const cy = py + 20 + hash2(x, y, i + 30) * 28;
    const r = 11 + hash2(x, y, i + 40) * 5;
    ctx.fillStyle = '#5a4028';
    ctx.fillRect(cx - 2, cy + r - 4, 4, 8);
    ctx.fillStyle = i === 1 ? '#3f6b3a' : '#4c7a44';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r - 6);
    ctx.lineTo(cx - r, cy + r - 2);
    ctx.lineTo(cx + r, cy + r - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r - 6);
    ctx.lineTo(cx - r * 0.45, cy + r - 2);
    ctx.lineTo(cx, cy + r - 2);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHill(ctx, px, py, x, y) {
  ctx.fillStyle = 'rgba(196,164,110,0.55)';
  ctx.beginPath();
  ctx.ellipse(px + 32, py + 42, 28, 16, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,186,132,0.8)';
  ctx.beginPath();
  ctx.ellipse(px + 32, py + 34, 19, 11, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,92,52,0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const sx = px + 14 + hash2(x, y, i + 50) * 36;
    ctx.beginPath();
    ctx.moveTo(sx, py + 48);
    ctx.lineTo(sx + 7, py + 42);
    ctx.stroke();
  }
}

function drawRiver(ctx, px, py, x, y, time) {
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, '#5b8e7d');
  grad.addColorStop(1, '#3f6f8f');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(230,245,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    const wy = py + 16 + i * 26 + Math.sin(time / 700 + x + i) * 2;
    ctx.beginPath();
    ctx.moveTo(px + 6, wy);
    ctx.quadraticCurveTo(px + 20, wy - 5, px + 34, wy);
    ctx.quadraticCurveTo(px + 48, wy + 5, px + TILE - 6, wy);
    ctx.stroke();
  }
}

function drawBridge(ctx, px, py, time) {
  drawRiver(ctx, px, py, 0, 0, time);
  ctx.fillStyle = '#8a6844';
  ctx.fillRect(px, py + 12, TILE, TILE - 24);
  ctx.strokeStyle = 'rgba(70,48,28,0.8)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(px + i * 16, py + 12);
    ctx.lineTo(px + i * 16, py + TILE - 12);
    ctx.stroke();
  }
  ctx.fillStyle = '#6e5236';
  ctx.fillRect(px, py + 8, TILE, 5);
  ctx.fillRect(px, py + TILE - 13, TILE, 5);
}

function drawRuin(ctx, px, py, x, y) {
  ctx.fillStyle = '#8d8577';
  ctx.fillRect(px + 4, py + 10, TILE - 8, TILE - 16);
  ctx.fillStyle = '#a39a89';
  ctx.fillRect(px + 4, py + 10, TILE - 8, 10);
  ctx.strokeStyle = 'rgba(60,54,44,0.7)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 4, py + 10, TILE - 8, TILE - 16);
  ctx.beginPath();
  ctx.moveTo(px + 10 + hash2(x, y, 60) * 20, py + 14);
  ctx.lineTo(px + 22 + hash2(x, y, 61) * 20, py + TILE - 12);
  ctx.stroke();
  ctx.fillStyle = 'rgba(90,120,55,0.6)';
  ctx.fillRect(px + 8, py + TILE - 14, 16, 5);
}

function drawBannerTile(ctx, px, py, time) {
  ctx.fillStyle = 'rgba(232,179,75,0.28)';
  ctx.fillRect(px, py, TILE, TILE);
  const cx = px + TILE / 2;
  ctx.strokeStyle = '#5a4028';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, py + 8);
  ctx.lineTo(cx, py + TILE - 6);
  ctx.stroke();
  const wave = Math.sin(time / 350) * 3;
  ctx.fillStyle = '#c6452c';
  ctx.beginPath();
  ctx.moveTo(cx, py + 9);
  ctx.quadraticCurveTo(cx + 14, py + 12 + wave, cx + 24, py + 17 + wave);
  ctx.quadraticCurveTo(cx + 13, py + 22 + wave, cx, py + 27);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx + 8, py + 17 + wave * 0.6, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawHighlights(ctx, state, ui, time) {
  if (ui.reach) {
    for (const node of ui.reach.values()) {
      const [px, py] = tileToPx(node.x, node.y);
      ctx.fillStyle = 'rgba(70,130,220,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,200,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  if (ui.skillTiles) {
    for (const [x, y] of ui.skillTiles) {
      const [px, py] = tileToPx(x, y);
      ctx.fillStyle = 'rgba(190,90,220,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  for (const target of ui.targets || []) {
    const [px, py] = tileToPx(target.x, target.y);
    const pulse = 0.55 + Math.sin(time / 180) * 0.25;
    ctx.fillStyle = `rgba(220,60,50,${pulse * 0.45})`;
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = '#e5484d';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
  for (const target of ui.allyTargets || []) {
    const [px, py] = tileToPx(target.x, target.y);
    ctx.strokeStyle = '#57ab5a';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,200,0.95)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ui.path.forEach(([x, y], i) => {
      const [cx, cy] = tileCenter(x, y);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (ui.hover) {
    const [px, py] = tileToPx(ui.hover.x, ui.hover.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
  }
  if (ui.cursor) {
    const [px, py] = tileToPx(ui.cursor.x, ui.cursor.y);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    const c = 13;
    for (const [cx, cy, dx, dy] of [
      [px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1],
      [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }
}

// One little soldier: cloak, head, and a weapon that says what they do.
function drawUnit(ctx, unit, vx, vy, time, ui) {
  const [cx, cy] = tileCenter(vx, vy);
  const bob = unit.alive ? Math.sin(time / 420 + unit.id * 1.7) * 1.6 : 0;
  const spent = unit.side === 'hero' && unit.acted && ui.phase === 'player';
  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  // Shadow and side ring.
  ctx.fillStyle = 'rgba(30,25,15,0.30)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 21, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? '#2f6fb2' : '#c0392b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 20, 19, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (ui.selectedId === unit.id) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 23 + Math.sin(time / 160) * 2, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const top = cy - 20 + bob;
  // Cloak body.
  ctx.fillStyle = unit.cloak;
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy + 20);
  ctx.quadraticCurveTo(cx - 15, top + 12, cx - 7, top + 6);
  ctx.lineTo(cx + 7, top + 6);
  ctx.quadraticCurveTo(cx + 15, top + 12, cx + 13, cy + 20);
  ctx.closePath();
  ctx.fill();
  // Sash in the unit colour.
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy + 16);
  ctx.lineTo(cx + 9, top + 12);
  ctx.lineTo(cx + 12, top + 17);
  ctx.lineTo(cx - 6, cy + 20);
  ctx.closePath();
  ctx.fill();
  // Head and helm/hood.
  ctx.fillStyle = '#eec39a';
  ctx.beginPath();
  ctx.arc(cx, top, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = unit.kind === 'knight' || unit.kind === 'warlord' || unit.kind === 'brute'
    ? '#9aa3ad' : unit.cloak;
  ctx.beginPath();
  ctx.arc(cx, top - 1.5, 9, Math.PI, 0);
  ctx.fill();
  if (unit.boss) {
    ctx.strokeStyle = '#d64541';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 9, top - 6);
    ctx.quadraticCurveTo(cx - 16, top - 14, cx - 12, top - 20);
    ctx.moveTo(cx + 9, top - 6);
    ctx.quadraticCurveTo(cx + 16, top - 14, cx + 12, top - 20);
    ctx.stroke();
  }
  drawWeapon(ctx, unit, cx, cy, top);
  ctx.restore();
  // HP bar and guard pip, always full opacity.
  const w = 40;
  ctx.fillStyle = 'rgba(20,16,10,0.75)';
  ctx.fillRect(cx - w / 2 - 1, cy - 36 + bob, w + 2, 7);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57ab5a' : frac > 0.25 ? '#e8b34b' : '#e5484d';
  ctx.fillRect(cx - w / 2, cy - 35 + bob, w * frac, 5);
  if (unit.guard > 0) {
    ctx.fillStyle = '#7fc7e8';
    ctx.beginPath();
    ctx.arc(cx + 24, cy - 32 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'S', cx + 24, cy - 31 + bob, 8, '#173a4d', 'center', '700');
  }
  if (unit.side === 'hero' && unit.cd > 0) {
    text(ctx, `cd ${unit.cd}`, cx - 26, cy - 31 + bob, 10, '#fff', 'center', '700');
  }
}

function drawWeapon(ctx, unit, cx, cy, top) {
  ctx.lineCap = 'round';
  const handX = cx + 13;
  const handY = cy + 2;
  switch (unit.kind) {
    case 'knight':
    case 'warlord': {
      ctx.strokeStyle = '#d7dde3';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + 13, top - 8);
      ctx.stroke();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(handX - 3, handY - 4);
      ctx.lineTo(handX + 5, handY + 3);
      ctx.stroke();
      // Shield.
      ctx.fillStyle = unit.side === 'hero' ? '#2f6fb2' : '#7a1f1f';
      ctx.beginPath();
      ctx.moveTo(cx - 19, cy - 6);
      ctx.lineTo(cx - 7, cy - 6);
      ctx.lineTo(cx - 7, cy + 8);
      ctx.quadraticCurveTo(cx - 13, cy + 16, cx - 19, cy + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(cx - 13, cy + 1, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'archer':
    case 'bowman': {
      ctx.strokeStyle = '#6e5236';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(handX + 2, cy - 4, 15, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(handX + 2 + 15 * Math.cos(-1.15), cy - 4 + 15 * Math.sin(-1.15));
      ctx.lineTo(handX + 2 + 15 * Math.cos(1.15), cy - 4 + 15 * Math.sin(1.15));
      ctx.stroke();
      break;
    }
    case 'mage':
    case 'hexer': {
      ctx.strokeStyle = '#5a4028';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(handX, cy + 16);
      ctx.lineTo(handX + 4, top - 12);
      ctx.stroke();
      ctx.fillStyle = unit.kind === 'mage' ? '#ff9d4d' : '#c77dbb';
      ctx.beginPath();
      ctx.arc(handX + 4, top - 15, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,220,160,0.85)';
      ctx.beginPath();
      ctx.arc(handX + 4, top - 15, 2.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cleric': {
      ctx.strokeStyle = '#8a6844';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(handX, cy + 16);
      ctx.lineTo(handX + 2, top - 10);
      ctx.stroke();
      ctx.fillStyle = '#f6ead2';
      ctx.beginPath();
      ctx.arc(handX + 2, top - 13, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c9a227';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(handX - 2, top - 13);
      ctx.lineTo(handX + 6, top - 13);
      ctx.moveTo(handX + 2, top - 17);
      ctx.lineTo(handX + 2, top - 9);
      ctx.stroke();
      break;
    }
    case 'rogue': {
      ctx.strokeStyle = '#d7dde3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + 10, handY - 9);
      ctx.moveTo(cx - 13, handY + 3);
      ctx.lineTo(cx - 21, handY - 5);
      ctx.stroke();
      break;
    }
    case 'spearman': {
      ctx.strokeStyle = '#8a6844';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(handX - 4, cy + 18);
      ctx.lineTo(handX + 10, top - 16);
      ctx.stroke();
      ctx.fillStyle = '#d7dde3';
      ctx.beginPath();
      ctx.moveTo(handX + 10, top - 16);
      ctx.lineTo(handX + 6, top - 6);
      ctx.lineTo(handX + 14, top - 8);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'brute': {
      ctx.strokeStyle = '#5a4028';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(handX, handY + 6);
      ctx.lineTo(handX + 8, top - 6);
      ctx.stroke();
      ctx.fillStyle = '#7d7466';
      ctx.beginPath();
      ctx.arc(handX + 10, top - 10, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

function button(ctx, buttons, id, x, y, w, h, label, opts = {}) {
  const disabled = !!opts.disabled;
  ctx.fillStyle = disabled ? 'rgba(120,105,85,0.55)' : opts.primary ? '#c6452c' : '#fff8ea';
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = disabled ? 'rgba(90,74,52,0.5)' : '#5a4028';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16,
    disabled ? 'rgba(70,58,42,0.6)' : opts.primary ? '#fff6e8' : INK, 'center', '700');
  if (!disabled) buttons.push({ id, x, y, w, h });
}

function drawHeader(ctx, state, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, BOARD_Y);
  grad.addColorStop(0, state.sky[1]);
  grad.addColorStop(1, state.sky[0]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, BOARD_Y - 8);
  text(ctx, 'EMBER BANNER', 24, 30, 30, '#fff6e8', 'left', '800');
  text(ctx, `${state.mapName} · Battle ${state.mapIdx + 1} of 3`, 24, 58, 16, 'rgba(255,246,232,0.92)');
  const phaseLabel = state.phase === 'player' ? 'Your phase'
    : state.phase === 'enemy' ? 'Enemy phase' : state.phase === 'won' ? 'Victory' : 'Defeat';
  text(ctx, `Turn ${state.turn} — ${phaseLabel}`, BOARD_X + state.w * TILE, 32, 22, '#fff6e8', 'right', '800');
  const foes = living(state, 'foe').length;
  const heroes = living(state, 'hero').length;
  text(ctx, `Heroes ${heroes} · Foes ${foes}`, BOARD_X + state.w * TILE, 58, 15, 'rgba(255,246,232,0.92)', 'right');
  if (ui.bannerText) {
    ctx.fillStyle = 'rgba(43,33,24,0.72)';
    rr(ctx, VIEW_W / 2 - 230, 14, 460, 44, 10);
    ctx.fill();
    text(ctx, ui.bannerText, VIEW_W / 2, 37, 22, GOLD, 'center', '800');
  }
}

function drawSidebar(ctx, state, ui, buttons) {
  const x = BOARD_X + state.w * TILE + 20;
  const w = VIEW_W - x - 20;
  ctx.fillStyle = PAPER;
  rr(ctx, x, BOARD_Y, w, state.h * TILE, 12);
  ctx.fill();
  ctx.strokeStyle = '#5a4028';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  let y = BOARD_Y + 22;
  text(ctx, 'Turn order', x + 16, y, 17, INK, 'left', '800');
  y += 16;
  // Initiative strip: fastest first, spent heroes dimmed.
  const order = turnOrder(state).slice(0, 14);
  order.forEach((u, i) => {
    const cx = x + 24 + (i % 7) * 38;
    const cy = y + 16 + Math.floor(i / 7) * 40;
    ctx.save();
    if (u.side === 'hero' && u.acted && state.phase === 'player') ctx.globalAlpha = 0.35;
    ctx.fillStyle = u.cloak;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? '#2f6fb2' : '#c0392b';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    text(ctx, u.name.replace(/^Ser /, '')[0], cx, cy + 1, 15, '#fff6e8', 'center', '800');
    ctx.restore();
  });
  y += 92;
  const sel = ui.selected;
  const hoverUnit = ui.hoverUnit;
  const focus = hoverUnit || sel;
  if (focus) {
    const t = terrainAt(state, focus.x, focus.y);
    text(ctx, focus.name, x + 16, y, 20, INK, 'left', '800');
    y += 22;
    text(ctx, focus.side === 'hero' ? `${focus.title} · Lv ${focus.level}` : focus.title, x + 16, y, 13.5, '#6b5638');
    y += 24;
    // HP bar with numbers.
    ctx.fillStyle = 'rgba(43,33,24,0.85)';
    rr(ctx, x + 16, y - 8, w - 32, 17, 5);
    ctx.fill();
    const frac = Math.max(0, focus.hp / focus.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#57ab5a' : frac > 0.25 ? '#e8b34b' : '#e5484d';
    if (frac > 0) { rr(ctx, x + 17, y - 7, (w - 34) * frac, 15, 4); ctx.fill(); }
    text(ctx, `HP ${focus.hp} / ${focus.maxHp}`, x + w / 2, y + 1, 13, '#fff6e8', 'center', '700');
    y += 26;
    const range = focus.range[0] === focus.range[1] ? `${focus.range[0]}` : `${focus.range[0]}–${focus.range[1]}`;
    text(ctx, `Atk ${focus.atk}   Def ${focus.def}${focus.guard ? ` (+${focus.guard})` : ''}   Move ${focus.move}`, x + 16, y, 15);
    y += 21;
    text(ctx, `Range ${range}   Hit ${focus.hit}   Crit ${focus.crit}   Spd ${focus.spd}`, x + 16, y, 15);
    y += 21;
    if (t) text(ctx, `On ${t.name}${t.def ? ` (+${t.def} def, +${t.avoid} avoid)` : ''}`, x + 16, y, 13.5, '#6b5638');
    y += 24;
    if (focus.side === 'hero' && focus.skill) {
      const info = SKILL_INFO[focus.skill];
      text(ctx, `${info.name}${focus.cd > 0 ? ` (ready in ${focus.cd})` : ''}`, x + 16, y, 15, '#7a2d6b', 'left', '800');
      y += 19;
      wrapText(ctx, info.text, x + 16, y, w - 32, 13, '#6b5638');
      y += 34;
    }
  } else {
    wrapText(ctx, 'Select a hero (blue ring) to move and strike. Red rings are foes. Forest and hills give cover; the old banner heals heroes beside it.', x + 16, y, w - 32, 14.5, '#6b5638');
    y += 78;
  }
  if (ui.forecast && ui.forecastTarget && sel) {
    const f = ui.forecast;
    ctx.fillStyle = 'rgba(198,69,44,0.12)';
    rr(ctx, x + 12, y - 12, w - 24, f.counter ? 78 : 56, 8);
    ctx.fill();
    text(ctx, `${sel.name} → ${ui.forecastTarget.name}`, x + 16, y, 15, '#8a2d1c', 'left', '800');
    y += 21;
    text(ctx, `Damage ${f.dmg}${f.lethal ? ' (lethal!)' : ''} · Hit ${f.hit}% · Crit ${f.crit}%${f.flank ? ' · flanked' : ''}`, x + 16, y, 14.5);
    y += 21;
    if (f.counter) {
      text(ctx, `Counter: ${f.counter.dmg} dmg · ${f.counter.hit}% hit`, x + 16, y, 14.5, '#8a2d1c');
      y += 21;
    }
    y += 8;
  }
  // Action buttons for the selected hero.
  const by = BOARD_Y + state.h * TILE - 142;
  const canAct = sel && sel.side === 'hero' && !sel.acted && state.phase === 'player' && !ui.busy;
  const skillReady = canAct && sel.cd === 0;
  button(ctx, buttons, 'skill', x + 16, by, (w - 44) / 2, 42,
    sel && sel.skill ? SKILL_INFO[sel.skill].name : 'Skill', { disabled: !skillReady, size: 14.5 });
  button(ctx, buttons, 'wait', x + 28 + (w - 44) / 2, by, (w - 44) / 2, 42, 'Wait', { disabled: !canAct });
  button(ctx, buttons, 'endturn', x + 16, by + 52, w - 32, 46, 'End Turn  (E)',
    { primary: true, disabled: state.phase !== 'player' || ui.busy });
  button(ctx, buttons, 'help', x + 16, by + 106, (w - 44) / 2, 30, 'Help (H)', { size: 13.5 });
  button(ctx, buttons, 'mute', x + 28 + (w - 44) / 2, by + 106, (w - 44) / 2, 30,
    ui.muted ? 'Sound: off' : 'Sound: on', { size: 13.5 });
  return { x, w };
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px Georgia, 'Times New Roman', serif`;
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, ly, size, color);
      line = word;
      ly += size + 5;
    } else line = trial;
  }
  if (line) text(ctx, line, x, ly, size, color);
  return ly;
}

function drawLog(ctx, state) {
  const y = BOARD_Y + state.h * TILE + 14;
  ctx.fillStyle = 'rgba(43,33,24,0.88)';
  rr(ctx, BOARD_X, y, VIEW_W - BOARD_X * 2, VIEW_H - y - 12, 10);
  ctx.fill();
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    text(ctx, line, BOARD_X + 16, y + 18 + i * 19, 14.5,
      i === lines.length - 1 ? '#f6ead2' : 'rgba(246,234,210,0.62)');
  });
}

function drawFx(ctx, ui, time) {
  for (const p of ui.particles || []) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of ui.floats || []) {
    const age = (time - f.born) / 1000;
    const alpha = Math.max(0, 1 - age / 1.25);
    ctx.globalAlpha = alpha;
    text(ctx, f.text, f.x, f.y - age * 44, f.size || 22, f.color, 'center', '800');
  }
  ctx.globalAlpha = 1;
  for (const proj of ui.projectiles || []) {
    ctx.strokeStyle = proj.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(proj.x - proj.dx * 14, proj.y - proj.dy * 14);
    ctx.lineTo(proj.x, proj.y);
    ctx.stroke();
    ctx.fillStyle = proj.color;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Full battle frame. Returns clickable buttons.
export function drawBattle(ctx, state, ui, time) {
  const buttons = [];
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHeader(ctx, state, ui);
  ctx.save();
  if (ui.shake > 0) {
    ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  }
  drawTerrain(ctx, state, time);
  drawHighlights(ctx, state, ui, time);
  const sorted = state.units.filter((u) => u.alive).slice()
    .sort((a, b) => (ui.visual.get(a.id)?.y ?? a.y) - (ui.visual.get(b.id)?.y ?? b.y));
  for (const unit of sorted) {
    const v = ui.visual.get(unit.id) || unit;
    drawUnit(ctx, unit, v.x, v.y, time, { ...ui, phase: state.phase });
  }
  drawFx(ctx, ui, time);
  ctx.restore();
  drawSidebar(ctx, state, ui, buttons);
  drawLog(ctx, state);
  if (ui.mode === 'skill' && ui.selected) {
    ctx.fillStyle = 'rgba(74,25,66,0.85)';
    rr(ctx, BOARD_X + 150, BOARD_Y + 10, 470, 38, 9);
    ctx.fill();
    text(ctx, `${SKILL_INFO[ui.selected.skill].name}: choose a target (Esc to cancel)`,
      BOARD_X + 385, BOARD_Y + 30, 16, '#f6ead2', 'center', '700');
  }
  return buttons;
}

function backdrop(ctx, sky, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, sky[1]);
  grad.addColorStop(0.62, sky[0]);
  grad.addColorStop(1, '#4a5d3a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Low sun and drifting embers.
  ctx.fillStyle = 'rgba(255,224,160,0.9)';
  ctx.beginPath();
  ctx.arc(VIEW_W * 0.78, 150, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,200,120,0.35)';
  ctx.beginPath();
  ctx.arc(VIEW_W * 0.78, 150, 84, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    const ex = (hash2(i, 7) * VIEW_W + time / (26 + i)) % VIEW_W;
    const ey = VIEW_H - ((hash2(i, 13) * VIEW_H + time / (34 + i * 2)) % VIEW_H);
    ctx.fillStyle = `rgba(255,${150 + Math.floor(hash2(i, 3) * 70)},80,${0.35 + hash2(i, 5) * 0.4})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.6 + hash2(i, 9) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hill silhouettes.
  ctx.fillStyle = 'rgba(60,52,64,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.quadraticCurveTo(300, 400, 620, 510);
  ctx.quadraticCurveTo(940, 610, VIEW_W, 470);
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.lineTo(0, VIEW_H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(43,54,38,0.9)';
  ctx.beginPath();
  ctx.moveTo(0, 610);
  ctx.quadraticCurveTo(420, 520, 820, 600);
  ctx.quadraticCurveTo(1080, 650, VIEW_W, 590);
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.lineTo(0, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

function bigBanner(ctx, cx, cy, time) {
  ctx.strokeStyle = '#3a2a1c';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 120);
  ctx.lineTo(cx, cy + 150);
  ctx.stroke();
  const wave = Math.sin(time / 420) * 7;
  ctx.fillStyle = '#c6452c';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 118);
  ctx.quadraticCurveTo(cx + 92, cy - 104 + wave, cx + 168, cy - 66 + wave);
  ctx.quadraticCurveTo(cx + 92, cy - 38 + wave, cx, cy - 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx + 58, cy - 70 + wave * 0.6, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c6452c';
  ctx.beginPath();
  ctx.arc(cx + 58, cy - 70 + wave * 0.6, 9, 0, Math.PI * 2);
  ctx.fill();
}

export function drawTitle(ctx, ui, time) {
  const buttons = [];
  backdrop(ctx, ['#f7d9a8', '#b8523a'], time);
  bigBanner(ctx, 250, 330, time);
  text(ctx, 'EMBER BANNER', 700, 196, 76, '#fff6e8', 'center', '800');
  text(ctx, 'A turn-based tactics campaign in three battles', 700, 248, 23, 'rgba(255,246,232,0.94)', 'center');
  wrapText(ctx,
    'Lead five heroes across river, ford and keep. Mind the terrain, flank your foes, guard your cleric, and raise the banner where it fell.',
    470, 296, 460, 17, 'rgba(255,246,232,0.92)');
  button(ctx, buttons, 'start', 560, 392, 280, 60, 'Begin the Campaign', { primary: true, size: 20 });
  button(ctx, buttons, 'howto', 560, 466, 280, 48, 'How to Play', { size: 17 });
  text(ctx, 'Mouse or keyboard · Tab cycles heroes · E ends turn · M mutes',
    700, 556, 15, 'rgba(255,246,232,0.85)', 'center');
  if (ui.showHelp) drawHelp(ctx, buttons);
  return buttons;
}

export function drawHelp(ctx, buttons) {
  ctx.fillStyle = 'rgba(24,18,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 290;
  const y = 92;
  const w = 700;
  const h = 536;
  ctx.fillStyle = PAPER;
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#5a4028';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, 'How to Play', x + w / 2, y + 40, 30, INK, 'center', '800');
  const lines = [
    'Each turn, every hero may move (blue tiles) and then attack, use a',
    'skill, or wait — in any order you like. Press End Turn (E) and the',
    'enemy answers. Rout every foe to win the battle; if all five heroes',
    'fall, the campaign ends. Win all three battles to raise the banner.',
    '',
    'Terrain matters: forest gives +2 defence and +20 avoid but costs 2',
    'movement; hills give +1 defence and +1 range to archers and mages;',
    'rivers and ruins cannot be crossed. Heroes beside the old banner',
    'heal 4 HP at the start of your turn.',
    '',
    'Hover a foe to see the forecast: damage, hit, crit and the counter',
    'you would take. Attacking a flanked foe (an ally beside it) adds',
    '+10 hit, and Pell\'s Backstab needs a flank. Skills recharge over',
    'turns; Mira\'s Mend keeps the company standing.',
    '',
    'Between battles, choose one boon for the whole company. Heroes keep',
    'their levels and wounds — the fallen are carried home at half HP.',
    '',
    'Keys: arrows move the cursor, Enter selects, Tab cycles heroes,',
    'Esc cancels, E ends the turn, H help, M mute.',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 44, y + 86 + i * 21.5, 15.5, '#4a3a28'));
  button(ctx, buttons, 'closehelp', x + w / 2 - 90, y + h - 58, 180, 42, 'Close', { primary: true });
}

export function drawBoons(ctx, ui, time) {
  const buttons = [];
  backdrop(ctx, ui.sky || ['#f7d9a8', '#c65d3b'], time);
  text(ctx, 'Victory — the banner stands', VIEW_W / 2, 118, 44, '#fff6e8', 'center', '800');
  text(ctx, 'The company rests by the fire. Choose one boon before the next battle.',
    VIEW_W / 2, 164, 19, 'rgba(255,246,232,0.94)', 'center');
  ui.boonChoices.forEach((boon, i) => {
    const x = 170 + i * 330;
    const y = 230;
    const w = 290;
    const h = 300;
    ctx.fillStyle = PAPER;
    rr(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#5a4028';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#c6452c';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 62, 30, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, ['✦', '◆', '▲'][i], x + w / 2, y + 64, 30, GOLD, 'center', '800');
    text(ctx, boon.name, x + w / 2, y + 128, 23, INK, 'center', '800');
    wrapText(ctx, boon.text, x + 28, y + 166, w - 56, 16, '#6b5638');
    button(ctx, buttons, `boon:${boon.id}`, x + 45, y + h - 66, w - 90, 44, 'Choose', { primary: true });
  });
  return buttons;
}

export function drawEnd(ctx, ui, time) {
  const buttons = [];
  backdrop(ctx, ui.won ? ['#f7d9a8', '#7a9b4e'] : ['#5a4a6b', '#2d2438'], time);
  if (ui.won) bigBanner(ctx, VIEW_W / 2 - 84, 320, time);
  text(ctx, ui.won ? 'THE BANNER RISES' : 'THE BANNER FALLS',
    VIEW_W / 2, 210, 58, '#fff6e8', 'center', '800');
  wrapText(ctx, ui.won
    ? 'Vaskar\'s ash war is over. Five heroes, one ember, and a standard flying again over Bannerfall Keep.'
    : 'The ember gutters out on the field. Rest, rethink the terrain, and march again — the banner waits.',
  VIEW_W / 2 - 300, 268, 600, 18, 'rgba(255,246,232,0.94)');
  text(ctx, ui.statsLine || '', VIEW_W / 2, 356, 19, GOLD, 'center', '700');
  button(ctx, buttons, 'restart', VIEW_W / 2 - 140, 412, 280, 58,
    ui.won ? 'Play Again' : 'Try Again', { primary: true, size: 20 });
  return buttons;
}
