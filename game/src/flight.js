// The flight model: one plane, no drawing and no browser in it. step() advances
// one fixed step from the pilot's controls and returns what happened as bit
// flags, so the caller can react without the model knowing about screens.

import { MISSIONS, PLANE, RING_RADIUS, RUNWAY, SCORES } from './config.js';
import { isRunway, runwayOffset, terrainHeight } from './terrain.js';

export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASHED = 4;
export const EVENT_FUEL_LOW = 8;
export const EVENT_STALL = 16;

function clamp(value, low, high) {
  return value < low ? low : value > high ? value : value;
}

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function createFlight(missionIndex) {
  const mission = MISSIONS[missionIndex % MISSIONS.length];
  const plane = {
    x: mission.start.x,
    y: mission.start.y,
    z: mission.start.z,
    heading: mission.start.heading,
    pitch: 0,
    roll: 0,
    speed: mission.start.speed,
    throttle: 0.62,
    fuel: mission.fuel,
    damage: 0,
    verticalSpeed: 0,
    gearDown: false,
    landed: false,
    crashed: false,
  };
  const state = {
    mission,
    missionIndex: missionIndex % MISSIONS.length,
    plane,
    ringIndex: 0,
    score: 0,
    elapsed: 0,
    ringsHit: 0,
    fuelWarned: false,
    stallWarned: false,
    landingQuality: 0,
    message: '',
    messageTimer: 0,
  };

  function reset() {
    const m = state.mission;
    plane.x = m.start.x;
    plane.y = m.start.y;
    plane.z = m.start.z;
    plane.heading = m.start.heading;
    plane.pitch = 0;
    plane.roll = 0;
    plane.speed = m.start.speed;
    plane.throttle = 0.62;
    plane.fuel = m.fuel;
    plane.damage = 0;
    plane.verticalSpeed = 0;
    plane.gearDown = false;
    plane.landed = false;
    plane.crashed = false;
    state.ringIndex = 0;
    state.score = 0;
    state.elapsed = 0;
    state.ringsHit = 0;
    state.fuelWarned = false;
    state.stallWarned = false;
    state.landingQuality = 0;
    state.message = mission.name;
    state.messageTimer = 3;
  }

  function setMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  /**
   * One fixed step. controls: { bank (-1..1), pitch (-1..1), throttle (-1..1 change) }.
   * Bank steers, pitch climbs and dives, throttle sets target speed. Returns event flags.
   */
  function step(dt, controls) {
    if (plane.landed || plane.crashed) return 0;
    let events = 0;
    state.elapsed += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    plane.throttle = clamp(plane.throttle + controls.throttle * dt * 0.9, 0, 1);
    if (plane.fuel <= 0) plane.throttle = 0;

    // Speed chases the throttle's target; drag grows with the square of speed.
    const targetSpeed = plane.throttle * PLANE.maxSpeed;
    const accel = (targetSpeed - plane.speed) * 0.55 - PLANE.drag * plane.speed * 0.08;
    plane.speed = clamp(plane.speed + accel * dt * 2.2, 0, PLANE.maxSpeed);

    // Bank toward the stick, then turn at a rate the bank earns.
    const bankTarget = controls.bank * PLANE.maxBank;
    plane.roll += clamp(bankTarget - plane.roll, -PLANE.bankRate * dt, PLANE.bankRate * dt);
    const turnRate = (9.8 * Math.tan(plane.roll)) / Math.max(plane.speed, 20);
    plane.heading = wrapAngle(plane.heading + turnRate * dt);

    // Pitch toward the stick; a slow plane answers weakly and sinks (stall).
    const stalled = plane.speed < PLANE.stallSpeed;
    if (stalled && !state.stallWarned) {
      state.stallWarned = true;
      events |= EVENT_STALL;
      setMessage('STALL — throttle up, nose down', 2.5);
    } else if (!stalled) {
      state.stallWarned = false;
    }
    const pitchTarget = stalled
      ? Math.min(controls.pitch * PLANE.pitchUp, -0.05)
      : controls.pitch > 0
        ? controls.pitch * PLANE.pitchUp
        : controls.pitch * -PLANE.pitchDown;
    plane.pitch += clamp(pitchTarget - plane.pitch, -PLANE.pitchRate * dt, PLANE.pitchRate * dt);

    const forwardX = Math.sin(plane.heading);
    const forwardZ = Math.cos(plane.heading);
    plane.x += forwardX * plane.speed * Math.cos(plane.pitch) * dt;
    plane.z += forwardZ * plane.speed * Math.cos(plane.pitch) * dt;
    plane.verticalSpeed = plane.speed * Math.sin(plane.pitch) - (stalled ? 9 : 0);
    plane.y += plane.verticalSpeed * dt;

    // Fuel burns with throttle; warn once at a quarter tank.
    plane.fuel = Math.max(0, plane.fuel - plane.throttle * PLANE.fuelBurn * dt);
    if (plane.fuel <= 25 && !state.fuelWarned) {
      state.fuelWarned = true;
      events |= EVENT_FUEL_LOW;
      setMessage('FUEL LOW — head for the runway', 3);
    }

    // Rings: pass within the radius of the next ring's centre.
    const ring = mission.rings[state.ringIndex];
    if (ring) {
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      const dz = plane.z - ring.z;
      if (dx * dx + dy * dy + dz * dz < RING_RADIUS * RING_RADIUS) {
        state.ringIndex += 1;
        state.ringsHit += 1;
        state.score += SCORES.ring;
        events |= EVENT_RING;
        setMessage(
          state.ringIndex >= mission.rings.length
            ? 'All rings! Land on runway 36'
            : `Ring ${state.ringIndex}/${mission.rings.length} — +${SCORES.ring}`,
          2.5,
        );
      }
    }

    // Gear comes down automatically on final approach, low and slow over the field.
    const nearRunway = Math.abs(plane.z) < 1100 && Math.abs(plane.x) < 220;
    plane.gearDown = nearRunway && plane.y < 220 && plane.speed < 70;

    // Ground: a gentle touchdown on the runway is a landing; anything else is a crash.
    const ground = terrainHeight(plane.x, plane.z);
    if (plane.y <= ground + 2) {
      plane.y = ground + 2;
      const onRunway = isRunway(plane.x, plane.z);
      const aligned = Math.abs(wrapAngle(plane.heading)) < 0.35 || Math.abs(wrapAngle(plane.heading - Math.PI)) < 0.35;
      const gentle = plane.verticalSpeed > -PLANE.crashVs && plane.speed < PLANE.gearSpeed;
      if (onRunway && aligned && gentle && state.ringIndex >= mission.rings.length) {
        plane.landed = true;
        plane.speed = Math.max(0, plane.speed - 30 * dt);
        const centre = Math.max(0, 1 - runwayOffset(plane.x) / RUNWAY.halfWidth);
        state.landingQuality = centre;
        state.score += SCORES.landing + Math.round(SCORES.centreBonus * centre);
        events |= EVENT_LANDED;
        setMessage('TOUCHDOWN — mission complete', 4);
      } else if (onRunway && aligned && gentle) {
        // Touched down early: a bounce back up is kinder than a crash.
        plane.y = ground + 6;
        plane.pitch = 0.12;
        plane.speed *= 0.92;
        setMessage('Touch-and-go — rings still to fly', 2.5);
      } else {
        plane.crashed = true;
        plane.damage = 100;
        events |= EVENT_CRASHED;
        setMessage(plane.fuel <= 0 ? 'Out of fuel — ditched' : 'Crashed into the terrain', 4);
      }
    }

    // Flying far off the map turns the plane back toward the field.
    if (Math.abs(plane.x) > 2600 || Math.abs(plane.z) > 2600) {
      plane.heading = wrapAngle(Math.atan2(-plane.x, -plane.z));
      setMessage('Turning back to the airfield', 2);
    }
    return events;
  }

  reset();
  return { state, plane, mission, reset, step };
}

/** Knots, feet and a compass heading for the HUD, from the model's metres. */
export function hudReadout(plane) {
  const knots = Math.round(plane.speed * 1.94);
  const feet = Math.round(plane.y * 3.28);
  let degrees = Math.round(((plane.heading * 180) / Math.PI) % 360);
  if (degrees < 0) degrees += 360;
  return { knots, feet, degrees };
}
