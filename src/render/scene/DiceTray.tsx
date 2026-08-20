/**
 * Il vassoio non è decorativo (§11): i dadi con fisica schizzano ovunque, le
 * sponde alzate sono insieme elemento diegetico e necessità fisica.
 */
import { TRAY } from './layout';
import { PALETTE } from '../palette';

function Wall({ position, args }: { position: [number, number, number]; args: [number, number, number] }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial color={PALETTE.woodDark} roughness={0.85} metalness={0.05} />
    </mesh>
  );
}

export default function DiceTray() {
  const halfW = TRAY.w / 2;
  const halfD = TRAY.d / 2;
  const wallT = 0.3;
  const wallH = TRAY.wall;

  return (
    <group position={[TRAY.x, 0, TRAY.z]}>
      {/* fondo di feltro */}
      <mesh position={[0, 0, 0]} receiveShadow>
        <boxGeometry args={[TRAY.w, TRAY.thickness, TRAY.d]} />
        <meshStandardMaterial color={PALETTE.felt} roughness={1} metalness={0} />
      </mesh>
      {/* cornice */}
      <Wall position={[0, wallH / 2, -halfD - wallT / 2]} args={[TRAY.w + wallT * 2, wallH, wallT]} />
      <Wall position={[0, wallH / 2, halfD + wallT / 2]} args={[TRAY.w + wallT * 2, wallH, wallT]} />
      <Wall position={[-halfW - wallT / 2, wallH / 2, 0]} args={[wallT, wallH, TRAY.d]} />
      <Wall position={[halfW + wallT / 2, wallH / 2, 0]} args={[wallT, wallH, TRAY.d]} />
    </group>
  );
}
