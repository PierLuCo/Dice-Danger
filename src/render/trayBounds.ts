/** Dove finisce il vassoio. Sta a parte perché lo usano sia la scena sia i test. */
import { PHYSICS } from './physicsConfig';
import { TRAY } from './scene/layout';

/** Il dado è dentro il vassoio, cioè ha tirato davvero. */
export function insideTray(x: number, y: number, z: number): boolean {
  const halfW = TRAY.w / 2 - PHYSICS.die.half * 0.5;
  const halfD = TRAY.d / 2 - PHYSICS.die.half * 0.5;
  return (
    Math.abs(x - TRAY.x) < halfW &&
    Math.abs(z - TRAY.z) < halfD &&
    y < TRAY.thickness / 2 + TRAY.wall
  );
}
