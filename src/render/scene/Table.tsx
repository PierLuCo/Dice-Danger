/**
 * Il tavolo (§11): visto in 3/4 dall'alto, camera **fissa** — mai orbit.
 * Miniatura dell'eroe da una parte, miniature nemiche dall'altra, vassoio di
 * feltro al centro, sacchetto accanto alla scheda.
 */
import { Suspense, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, SoftShadows } from '@react-three/drei';
import type { Ctx } from '../../core/types';
import { effectiveFace } from '../../core/resolve';
import { HEROES } from '../../core/heroes';
import { useGame } from '../../store/gameStore';
import { PALETTE } from '../palette';
import DiceTray from './DiceTray';
import Miniature from './Miniature';
import Die from './Die';
import IntentBubble from '../ui/IntentBubble';
import { BAG_SPOT, CAMERA, HERO_SPOT, TABLE, enemySpot, traySlot } from './layout';

function Lights() {
  return (
    <>
      <ambientLight intensity={0.55} color="#f0e6d2" />
      <hemisphereLight args={['#fff4de', '#3a2b1e', 0.5]} />
      <directionalLight
        position={[6, 12, 6]}
        intensity={1.5}
        color="#ffe9c4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
      <pointLight position={[-6, 4, 4]} intensity={22} color="#ffb85c" distance={18} decay={2} />
    </>
  );
}

function TableTop() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.15, 0]} receiveShadow>
      <planeGeometry args={[TABLE.w, TABLE.d]} />
      <meshStandardMaterial color={PALETTE.wood} roughness={0.95} metalness={0} />
    </mesh>
  );
}

/** Il sacchetto si vede gonfiare run dopo run (§11). */
function Bag({ count }: { count: number }) {
  const scale = 0.75 + Math.min(1.1, count / 18);
  return (
    <group position={BAG_SPOT}>
      <mesh position={[0, 0.42 * scale, 0]} castShadow scale={[scale, scale, scale]}>
        <sphereGeometry args={[0.52, 16, 12]} />
        <meshStandardMaterial color="#6d5233" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.86 * scale, 0]} castShadow scale={[scale, scale, scale]}>
        <cylinderGeometry args={[0.2, 0.3, 0.28, 12]} />
        <meshStandardMaterial color="#5a4128" roughness={0.95} />
      </mesh>
      <Html position={[0, 1.5 * scale, 0]} center distanceFactor={11} zIndexRange={[10, 0]}>
        <div className="pointer-events-none whitespace-nowrap rounded bg-ink/80 px-1.5 font-hud text-[11px] text-bone/90">
          🎒 {count}
        </div>
      </Html>
    </group>
  );
}

function Scene({ ctx }: { ctx: Ctx }) {
  const selectedUid = useGame((s) => s.selectedUid);
  const clickDie = useGame((s) => s.clickDie);
  const clickTarget = useGame((s) => s.clickTarget);
  const fastDice = useGame((s) => s.fastDice);
  const rev = useGame((s) => s.rev);

  const st = ctx.state;
  const hand = st.hand.filter((r) => !r.assigned);
  const hero = HEROES[ctx.loadout.heroId];

  // La chiave del tiro cambia quando cambia il set di facce in mano: è il
  // segnale che fa ripartire la caduta dei dadi.
  const rollKey = useMemo(
    () => st.turn * 1000 + hand.reduce((s, r) => s + r.faceIndex * 7 + r.uid.length, 0),
    [st.turn, hand.map((r) => `${r.uid}:${r.faceIndex}`).join(','), rev],
  );

  return (
    <>
      <Lights />
      <TableTop />
      <DiceTray />
      <Bag count={st.bag.length} />

      <Miniature position={HERO_SPOT} color="#c9b18a" scale={1.15} hurtKey={st.hero.hp} facing={0.3} />
      <Html position={[HERO_SPOT[0], 1.9, HERO_SPOT[2]]} center distanceFactor={11} zIndexRange={[10, 0]}>
        <div className="pointer-events-none whitespace-nowrap rounded bg-ink/80 px-1.5 font-hud text-[11px] text-bone/90">
          {hero?.glyph} {st.hero.hp}/{st.hero.maxHp}
          {st.hero.shield > 0 && <span className="text-frost"> 🛡{st.hero.shield}</span>}
        </div>
      </Html>

      {st.enemies.map((e, i) => {
        const spot = enemySpot(i, st.enemies.length);
        return (
          <group key={e.id}>
            <group
              onClick={(ev) => { ev.stopPropagation(); clickTarget(e.id); }}
              onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
              onPointerOut={() => { document.body.style.cursor = 'default'; }}
            >
              <Miniature
                position={spot}
                color={e.alive ? PALETTE.pewter : '#4a4a46'}
                scale={e.maxHp > 30 ? 1.5 : 1}
                dead={!e.alive}
                hurtKey={e.hp}
                facing={Math.PI}
              />
            </group>
            {e.alive && (
              <Html position={[spot[0], e.maxHp > 30 ? 3.0 : 2.2, spot[2]]} center distanceFactor={10} zIndexRange={[20, 0]}>
                <IntentBubble enemy={e} depth={st.omenDepth} />
              </Html>
            )}
          </group>
        );
      })}

      {hand.map((r, i) => {
        const die = ctx.die(r.dieId);
        if (!die) return null;
        return (
          <Die
            key={r.uid}
            uid={r.uid}
            faces={die.faces}
            faceIndex={r.faceIndex}
            position={traySlot(i, hand.length)}
            tint={die.tint}
            selected={r.uid === selectedUid}
            locked={r.locked}
            rollKey={rollKey}
            fast={fastDice}
            onClick={() => clickDie(r.uid)}
          />
        );
      })}

      {/* i dadi già spesi restano nel vassoio, spenti: si vede quanto hai giocato */}
      {st.hand.filter((r) => r.assigned).slice(-6).map((r, i, arr) => {
        const die = ctx.die(r.dieId);
        if (!die) return null;
        const [x, y, z] = traySlot(i, Math.max(6, arr.length));
        return (
          <Die
            key={`spent-${r.uid}`}
            uid={r.uid}
            faces={die.faces}
            faceIndex={effectiveFace(ctx, r) === die.faces[r.faceIndex] ? r.faceIndex : r.faceIndex}
            position={[x * 0.95, y - 0.18, z + 2.35]}
            tint={die.tint}
            dimmed
            rollKey={0}
            fast
          />
        );
      })}
    </>
  );
}

export default function Table({ ctx }: { ctx: Ctx }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: CAMERA.position, fov: CAMERA.fov }}
      onCreated={({ camera }) => camera.lookAt(...CAMERA.target)}
      gl={{ antialias: true }}
    >
      <color attach="background" args={['#241a12']} />
      <fog attach="fog" args={['#241a12', 18, 34]} />
      <SoftShadows size={18} samples={8} focus={0.7} />
      <Suspense fallback={null}>
        <Scene ctx={ctx} />
      </Suspense>
    </Canvas>
  );
}
