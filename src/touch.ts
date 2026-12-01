// Touch controls: a floating joystick (nipplejs) that appears wherever the left thumb lands.
import { create } from 'nipplejs';
import type { Dir } from './game';

/** Below DEAD the stick does nothing. Between DEAD and WALK it only turns the farmer to face a
 *  tile; from WALK on it walks, as a held arrow key does. Both are fractions of a full push. */
export const DEAD = 0.35;
export const WALK = 0.8;

export interface Steer { dir: Dir; walk: boolean }

/**
 * Read the stick as a direction and whether to walk. `degree` is nipplejs's angle: 0 points
 * right and it turns anticlockwise, so 90 is up. `force` is the push, 0 to 1 (or more when the
 * thumb drifts past the rim).
 */
export function readStick(degree: number, force: number): Steer | null {
  if (force < DEAD) return null;
  const a = ((degree % 360) + 360) % 360;
  const dir: Dir = a >= 45 && a < 135 ? 'up' : a >= 135 && a < 225 ? 'left' : a >= 225 && a < 315 ? 'down' : 'right';
  return { dir, walk: force >= WALK };
}

/** Attach the joystick to `zone`. `onSteer` hears every change of the stick, and null on release. */
export function attachStick(zone: HTMLElement, onSteer: (s: Steer | null) => void): ReturnType<typeof create> {
  const stick = create({
    zone,
    mode: 'dynamic',
    size: 110,
    threshold: DEAD,
    color: { front: 'rgba(156,59,42,0.9)', back: 'rgba(239,227,200,0.22)' },
  });
  stick.on('move', e => onSteer(readStick(e.data.angle.degree, e.data.force)));
  stick.on('end', () => onSteer(null));
  return stick;
}
