/** I collider del vassoio: le stesse misure del mondo che ha registrato i lanci. */
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { PHYSICS } from '../physicsConfig';
import { useTuning } from '../../store/tuningStore';
import { TRAY } from './layout';

export default function PhysicsTray() {
  const t = PHYSICS.tray.wallThickness;
  const halfW = TRAY.w / 2;
  const halfD = TRAY.d / 2;
  const wallH = TRAY.wall;
  const restitution = useTuning((s) => s.trayRestitution);
  const friction = useTuning((s) => s.trayFriction);
  // Nessun gruppo di collisione: i dadi si urtano fra loro, come sul tavolo.
  const common = { restitution, friction };

  return (
    <RigidBody type="fixed" colliders={false}>
      {/* il piano del tavolo: rete di sicurezza per chi scavalca le sponde */}
      <CuboidCollider args={[30, 0.15, 30]} position={[0, -0.3, 0]} {...common} />
      <CuboidCollider args={[halfW, TRAY.thickness / 2, halfD]} position={[TRAY.x, 0, TRAY.z]} {...common} />
      <CuboidCollider args={[halfW + t, wallH, t / 2]} position={[TRAY.x, wallH / 2, TRAY.z - halfD - t / 2]} {...common} />
      <CuboidCollider args={[halfW + t, wallH, t / 2]} position={[TRAY.x, wallH / 2, TRAY.z + halfD + t / 2]} {...common} />
      <CuboidCollider args={[t / 2, wallH, halfD]} position={[TRAY.x - halfW - t / 2, wallH / 2, TRAY.z]} {...common} />
      <CuboidCollider args={[t / 2, wallH, halfD]} position={[TRAY.x + halfW + t / 2, wallH / 2, TRAY.z]} {...common} />
    </RigidBody>
  );
}
