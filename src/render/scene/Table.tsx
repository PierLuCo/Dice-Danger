/**
 * Il tavolo (§11): visto in 3/4 dall'alto, camera **fissa** — mai orbit.
 * Miniatura dell'eroe da una parte, miniature nemiche dall'altra, vassoio di
 * feltro al centro, sacchetto accanto alla scheda.
 *
 * Qui il 3D non si limita più a mostrare: **è il vassoio che decide il tiro**.
 * I dadi cadono liberi, e quando si posano la scena riporta al core la faccia
 * uscita. Continua a non conoscere nessuna regola — riporta un fatto fisico, e
 * cosa quel fatto significhi lo stabilisce `src/core`.
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html, SoftShadows } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { Vector3, type Group } from 'three';
import type { Ctx, FaceIndex } from '../../core/types';
import { HERO_ID } from '../../core/types';
import { HEROES } from '../../core/heroes';
import { legalTargets } from '../../core/combat';
import { useGame } from '../../store/gameStore';
import { useTuning } from '../../store/tuningStore';
import { PALETTE } from '../palette';
import { PLASTIC, enemyMini, heroMini } from './silhouettes';
import Effects from '../fx/Effects';
import CameraShake from '../fx/cameraShake';
import { PHYSICS } from '../physicsConfig';
import { rollThrow, type FreeThrow } from '../freeThrow';
import DiceTray from './DiceTray';
import PhysicsTray from './PhysicsTray';
import PhysicsDie from './PhysicsDie';
import Miniature from './Miniature';
import Die from './Die';
import IntentBubble from '../ui/IntentBubble';
import { BAG_SPOT, CAMERA, HERO_SPOT, TABLE, enemySpot, traySlot } from './layout';

/** Quota a cui vola il dado mentre lo trascini. */
const DRAG_Y = 2.0;
/** Quanto vicino al bersaglio deve arrivare il dado per agganciarlo. */
const SNAP_RADIUS = 2.2;
/** Durata del volo verso il bersaglio. */
const FLIGHT_SECONDS = 0.42;

interface Resting {
  p: [number, number, number];
  q: [number, number, number, number];
}

function Lights() {
  const ambient = useTuning((s) => s.ambient);
  const key = useTuning((s) => s.keyLight);
  const fill = useTuning((s) => s.fillLight);
  return (
    <>
      <ambientLight intensity={ambient} color="#f0e6d2" />
      <hemisphereLight args={['#fff4de', '#3a2b1e', 0.5]} />
      <directionalLight
        position={[6, 14, 6]}
        intensity={key}
        color="#ffe9c4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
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

/** Il dado che vola addosso al bersaglio: l'assegnazione si chiude all'arrivo. */
function FlyingDie({ ctx }: { ctx: Ctx }) {
  const flight = useGame((s) => s.flight);
  const commitFlight = useGame((s) => s.commitFlight);
  const group = useRef<Group>(null);
  const t = useRef(0);
  const spinAxis = useRef(new Vector3(0.4, 1, 0.2).normalize());

  const target = useMemo(() => {
    if (!flight) return null;
    if (flight.targetId === HERO_ID) return new Vector3(...HERO_SPOT).setY(1.0);
    const i = ctx.state.enemies.findIndex((e) => e.id === flight.targetId);
    if (i < 0) return null;
    const spot = enemySpot(i, ctx.state.enemies.length);
    return new Vector3(spot[0], 1.0, spot[2]);
  }, [flight?.targetId, ctx]);

  useEffect(() => { t.current = 0; }, [flight?.uid]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g || !flight || !target) return;
    t.current = Math.min(FLIGHT_SECONDS, t.current + dt);
    const p = t.current / FLIGHT_SECONDS;
    const ease = p * p * (3 - 2 * p);

    const from = new Vector3(...flight.from);
    g.position.lerpVectors(from, target, ease);
    // arco: il dado non scivola, viene tirato
    g.position.y += Math.sin(Math.PI * ease) * 1.9;
    g.rotateOnAxis(spinAxis.current, dt * 14);
    const scale = 1 + Math.sin(Math.PI * ease) * 0.25;
    g.scale.setScalar(scale);

    if (p >= 1) commitFlight();
  });

  if (!flight || !target) return null;
  const die = ctx.die(flight.dieId);
  const rolled = ctx.state.hand.find((r) => r.uid === flight.uid);
  if (!die || !rolled) return null;

  return (
    <group ref={group} position={flight.from}>
      <Die
        uid={`${flight.uid}-fly`}
        faces={die.faces}
        faceIndex={rolled.faceIndex}
        position={[0, 0, 0]}
        mode="rest"
        tint={die.tint}
        selected
        interactive={false}
        rollKey={0}
      />
    </group>
  );
}

/**
 * Il piano che segue il dado trascinato, e i rilevatori sui bersagli.
 *
 * Il piano sta **a filo del tavolo**, non alla quota a cui vola il dado: così
 * il raggio del puntatore incontra prima i bersagli e solo dopo il piano, e
 * l'aggancio è geometria esatta invece di una distanza misurata fra due quote
 * diverse. Il dado si disegna poi in alto, sopra il punto puntato.
 */
function DragSurface({ ctx }: { ctx: Ctx }) {
  const dragUid = useGame((s) => s.dragUid);
  const dropDrag = useGame((s) => s.dropDrag);
  const setDragTarget = useGame((s) => s.setDragTarget);
  const moveDrag = useGame((s) => s.moveDrag);
  const pendingOpts = useGame((s) => s.pendingOpts);
  const pos = useRef<[number, number, number]>([0, DRAG_Y, 0]);

  const allowed = useMemo(
    () => (dragUid ? legalTargets(ctx, dragUid, pendingOpts) : []),
    [dragUid, ctx, pendingOpts],
  );

  const spots = useMemo(() => {
    if (!dragUid) return [];
    const out: { id: string; p: [number, number, number] }[] = [];
    if (allowed.includes(HERO_ID)) out.push({ id: HERO_ID, p: HERO_SPOT });
    ctx.state.enemies.forEach((e, i) => {
      if (!allowed.includes(e.id)) return;
      out.push({ id: e.id, p: enemySpot(i, ctx.state.enemies.length) });
    });
    return out;
  }, [dragUid, allowed, ctx]);

  if (!dragUid) return null;

  const track = (e: ThreeEvent<PointerEvent>) => {
    pos.current = [e.point.x, DRAG_Y, e.point.z];
    moveDrag(pos.current);
  };

  return (
    <>
      {/* i rilevatori: cilindri invisibili sopra ogni bersaglio lecito */}
      {spots.map(({ id, p }) => (
        <mesh
          key={`catch-${id}`}
          position={[p[0], 1.1, p[2]]}
          onPointerMove={(e) => { e.stopPropagation(); track(e); setDragTarget(id); }}
          onPointerOver={(e) => { e.stopPropagation(); setDragTarget(id); }}
          onPointerUp={(e) => { e.stopPropagation(); setDragTarget(id); dropDrag(pos.current); }}
        >
          <cylinderGeometry args={[SNAP_RADIUS * 0.55, SNAP_RADIUS * 0.55, 2.6, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}

      {/* il tavolo: fuori dai bersagli il dado segue il puntatore e basta */}
      <mesh
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={(e) => { track(e); setDragTarget(null); }}
        onPointerUp={() => dropDrag(pos.current)}
      >
        <planeGeometry args={[80, 80]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  );
}

/** Il dado sotto il dito mentre lo trascini. */
function DraggedDie({ ctx }: { ctx: Ctx }) {
  const dragUid = useGame((s) => s.dragUid);
  const dragTargetId = useGame((s) => s.dragTargetId);
  const group = useRef<Group>(null);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const p = useGame.getState().dragPoint;
    g.position.set(p[0], p[1] + (dragTargetId ? 0.5 : 0), p[2]);
    g.rotation.y += 0.02;
  });

  if (!dragUid) return null;
  const rolled = ctx.state.hand.find((r) => r.uid === dragUid);
  const die = rolled ? ctx.die(rolled.dieId) : undefined;
  if (!rolled || !die) return null;

  return (
    <group ref={group} position={[0, DRAG_Y, 0]} scale={dragTargetId ? 1.05 : 0.9}>
      <Die
        uid={`${dragUid}-drag`}
        faces={die.faces}
        faceIndex={rolled.faceIndex}
        position={[0, 0, 0]}
        mode="rest"
        tint={die.tint}
        selected
        interactive={false}
        rollKey={0}
      />
    </group>
  );
}

/**
 * Mentre trascini, il tavolo dice dove il dado può andare: un anello sotto ogni
 * bersaglio lecito, acceso su quello agganciato. Senza, un dado che non può
 * colpire nessuno sembra semplicemente rotto.
 */
function TargetRings({ ctx }: { ctx: Ctx }) {
  const dragUid = useGame((s) => s.dragUid);
  const dragTargetId = useGame((s) => s.dragTargetId);
  const pendingOpts = useGame((s) => s.pendingOpts);
  if (!dragUid) return null;

  const allowed = legalTargets(ctx, dragUid, pendingOpts);
  if (allowed.length === 0) return null;

  const spots: { id: string; p: [number, number, number] }[] = [];
  if (allowed.includes(HERO_ID)) spots.push({ id: HERO_ID, p: HERO_SPOT });
  ctx.state.enemies.forEach((e, i) => {
    if (!allowed.includes(e.id)) return;
    spots.push({ id: e.id, p: enemySpot(i, ctx.state.enemies.length) });
  });

  return (
    <>
      {spots.map(({ id, p }) => {
        if (id === dragTargetId) return null; // quello agganciato lo accende la miniatura
        return (
          <mesh key={id} position={[p[0], 0.06, p[2]]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.62, 0.76, 32]} />
            <meshBasicMaterial color="#e6d7b8" transparent opacity={0.32} />
          </mesh>
        );
      })}
    </>
  );
}

function Scene({ ctx }: { ctx: Ctx }) {
  const selectedUid = useGame((s) => s.selectedUid);
  const dragUid = useGame((s) => s.dragUid);
  const dragTargetId = useGame((s) => s.dragTargetId);
  const flight = useGame((s) => s.flight);
  const clickDie = useGame((s) => s.clickDie);
  const clickTarget = useGame((s) => s.clickTarget);
  const beginDrag = useGame((s) => s.beginDrag);
  const landDie = useGame((s) => s.landDie);
  const gravityY = useTuning((s) => s.gravityY);
  const rev = useGame((s) => s.rev);

  const st = ctx.state;
  const hand = st.hand.filter((r) => !r.assigned);
  const spent = st.hand.filter((r) => r.assigned).slice(-6);
  const hero = HEROES[ctx.loadout.heroId];
  const rolling = st.phase === 'rolling';

  /**
   * Un identificatore per il lancio in corso: cambia quando dei dadi tornano
   * per aria, così i corpi rigidi si rimontano con condizioni iniziali nuove.
   */
  const pendingCount = hand.filter((r) => r.pending).length;
  const [throwId, setThrowId] = useState(0);
  const prevPending = useRef(0);
  const resting = useRef(new Map<string, Resting>());

  useEffect(() => {
    if (pendingCount > 0 && prevPending.current === 0) {
      setThrowId((n) => n + 1);
      resting.current.clear();
    }
    prevPending.current = pendingCount;
  }, [pendingCount]);

  const specs = useRef(new Map<string, FreeThrow>());
  const specFor = (uid: string, slot: number, total: number): FreeThrow => {
    const key = `${throwId}|${uid}`;
    let spec = specs.current.get(key);
    if (!spec) {
      spec = rollThrow(Math.random, slot, total);
      specs.current.set(key, spec);
    }
    return spec;
  };

  const onLanded = (uid: string) =>
    (faceIndex: FaceIndex, p: [number, number, number], q: [number, number, number, number]) => {
      resting.current.set(uid, { p, q });
      landDie(uid, faceIndex);
    };

  void rev;

  return (
    <>
      <Lights />
      <TableTop />
      <DiceTray />
      <Bag count={st.bag.length} />

      <Miniature
        position={HERO_SPOT}
        {...heroMini(ctx.loadout.heroId)}
        modelKey={ctx.loadout.heroId}
        side="hero"
        color={PLASTIC.hero}
        accent={PLASTIC.metal}
        scale={1.3 * heroMini(ctx.loadout.heroId).bulk}
        hurtKey={st.hero.hp}
        facing={0.35}
        aimed={dragTargetId === HERO_ID}
      />
      <Html position={[HERO_SPOT[0], 1.9, HERO_SPOT[2]]} center distanceFactor={11} zIndexRange={[10, 0]}>
        <div
          className={`pointer-events-none whitespace-nowrap rounded px-1.5 font-hud text-[11px] transition
            ${dragTargetId === HERO_ID ? 'bg-venom/90 text-bone ring-2 ring-gold' : 'bg-ink/80 text-bone/90'}`}
        >
          {hero?.glyph} {st.hero.hp}/{st.hero.maxHp}
          {st.hero.shield > 0 && <span className="text-frost"> 🛡{st.hero.shield}</span>}
        </div>
      </Html>

      {st.enemies.map((e, i) => {
        const spot = enemySpot(i, st.enemies.length);
        const aimed = dragTargetId === e.id;
        const mini = enemyMini(e.defId);
        const boss = mini.silhouette === 'boss';
        return (
          <group key={e.id}>
            <group
              onClick={(ev) => { ev.stopPropagation(); clickTarget(e.id); }}
              onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
              onPointerOut={() => { document.body.style.cursor = 'default'; }}
            >
              <Miniature
                position={spot}
                silhouette={mini.silhouette}
                idle={mini.idle}
                modelKey={e.defId}
                color={boss ? PLASTIC.boss : PLASTIC.enemy}
                accent={boss ? PLASTIC.metalDark : PLASTIC.enemyDark}
                scale={1.45 * mini.bulk * (aimed ? 1.1 : 1)}
                dead={!e.alive}
                hurtKey={e.hp}
                facing={Math.PI}
                aimed={aimed}
              />
            </group>
            {e.alive && (
              <Html position={[spot[0], 1.3 + mini.bulk * 1.7, spot[2]]} center distanceFactor={10} zIndexRange={[20, 0]}>
                <IntentBubble enemy={e} depth={st.omenDepth} />
              </Html>
            )}
          </group>
        );
      })}

      {/*
        <Physics> resta montato per tutto il combattimento: sospende mentre
        carica il WASM di Rapier, e se stesse dentro il Suspense della scena
        farebbe sparire tavolo e miniature a ogni tiro.
      */}
      <Suspense fallback={null}>
        <Physics gravity={[0, gravityY, 0]} timeStep={PHYSICS.timeStep} colliders={false} updatePriority={-50}>
          <PhysicsTray />
          {hand.map((r, i) => {
            if (!r.pending) return null;
            const die = ctx.die(r.dieId);
            if (!die) return null;
            return (
              <PhysicsDie
                key={`${throwId}|${r.uid}`}
                uid={r.uid}
                faces={die.faces}
                throwSpec={specFor(r.uid, i, hand.length)}
                slot={i}
                total={hand.length}
                tint={die.tint}
                locked={r.locked}
                onLanded={onLanded(r.uid)}
              />
            );
          })}
        </Physics>
      </Suspense>

      {/*
        ── i dadi posati ──
        Compaiono appena si fermano, uno alla volta: chi ha già tirato resta in
        tavola mentre gli altri rotolano ancora. Si trascinano solo a tiro
        chiuso, quando il turno è davvero cominciato.
      */}
      {hand.map((r, i) => {
        if (r.pending) return null;
        if (r.uid === dragUid || r.uid === flight?.uid) return null;
        const die = ctx.die(r.dieId);
        if (!die) return null;
        const rest = resting.current.get(r.uid);
        return (
          <Die
            key={r.uid}
            uid={r.uid}
            faces={die.faces}
            faceIndex={r.faceIndex}
            position={rest ? rest.p : traySlot(i, hand.length)}
            restQuaternion={rest?.q}
            mode="rest"
            tint={die.tint}
            selected={r.uid === selectedUid}
            locked={r.locked}
            rollKey={0}
            onClick={rolling ? undefined : () => clickDie(r.uid)}
            onPointerDown={rolling ? undefined : () => beginDrag(r.uid)}
          />
        );
      })}

      <Effects ctx={ctx} />
      <CameraShake base={CAMERA.position} />
      <TargetRings ctx={ctx} />
      <DraggedDie ctx={ctx} />
      <DragSurface ctx={ctx} />
      <FlyingDie ctx={ctx} />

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
            position={[x * 0.92, y - 0.2, z + 2.9]}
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
      <fog attach="fog" args={['#241a12', 22, 44]} />
      <SoftShadows size={18} samples={8} focus={0.7} />
      <Suspense fallback={null}>
        <Scene ctx={ctx} />
      </Suspense>
    </Canvas>
  );
}
