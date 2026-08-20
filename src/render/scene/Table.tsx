/**
 * Il tavolo (§11): visto in 3/4 dall'alto, camera **fissa** — mai orbit.
 * Miniatura dell'eroe da una parte, miniature nemiche dall'altra, vassoio di
 * feltro al centro, sacchetto accanto alla scheda.
 *
 * Il 3D non sa nulla di gioco (regola 9): riceve `faceIndex` e li mostra.
 */
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, SoftShadows } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import type { Ctx } from '../../core/types';
import { HEROES } from '../../core/heroes';
import { useGame } from '../../store/gameStore';
import { useTuning } from '../../store/tuningStore';
import { PALETTE } from '../palette';
import { PHYSICS } from '../physicsConfig';
import { prepareThrow } from '../throwLibrary';
import DiceTray from './DiceTray';
import PhysicsTray from './PhysicsTray';
import PhysicsDie from './PhysicsDie';
import Miniature from './Miniature';
import Die from './Die';
import IntentBubble from '../ui/IntentBubble';
import { BAG_SPOT, CAMERA, HERO_SPOT, TABLE, enemySpot, hash01, traySlot } from './layout';

function Lights() {
  const ambient = useTuning((s) => s.ambient);
  const key = useTuning((s) => s.keyLight);
  const fill = useTuning((s) => s.fillLight);
  return (
    <>
      <ambientLight intensity={ambient} color="#f0e6d2" />
      <hemisphereLight args={['#fff4de', '#3a2b1e', 0.5]} />
      <directionalLight
        position={[6, 12, 6]}
        intensity={key}
        color="#ffe9c4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
      <pointLight position={[-6, 4, 4]} intensity={fill} color="#ffb85c" distance={18} decay={2} />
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
  const spent = st.hand.filter((r) => r.assigned).slice(-6);
  const hero = HEROES[ctx.loadout.heroId];

  /**
   * La chiave del tiro: cambia quando cambia il set di facce in mano. È il
   * segnale che fa ripartire il lancio.
   */
  const handSignature = hand.map((r) => `${r.uid}:${r.faceIndex}`).join(',');
  const rollKey = useMemo(() => `${st.turn}|${handSignature}`, [st.turn, handSignature, rev]);

  /**
   * Il lancio di ogni dado è pescato in modo stabile dalla sua identità: due
   * render dello stesso tiro danno lo stesso volo, e la corsia evita che i
   * dadi si accavallino (§11 — la fisica recita, non decide).
   */
  const specs = useMemo(
    () => hand.map((r, i) => prepareThrow(hash01(`${rollKey}|${r.uid}`), i % PHYSICS.lanes, r.faceIndex)),
    [rollKey],
  );

  const gravityY = useTuning((s) => s.gravityY);
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const settled = settledKey === rollKey;
  const mode: 'physics' | 'rest' | 'drop' = fastDice ? 'drop' : settled ? 'rest' : 'physics';

  useEffect(() => {
    if (fastDice) return;
    setSettledKey(null);
    const worst = Math.max(320, ...specs.map((s) => s.ms)) + 220;
    const id = setTimeout(() => setSettledKey(rollKey), worst);
    return () => clearTimeout(id);
  }, [rollKey, fastDice]);

  /** Click = snap immediato al risultato, sempre disponibile (§11). */
  const snap = () => setSettledKey(rollKey);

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

      {/*
        ── i dadi in mano ──
        <Physics> resta montato per tutto il combattimento: sospende mentre
        carica il WASM di Rapier, e se stesse dentro il Suspense della scena
        farebbe sparire tavolo e miniature a ogni tiro. Qui ha il suo, e i dadi
        entrano ed escono senza toccarlo.
      */}
      <Suspense fallback={null}>
        <Physics
          gravity={[0, gravityY, 0]}
          timeStep={PHYSICS.timeStep}
          colliders={false}
          updatePriority={-50}
        >
          <PhysicsTray />
          {mode === 'physics' && hand.map((r, i) => {
            const die = ctx.die(r.dieId);
            if (!die) return null;
            return (
              <PhysicsDie
                key={`${rollKey}|${r.uid}`}
                uid={r.uid}
                faces={die.faces}
                faceIndex={r.faceIndex}
                throwSpec={specs[i]}
                tint={die.tint}
                selected={r.uid === selectedUid}
                locked={r.locked}
                onClick={snap}
              />
            );
          })}
        </Physics>
      </Suspense>

      {mode !== 'physics' && hand.map((r, i) => {
        const die = ctx.die(r.dieId);
        if (!die) return null;
        const spec = specs[i];
        return (
          <Die
            key={r.uid}
            uid={r.uid}
            faces={die.faces}
            faceIndex={r.faceIndex}
            position={mode === 'rest' ? spec.land : traySlot(i, hand.length)}
            restQuaternion={mode === 'rest' ? spec.restRotation : undefined}
            mode={mode}
            tint={die.tint}
            selected={r.uid === selectedUid}
            locked={r.locked}
            rollKey={0}
            onClick={() => clickDie(r.uid)}
          />
        );
      })}

      {/* Un piano invisibile sopra il vassoio: durante il volo, un click qualunque posa i dadi. */}
      {mode === 'physics' && (
        <mesh position={[0, 2.2, 0.7]} rotation={[-Math.PI / 2, 0, 0]} onClick={snap}>
          <planeGeometry args={[26, 22]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}

      {/* i dadi già spesi restano nel vassoio, spenti: si vede quanto hai giocato */}
      {spent.map((r, i) => {
        const die = ctx.die(r.dieId);
        if (!die) return null;
        const [x, y, z] = traySlot(i, Math.max(6, spent.length));
        return (
          <Die
            key={`spent-${r.uid}`}
            uid={r.uid}
            faces={die.faces}
            faceIndex={r.faceIndex}
            position={[x * 0.92, y - 0.2, z + 2.6]}
            mode="rest"
            tint={die.tint}
            dimmed
            rollKey={0}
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
