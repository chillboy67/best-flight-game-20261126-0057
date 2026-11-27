// Drawing only: the flight state and the current screen in, pixels out. A
// chase camera sits behind the plane; the ground is a projected grid of
// coloured quads, the rings are circles in the sky, the plane is drawn as a
// vector sprite, and the cockpit panel carries lit instruments and the HUD.

import { FONT, PALETTE, RING_RADIUS, RUNWAY, VIEW } from './config.js';
import { hudReadout } from './flight.js';
import { distanceToRing, missionBrief, missionName, nextRing, timeBonus, debriefLines } from './missions.js';
import { createRandom } from './random.js';
import { groundColour, terrainHeight } from './terrain.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Distances of the terrain grid rows ahead of the camera, in metres. */
const ROWS = [26, 40, 60, 90, 130, 190, 270, 380, 530, 730, 1000, 1360, 1850, 2500, 3400, 4600];
const COLS = 22;
const PANEL_H = 132;

const CLOUDS = (() => {
  const random = createRandom(20261126);
  const list = [];
  for (let i = 0; i < 16; i += 1) {
    list.push({ x: (random() - 0.5) * 7000, z: (random() - 0.5) * 7000, y: 480 + random() * 160, r: 90 + random() * 160 });
  }
  return list;
})();

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, w: VIEW.width, h: VIEW.height };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(window.innerWidth * ratio);
    const h = Math.round(window.innerHeight * ratio);
    canvas.width = w;
    canvas.height = h;
    view.scale = Math.min(w / VIEW.width, h / VIEW.height);
    view.w = VIEW.width * view.scale;
    view.h = VIEW.height * view.scale;
    view.x = (w - view.w) / 2;
    view.y = (h - view.h) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function lightText(value, x, y, size, color, align, baseline) {
    if (!fonts.has(`l${size}`)) fonts.set(`l${size}`, `${size}px ${FONT}`);
    context.font = fonts.get(`l${size}`);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  /** Camera basis from the plane: forward, right and up, rolled with the bank. */
  function cameraBasis(plane) {
    const cp = Math.cos(plane.pitch);
    const fwd = [Math.sin(plane.heading) * cp, Math.sin(plane.pitch), Math.cos(plane.heading) * cp];
    let right = [Math.cos(plane.heading), 0, -Math.sin(plane.heading)];
    let up = cross(fwd, right);
    const cr = Math.cos(plane.roll);
    const sr = Math.sin(plane.roll);
    const rightR = [right[0] * cr + up[0] * sr, right[1] * cr + up[1] * sr, right[2] * cr + up[2] * sr];
    const upR = [up[0] * cr - right[0] * sr, up[1] * cr - right[1] * sr, up[2] * cr - right[2] * sr];
    right = rightR;
    up = upR;
    return { fwd, right, up };
  }

  function makeProjector(plane) {
    const basis = cameraBasis(plane);
    const cam = [
      plane.x - basis.fwd[0] * 24,
      plane.y + 7 - basis.fwd[1] * 24,
      plane.z - basis.fwd[2] * 24,
    ];
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2 - 20;
    const focal = (VIEW.height / 2) / Math.tan(VIEW.fov / 2);
    const aspect = VIEW.width / VIEW.height;
    function project(x, y, z) {
      const vx = x - cam[0];
      const vy = y - cam[1];
      const vz = z - cam[2];
      const zc = vx * basis.fwd[0] + vy * basis.fwd[1] + vz * basis.fwd[2];
      if (zc < 4) return null;
      const xc = vx * basis.right[0] + vy * basis.right[1] + vz * basis.right[2];
      const yc = vx * basis.up[0] + vy * basis.up[1] + vz * basis.up[2];
      return { x: cx + (xc / zc) * focal * aspect, y: cy - (yc / zc) * focal, d: zc };
    }
    return { project, basis, cam };
  }

  function drawSky(plane, project) {
    const grad = context.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(0.8, PALETTE.skyLow);
    context.fillStyle = grad;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    // The sun hangs low in the east: a far point projected like everything else.
    const sun = project(plane.x + 6000, plane.y + 1500, plane.z + 2500);
    if (sun) {
      const glow = context.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 90);
      glow.addColorStop(0, 'rgba(255,233,168,0.95)');
      glow.addColorStop(0.25, 'rgba(255,233,168,0.45)');
      glow.addColorStop(1, 'rgba(255,233,168,0)');
      context.fillStyle = glow;
      context.fillRect(sun.x - 90, sun.y - 90, 180, 180);
    }
    // Clouds as soft white ellipses at altitude, placed in the world.
    context.fillStyle = PALETTE.cloud;
    for (const cloud of CLOUDS) {
      const p = project(cloud.x, cloud.y, cloud.z);
      if (!p || p.d > 6000) continue;
      const r = Math.max(6, (cloud.r / p.d) * 700);
      context.beginPath();
      context.ellipse(p.x, p.y, r, r * 0.32, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTerrain(plane, project, basis) {
    const tanH = Math.tan(VIEW.fov / 2) * (VIEW.width / VIEW.height);
    const grid = [];
    for (let r = 0; r < ROWS.length; r += 1) {
      const d = ROWS[r];
      const half = d * tanH * 1.3;
      const row = [];
      for (let c = 0; c < COLS; c += 1) {
        const off = -half + (2 * half * c) / (COLS - 1);
        const wx = plane.x + basis.fwd[0] * d + basis.right[0] * off;
        const wz = plane.z + basis.fwd[2] * d + basis.right[2] * off;
        const wy = terrainHeight(wx, wz);
        row.push({ p: project(wx, wy, wz), x: wx, z: wz });
      }
      grid.push(row);
    }
    // Painter's order: far rows first so near ground covers them.
    for (let r = ROWS.length - 2; r >= 0; r -= 1) {
      for (let c = 0; c < COLS - 1; c += 1) {
        const a = grid[r][c];
        const b = grid[r][c + 1];
        const d2 = grid[r + 1][c + 1];
        const e = grid[r + 1][c];
        if (!a.p || !b.p || !d2.p || !e.p) continue;
        const cx = (a.x + b.x + d2.x + e.x) / 4;
        const cz = (a.z + b.z + d2.z + e.z) / 4;
        context.fillStyle = groundColour(cx, cz);
        context.beginPath();
        context.moveTo(a.p.x, a.p.y);
        context.lineTo(b.p.x, b.p.y);
        context.lineTo(d2.p.x, d2.p.y);
        context.lineTo(e.p.x, e.p.y);
        context.closePath();
        context.fill();
      }
    }
    // Runway numbers and threshold bars, drawn as small bright quads on the strip.
    const threshold = project(RUNWAY.x, RUNWAY.height + 0.5, RUNWAY.zMin + 30);
    if (threshold && threshold.d < 3000) {
      text('36', threshold.x, threshold.y, 22, PALETTE.runwayLine, 'center', 'middle');
    }
  }

  function drawRings(state, project) {
    const plane = state.plane;
    for (let i = 0; i < state.mission.rings.length; i += 1) {
      const ring = state.mission.rings[i];
      const dx = ring.x - plane.x;
      const dy = ring.y - plane.y;
      const dz = ring.z - plane.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > 2600 || dist < 30) continue;
      const colour = i < state.ringIndex ? PALETTE.ringDone : i === state.ringIndex ? PALETTE.ringNext : PALETTE.ringFar;
      // The ring faces the plane: its circle lies in the plane through its centre,
      // perpendicular to the line from the plane.
      const n = [dx / dist, dy / dist, dz / dist];
      const ref = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let u = cross(n, ref);
      const ul = Math.hypot(u[0], u[1], u[2]);
      u = [u[0] / ul, u[1] / ul, u[2] / ul];
      const v = cross(n, u);
      const pulse = i === state.ringIndex ? 1 + 0.12 * Math.sin(performance.now() / 180) : 1;
      const radius = RING_RADIUS * pulse;
      context.beginPath();
      let started = false;
      for (let t = 0; t <= 28; t += 1) {
        const a = (t / 28) * Math.PI * 2;
        const px = ring.x + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * radius;
        const py = ring.y + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * radius;
        const pz = ring.z + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * radius;
        const p = project(px, py, pz);
        if (!p) continue;
        if (!started) {
          context.moveTo(p.x, p.y);
          started = true;
        } else context.lineTo(p.x, p.y);
      }
      context.closePath();
      context.lineWidth = i === state.ringIndex ? 7 : 4;
      context.strokeStyle = colour;
      context.globalAlpha = i < state.ringIndex ? 0.45 : i === state.ringIndex ? 0.95 : 0.55;
      context.stroke();
      context.globalAlpha = 1;
      const centre = project(ring.x, ring.y, ring.z);
      if (centre && i === state.ringIndex) {
        text(`${Math.round(dist)}m`, centre.x, centre.y - 8, 20, colour, 'center', 'middle');
      }
    }
  }

  function drawAircraft(plane, cyFraction) {
    const cx = VIEW.width / 2;
    const cy = VIEW.height * cyFraction;
    context.save();
    context.translate(cx, cy);
    context.rotate(-plane.roll * 0.85);
    context.scale(1, 1);
    // Twin turboprop courier, seen from behind and above: wings, fuselage,
    // tailplane, fin, engines with spinning props, wingtip lights.
    context.fillStyle = '#c8ccd2';
    context.beginPath();
    context.moveTo(-168, 26);
    context.lineTo(-26, -14);
    context.lineTo(26, -14);
    context.lineTo(168, 26);
    context.lineTo(150, 44);
    context.lineTo(-150, 44);
    context.closePath();
    context.fill();
    context.fillStyle = '#e8eaed';
    context.beginPath();
    context.moveTo(-13, -128);
    context.quadraticCurveTo(0, -142, 13, -128);
    context.lineTo(20, 52);
    context.quadraticCurveTo(0, 66, -20, 52);
    context.closePath();
    context.fill();
    context.fillStyle = '#e8821e';
    context.fillRect(-19, -58, 38, 10);
    context.fillStyle = '#2f6db3';
    context.beginPath();
    context.moveTo(-62, 44);
    context.lineTo(-14, 30);
    context.lineTo(14, 30);
    context.lineTo(62, 44);
    context.lineTo(54, 56);
    context.lineTo(-54, 56);
    context.closePath();
    context.fill();
    context.fillStyle = '#2f6db3';
    context.beginPath();
    context.moveTo(-15, 58);
    context.lineTo(0, 18);
    context.lineTo(15, 58);
    context.closePath();
    context.fill();
    // Engines and prop blur discs.
    for (const side of [-1, 1]) {
      context.fillStyle = '#3a4048';
      context.beginPath();
      context.arc(side * 82, 8, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(200,205,212,0.35)';
      context.beginPath();
      context.arc(side * 82, 8, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = side < 0 ? '#ff5a4e' : '#39d353';
      context.beginPath();
      context.arc(side * 166, 30, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Cockpit windows, seen from behind the nose.
    context.fillStyle = '#1d2b3a';
    context.beginPath();
    context.ellipse(0, -118, 9, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawHorizon(plane, x, y, radius) {
    context.save();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.clip();
    context.translate(x, y);
    context.rotate(-plane.roll);
    const pitchShift = plane.pitch * radius * 1.4;
    context.fillStyle = '#6fb3e0';
    context.fillRect(-radius, -radius + pitchShift, radius * 2, radius);
    context.fillStyle = '#8a6b42';
    context.fillRect(-radius, pitchShift, radius * 2, radius);
    context.strokeStyle = '#eef1f5';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-radius, pitchShift);
    context.lineTo(radius, pitchShift);
    context.stroke();
    context.restore();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.stroke();
    // Fixed aircraft symbol.
    context.fillStyle = PALETTE.amber;
    context.fillRect(x - 22, y - 2, 16, 4);
    context.fillRect(x + 6, y - 2, 16, 4);
    context.beginPath();
    context.arc(x, y, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawBar(x, y, w, h, fraction, colour, label) {
    context.fillStyle = '#0c0f13';
    context.fillRect(x, y, w, h);
    context.fillStyle = fraction < 0.25 ? PALETTE.red : colour;
    context.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.max(0, Math.min(1, fraction))), h - 4);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, w, h);
    lightText(label, x, y - 6, 14, PALETTE.muted, 'left');
  }

  function drawHud(state, screen) {
    const plane = state.plane;
    const read = hudReadout(plane);
    const top = 18;
    context.textBaseline = 'top';
    // Top-left: altitude. Top-centre: heading. Top-right: speed.
    lightText('ALTITUDE', 24, top, 15, PALETTE.muted, 'left');
    text(`${read.feet} ft`, 24, top + 18, 34, PALETTE.text, 'left', 'top');
    lightText('HEADING', VIEW.width / 2, top, 15, PALETTE.muted, 'center');
    text(`${String(read.degrees).padStart(3, '0')}°`, VIEW.width / 2, top + 18, 34, PALETTE.text, 'center', 'top');
    lightText('AIRSPEED', VIEW.width - 24, top, 15, PALETTE.muted, 'right');
    text(`${read.knots} kt`, VIEW.width - 24, top + 18, 34, PALETTE.text, 'right', 'top');
    // Compass strip under the heading.
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let offset = -3; offset <= 3; offset += 1) {
      const deg = ((read.degrees + offset * 15) % 360 + 360) % 360;
      const label = deg % 45 === 0 ? dirs[Math.round(deg / 45) % 8] : String(deg);
      lightText(label, VIEW.width / 2 + offset * 52, top + 62, 14, offset === 0 ? PALETTE.amber : PALETTE.muted, 'center');
    }
    // Mission line, top-left under the altitude.
    lightText(
      `${state.mission.name}  ·  Rings ${state.ringsHit}/${state.mission.rings.length}  ·  Score ${state.score}`,
      24, top + 96, 16, PALETTE.text, 'left',
    );
    const ring = nextRing(state);
    if (ring && screen === SCREEN_PLAY) {
      lightText(`Next ring ${distanceToRing(state)}m`, 24, top + 120, 16, PALETTE.ringNext, 'left');
    }
    // Warnings, centre screen.
    const ground = terrainHeight(plane.x, plane.z);
    const agl = plane.y - ground;
    if (screen === SCREEN_PLAY && !plane.landed && !plane.crashed) {
      if (agl < 45 && plane.verticalSpeed < -2) {
        text('PULL UP', VIEW.width / 2, 150, 40, PALETTE.red, 'center');
      } else if (plane.speed < 32) {
        text('STALL', VIEW.width / 2, 150, 40, PALETTE.red, 'center');
      }
      if (plane.fuel <= 25) {
        text('FUEL LOW', VIEW.width / 2, 196, 26, PALETTE.amber, 'center');
      }
    }
    if (state.messageTimer > 0 && state.message) {
      text(state.message, VIEW.width / 2, 250, 26, PALETTE.text, 'center');
    }
  }

  function drawPanelInstruments(state) {
    const plane = state.plane;
    const read = hudReadout(plane);
    const y0 = VIEW.height - PANEL_H;
    const grad = context.createLinearGradient(0, y0, 0, VIEW.height);
    grad.addColorStop(0, '#20262e');
    grad.addColorStop(1, '#10141a');
    context.fillStyle = grad;
    context.fillRect(0, y0, VIEW.width, VIEW.height - y0);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, y0, VIEW.width, 3);
    drawHorizon(plane, 92, y0 + 66, 52);
    lightText('ATTITUDE', 92, y0 + 124, 12, PALETTE.muted, 'center');
    // Altimeter and airspeed, digital, lit.
    lightText('ALT', 210, y0 + 14, 14, PALETTE.muted, 'left');
    text(`${read.feet}`, 210, y0 + 32, 30, PALETTE.cyan, 'left', 'top');
    lightText('FT', 302, y0 + 56, 14, PALETTE.muted, 'left');
    lightText('SPD', 380, y0 + 14, 14, PALETTE.muted, 'left');
    text(`${read.knots}`, 380, y0 + 32, 30, PALETTE.cyan, 'left', 'top');
    lightText('KT', 452, y0 + 56, 14, PALETTE.muted, 'left');
    lightText('HDG', 540, y0 + 14, 14, PALETTE.muted, 'left');
    text(`${String(read.degrees).padStart(3, '0')}°`, 540, y0 + 32, 30, PALETTE.cyan, 'left', 'top');
    // Throttle, fuel and damage bars on the right.
    drawBar(700, y0 + 34, 150, 16, plane.throttle, PALETTE.cyan, 'THROTTLE');
    drawBar(700, y0 + 78, 150, 16, plane.fuel / 100, PALETTE.green, 'FUEL');
    drawBar(880, y0 + 34, 150, 16, 1 - plane.damage / 100, PALETTE.green, 'AIRFRAME');
    lightText(plane.gearDown ? 'GEAR DOWN' : 'GEAR UP', 880, y0 + 78, 16, plane.gearDown ? PALETTE.green : PALETTE.muted, 'left');
    lightText('W/S throttle · A/D steer · P pause', 1064, y0 + 100, 12, PALETTE.muted, 'left');
  }

  function drawScreenPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2 - 30;
    context.fillStyle = 'rgba(12,16,20,0.88)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 64, 44, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      lightText(lines[i], VIEW.width / 2, y + 108 + i * 34, 19, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 26, 21, PALETTE.amber, 'center');
  }

  function draw(state, screen, best, missionIndex) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.skyTop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const plane = state.plane;
    const { project, basis } = makeProjector(plane);
    drawSky(plane, project);
    drawTerrain(plane, project, basis);
    drawRings(state, project);
    if (screen === SCREEN_TITLE) {
      drawAircraft(plane, 0.82);
      drawHud(state, screen);
      const lines = [
        missionBrief(missionIndex),
        'Fly the amber rings in order, then land on runway 36.',
        'W/S or ↑/↓ throttle · A/D or ←/→ or mouse to steer · M changes mission',
        `Mission ${missionIndex + 1} of 3: ${missionName(missionIndex)} — press M for another`,
        best > 0 ? `Best score ${best}` : 'Your first sortie — good luck, courier.',
      ];
      drawScreenPanel('SKYLINE COURIER', lines, 'Press Space or click to fly', PALETTE.cyan);
      return;
    }
    drawAircraft(plane, 0.58);
    drawHud(state, screen);
    drawPanelInstruments(state);
    if (screen === SCREEN_PAUSED) {
      drawScreenPanel('Paused', ['The island will wait for you.'], 'Press P to keep flying', PALETTE.cyan);
    } else if (screen === SCREEN_OVER) {
      const landed = plane.landed;
      const total = state.score + timeBonus(state);
      const lines = debriefLines(state);
      drawScreenPanel(
        landed ? 'MISSION COMPLETE' : 'FLIGHT OVER',
        lines,
        landed ? `Score ${total} — press Space to fly again` : 'Press Space to fly again',
        landed ? PALETTE.green : PALETTE.red,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
