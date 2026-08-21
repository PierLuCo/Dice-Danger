/**
 * Le miniature (§11): low-poly monocromatiche, grigio primer o plastica stile
 * HeroQuest. Non è un compromesso, è accurato — sono pupazzetti di plastica su
 * un tavolo.
 *
 * Ogni archetipo ha la sua sagoma (`silhouettes.ts`): la si deve riconoscere da
 * lontano, prima di leggere il nome. Tutto è fatto di primitive, senza asset
 * esterni da scaricare.
 */
import { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Color, MeshStandardMaterial, type Group, type Mesh, type Object3D } from 'three';
import { PLASTIC, type Idle, type Silhouette } from './silhouettes';
import { resolveModel, type CustomModel } from './customModels';

export interface MiniatureProps {
  position: [number, number, number];
  silhouette?: Silhouette;
  idle?: Idle;
  color?: string;
  accent?: string;
  scale?: number;
  dead?: boolean;
  /** cambia quando il pupazzetto le prende: fa scattare il contraccolpo. */
  hurtKey?: number;
  facing?: number;
  /** il bersaglio agganciato dal dado che stai trascinando. */
  aimed?: boolean;
  /**
   * `defId` del nemico o `heroId` dell'eroe: serve solo a cercare una mesh
   * fatta a mano in `customModels.ts`. Se non ce n'è, restano le primitive.
   */
  modelKey?: string;
  side?: 'enemy' | 'hero';
}

/* ── mattoncini condivisi ────────────────────────────────── */

function Plastic({ color, rough = 0.78 }: { color: string; rough?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} metalness={0.06} flatShading />;
}

/*
 * Il metallo resta basso di metalness: senza una environment map three rende
 * quasi nero tutto quello che è molto metallico, e i pupazzetti diventavano un
 * mucchio di scatole scure. Meglio un peltro opaco che si vede.
 */
function Metal({ color }: { color: string }) {
  return <meshStandardMaterial color={color} roughness={0.42} metalness={0.28} flatShading />;
}

function Base({ color }: { color: string }) {
  return (
    <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.4, 0.44, 0.11, 16]} />
      <Plastic color={color} rough={0.9} />
    </mesh>
  );
}

/* ── le sagome ───────────────────────────────────────────── */

interface BodyProps {
  color: string;
  accent: string;
}

function Humanoid({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.62, 0]} castShadow>
        <capsuleGeometry args={[0.21, 0.5, 3, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 1.16, 0]} castShadow>
        <sphereGeometry args={[0.2, 10, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0.27, 0.9, 0]} rotation={[0, 0, -0.4]} castShadow>
        <boxGeometry args={[0.13, 0.3, 0.19]} />
        <Plastic color={accent} />
      </mesh>
      <mesh position={[-0.27, 0.9, 0]} rotation={[0, 0, 0.4]} castShadow>
        <boxGeometry args={[0.13, 0.3, 0.19]} />
        <Plastic color={accent} />
      </mesh>
    </>
  );
}

/** Cupola molle: nessuna testa, nessuna spalla. Si riconosce perché è tozza. */
function Slime({ color }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.42, 0]} castShadow scale={[1, 0.78, 1]}>
        <sphereGeometry args={[0.52, 12, 8]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.05} transparent opacity={0.92} flatShading />
      </mesh>
      <mesh position={[0.16, 0.55, 0.36]} castShadow>
        <sphereGeometry args={[0.07, 8, 6]} />
        <Plastic color="#2b2118" rough={0.3} />
      </mesh>
      <mesh position={[-0.16, 0.55, 0.36]} castShadow>
        <sphereGeometry args={[0.07, 8, 6]} />
        <Plastic color="#2b2118" rough={0.3} />
      </mesh>
    </>
  );
}

/** Piccolo e curvo, con l'arco più grande di lui. */
function Goblin({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.5, 0.06]} rotation={[0.28, 0, 0]} castShadow>
        <capsuleGeometry args={[0.19, 0.34, 3, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 0.9, 0.16]} castShadow>
        <sphereGeometry args={[0.19, 10, 8]} />
        <Plastic color={color} />
      </mesh>
      {/* orecchie a punta */}
      <mesh position={[0.2, 0.98, 0.12]} rotation={[0, 0, -0.9]} castShadow>
        <coneGeometry args={[0.07, 0.22, 5]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[-0.2, 0.98, 0.12]} rotation={[0, 0, 0.9]} castShadow>
        <coneGeometry args={[0.07, 0.22, 5]} />
        <Plastic color={color} />
      </mesh>
      {/* arco */}
      <mesh position={[0.3, 0.66, 0.1]} rotation={[0, 0, 0.2]} castShadow>
        <torusGeometry args={[0.3, 0.035, 5, 12, Math.PI * 1.15]} />
        <Metal color={accent} />
      </mesh>
    </>
  );
}

/** Spalle larghe il doppio del bacino, e un'ascia. */
function Brute({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.52, 0]} castShadow>
        <boxGeometry args={[0.36, 0.46, 0.3]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 0.92, 0]} castShadow>
        <boxGeometry args={[0.74, 0.34, 0.38]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 1.24, 0.02]} castShadow>
        <boxGeometry args={[0.28, 0.28, 0.28]} />
        <Plastic color={color} />
      </mesh>
      {/* corna */}
      <mesh position={[0.19, 1.38, 0]} rotation={[0, 0, -0.5]} castShadow>
        <coneGeometry args={[0.06, 0.24, 5]} />
        <Plastic color={accent} />
      </mesh>
      <mesh position={[-0.19, 1.38, 0]} rotation={[0, 0, 0.5]} castShadow>
        <coneGeometry args={[0.06, 0.24, 5]} />
        <Plastic color={accent} />
      </mesh>
      {/* ascia */}
      <mesh position={[0.5, 0.8, 0.1]} rotation={[0, 0, -0.25]} castShadow>
        <cylinderGeometry args={[0.045, 0.045, 1.05, 6]} />
        <Plastic color={accent} rough={0.9} />
      </mesh>
      <mesh position={[0.6, 1.24, 0.1]} rotation={[0, 0, -0.25]} castShadow>
        <boxGeometry args={[0.3, 0.32, 0.07]} />
        <Metal color={PLASTIC.metal} />
      </mesh>
    </>
  );
}

/** Tre cosini: uno sciame non è un pupazzetto, sono tre. */
function Swarm({ color }: BodyProps) {
  const bits: [number, number, number][] = [
    [0, 0.42, 0.1],
    [0.26, 0.62, -0.14],
    [-0.24, 0.34, -0.1],
  ];
  return (
    <>
      {bits.map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh castShadow scale={[1, 0.8, 1.3]}>
            <sphereGeometry args={[0.16, 8, 6]} />
            <Plastic color={color} />
          </mesh>
          <mesh position={[0, 0.12, 0]} rotation={[0, 0, 0.4]}>
            <boxGeometry args={[0.36, 0.012, 0.1]} />
            <meshStandardMaterial color="#e6d7b8" transparent opacity={0.45} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Squadrato, con scudo e cimiero: si legge come "difesa". */
function Knight({ color, accent }: BodyProps) {
  return (
    <>
      {/* gonnellino svasato: dà appoggio alla sagoma e la fa sembrare pesante */}
      <mesh position={[0, 0.34, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.31, 0.44, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 0.76, 0]} castShadow>
        <boxGeometry args={[0.4, 0.46, 0.28]} />
        <Plastic color={color} />
      </mesh>
      {/* spallacci sporgenti */}
      <mesh position={[0.29, 1.0, 0]} rotation={[0, 0, -0.3]} castShadow>
        <sphereGeometry args={[0.16, 8, 6]} />
        <Metal color={accent} />
      </mesh>
      <mesh position={[-0.29, 1.0, 0]} rotation={[0, 0, 0.3]} castShadow>
        <sphereGeometry args={[0.16, 8, 6]} />
        <Metal color={accent} />
      </mesh>
      {/* elmo con visiera e pennacchio: è la parte che si vede dall'alto */}
      <mesh position={[0, 1.18, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.2, 0.28, 8]} />
        <Metal color={accent} />
      </mesh>
      <mesh position={[0, 1.14, 0.16]} castShadow>
        <boxGeometry args={[0.24, 0.08, 0.06]} />
        <Metal color={PLASTIC.metalDark} />
      </mesh>
      <mesh position={[0, 1.44, -0.02]} rotation={[0.3, 0, 0]} castShadow>
        <coneGeometry args={[0.1, 0.36, 6]} />
        <Plastic color="#8c2f39" rough={0.9} />
      </mesh>
      {/* scudo largo, ruotato verso chi guarda */}
      <mesh position={[-0.36, 0.86, 0.16]} rotation={[0.12, 0.55, 0.06]} castShadow>
        <boxGeometry args={[0.36, 0.5, 0.07]} />
        <Metal color={accent} />
      </mesh>
      <mesh position={[-0.38, 0.86, 0.2]} rotation={[0.12, 0.55, 0.06]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 0.04, 8]} />
        <Metal color="#d4a344" />
      </mesh>
      {/* spada alzata */}
      <mesh position={[0.42, 1.06, -0.04]} rotation={[0, 0, -0.2]} castShadow>
        <boxGeometry args={[0.08, 0.86, 0.03]} />
        <Metal color={PLASTIC.metal} />
      </mesh>
      <mesh position={[0.36, 0.68, -0.03]} rotation={[0, 0, -0.2]} castShadow>
        <boxGeometry args={[0.26, 0.06, 0.05]} />
        <Metal color="#d4a344" />
      </mesh>
    </>
  );
}

/** Blocchi di pietra impilati, niente collo. */
function Golem({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[0.62, 0.5, 0.5]} />
        <Plastic color={color} rough={0.95} />
      </mesh>
      <mesh position={[0, 0.92, 0]} rotation={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.8, 0.5, 0.56]} />
        <Plastic color={color} rough={0.95} />
      </mesh>
      <mesh position={[0, 1.32, 0]} rotation={[0, -0.2, 0]} castShadow>
        <boxGeometry args={[0.36, 0.3, 0.34]} />
        <Plastic color={accent} rough={0.95} />
      </mesh>
      <mesh position={[0.52, 0.86, 0]} rotation={[0, 0, 0.2]} castShadow>
        <boxGeometry args={[0.26, 0.62, 0.3]} />
        <Plastic color={color} rough={0.95} />
      </mesh>
      <mesh position={[-0.52, 0.86, 0]} rotation={[0, 0, -0.2]} castShadow>
        <boxGeometry args={[0.26, 0.62, 0.3]} />
        <Plastic color={color} rough={0.95} />
      </mesh>
    </>
  );
}

/** Corpo basso e otto zampe: si vede subito che non è bipede. */
function Spider({ color, accent }: BodyProps) {
  // Otto zampe che escono ben oltre il corpo: dall'alto il ragno si legge come
  // una stella, ed è l'unica sagoma del gioco che lo fa.
  const legs = [0.5, 0.95, 1.45, 1.95, -0.5, -0.95, -1.45, -1.95];
  return (
    <>
      {legs.map((a, i) => {
        const knee = i % 2 ? 0.5 : 0.42;
        return (
          <group key={i} rotation={[0, a, 0]}>
            <mesh position={[0, 0.62, 0.3]} rotation={[0.5, 0, 0]} castShadow>
              <cylinderGeometry args={[0.035, 0.03, 0.52, 4]} />
              <Plastic color={accent} />
            </mesh>
            <mesh position={[0, knee, 0.66]} rotation={[-0.95, 0, 0]} castShadow>
              <cylinderGeometry args={[0.03, 0.022, 0.62, 4]} />
              <Plastic color={accent} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, 0.62, -0.1]} castShadow scale={[1.05, 0.8, 1.3]}>
        <sphereGeometry args={[0.32, 10, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 0.56, 0.34]} castShadow>
        <sphereGeometry args={[0.2, 8, 6]} />
        <Plastic color={accent} />
      </mesh>
      {[0.09, -0.09].map((x, i) => (
        <mesh key={i} position={[x, 0.64, 0.5]}>
          <sphereGeometry args={[0.04, 6, 5]} />
          <meshBasicMaterial color="#e05a5a" />
        </mesh>
      ))}
    </>
  );
}

/** Non tocca terra e non ha gambe: è un lenzuolo che galleggia. */
function Shade({ color }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.78, 0]} castShadow>
        <coneGeometry args={[0.36, 1.0, 8]} />
        <meshStandardMaterial color={color} roughness={0.5} transparent opacity={0.72} flatShading />
      </mesh>
      <mesh position={[0, 1.18, 0]} castShadow>
        <sphereGeometry args={[0.19, 10, 8]} />
        <meshStandardMaterial color={color} roughness={0.5} transparent opacity={0.8} flatShading />
      </mesh>
      <mesh position={[0.08, 1.2, 0.16]}>
        <sphereGeometry args={[0.045, 6, 5]} />
        <meshBasicMaterial color="#9b7fc0" />
      </mesh>
      <mesh position={[-0.08, 1.2, 0.16]}>
        <sphereGeometry args={[0.045, 6, 5]} />
        <meshBasicMaterial color="#9b7fc0" />
      </mesh>
    </>
  );
}

/** Veste lunga fino a terra e bastone: nessuna spalla, tutta verticale. */
function Cleric({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.5, 0]} castShadow>
        <coneGeometry args={[0.36, 1.0, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 1.06, 0]} castShadow>
        <sphereGeometry args={[0.18, 10, 8]} />
        <Plastic color={color} />
      </mesh>
      {/* cappuccio */}
      <mesh position={[0, 1.12, -0.04]} rotation={[0.2, 0, 0]} castShadow>
        <coneGeometry args={[0.24, 0.4, 7]} />
        <Plastic color={accent} />
      </mesh>
      {/* bastone */}
      <mesh position={[0.34, 0.74, 0.06]} castShadow>
        <cylinderGeometry args={[0.032, 0.032, 1.45, 6]} />
        <Plastic color={accent} rough={0.92} />
      </mesh>
      <mesh position={[0.34, 1.5, 0.06]} castShadow>
        <icosahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial color="#7fb0c4" roughness={0.2} metalness={0.3} emissive="#3d6d80" emissiveIntensity={0.6} flatShading />
      </mesh>
    </>
  );
}

/** Cappuccio calato, mantello corto, due pugnali bassi. Snello e obliquo. */
function Rogue({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.6, 0]} rotation={[0.12, 0, 0]} castShadow>
        <capsuleGeometry args={[0.17, 0.52, 3, 8]} />
        <Plastic color={color} />
      </mesh>
      {/* mantello corto che si apre dietro */}
      <mesh position={[0, 0.62, -0.16]} rotation={[-0.12, 0, 0]} castShadow>
        <coneGeometry args={[0.34, 0.8, 6, 1, true]} />
        <meshStandardMaterial color={accent} roughness={0.8} side={2} flatShading />
      </mesh>
      <mesh position={[0, 1.08, 0.02]} castShadow>
        <sphereGeometry args={[0.18, 10, 8]} />
        <Plastic color={color} />
      </mesh>
      {/* cappuccio a punta, inclinato in avanti */}
      <mesh position={[0, 1.14, -0.03]} rotation={[0.34, 0, 0]} castShadow>
        <coneGeometry args={[0.22, 0.42, 6]} />
        <Plastic color={accent} />
      </mesh>
      {/* due pugnali, tenuti bassi */}
      {[0.28, -0.28].map((x, i) => (
        <mesh key={i} position={[x, 0.55, 0.14]} rotation={[0.5, 0, x > 0 ? -0.3 : 0.3]} castShadow>
          <boxGeometry args={[0.05, 0.42, 0.02]} />
          <Metal color={PLASTIC.metal} />
        </mesh>
      ))}
    </>
  );
}

/** Cappello a punta largo, bastone con runa: si vede solo il cappello, e basta. */
function Mage({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.52, 0]} castShadow>
        <coneGeometry args={[0.34, 1.04, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 1.08, 0]} castShadow>
        <sphereGeometry args={[0.17, 10, 8]} />
        <Plastic color={color} />
      </mesh>
      {/* falda larga: dall'alto è la parte che si legge */}
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.05, 10]} />
        <Plastic color={accent} />
      </mesh>
      <mesh position={[0.04, 1.42, -0.03]} rotation={[0.16, 0, -0.12]} castShadow>
        <coneGeometry args={[0.19, 0.52, 8]} />
        <Plastic color={accent} />
      </mesh>
      <mesh position={[0.1, 1.66, -0.07]} castShadow>
        <sphereGeometry args={[0.06, 6, 5]} />
        <meshStandardMaterial color="#d4a344" emissive="#8a6420" emissiveIntensity={0.8} flatShading />
      </mesh>
      {/* bastone */}
      <mesh position={[0.36, 0.78, 0.08]} rotation={[0, 0, -0.06]} castShadow>
        <cylinderGeometry args={[0.034, 0.034, 1.5, 6]} />
        <Plastic color={accent} rough={0.92} />
      </mesh>
      <mesh position={[0.36, 1.56, 0.08]} castShadow>
        <torusGeometry args={[0.12, 0.03, 5, 10]} />
        <meshStandardMaterial color="#8e7cc3" emissive="#5a4f8c" emissiveIntensity={1} flatShading />
      </mesh>
    </>
  );
}

/** Curvo in avanti, braccia lunghe fino a terra. */
function Ghoul({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.6, 0.1]} rotation={[0.42, 0, 0]} castShadow>
        <capsuleGeometry args={[0.2, 0.44, 3, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 0.92, 0.34]} castShadow>
        <sphereGeometry args={[0.19, 10, 8]} />
        <Plastic color={color} />
      </mesh>
      <mesh position={[0, 0.9, 0.5]} castShadow>
        <boxGeometry args={[0.16, 0.12, 0.16]} />
        <Plastic color={accent} />
      </mesh>
      {[0.3, -0.3].map((x, i) => (
        <mesh key={i} position={[x, 0.5, 0.24]} rotation={[0.7, 0, x > 0 ? -0.2 : 0.2]} castShadow>
          <capsuleGeometry args={[0.06, 0.6, 3, 6]} />
          <Plastic color={color} />
        </mesh>
      ))}
    </>
  );
}

/** Non è una creatura: è un sigillo che gira per aria. */
function Sigil({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.38, 0.06, 6, 16]} />
        <Metal color={accent} />
      </mesh>
      <mesh position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.22, 0.04, 6, 14]} />
        <meshStandardMaterial color={color} roughness={0.3} emissive="#6a5aa0" emissiveIntensity={0.8} flatShading />
      </mesh>
      <mesh position={[0, 0.85, 0]}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color="#9b7fc0" emissive="#6a5aa0" emissiveIntensity={1.2} flatShading />
      </mesh>
    </>
  );
}

/** Alto, con mantello e corona: deve incombere. */
function Boss({ color, accent }: BodyProps) {
  return (
    <>
      <mesh position={[0, 0.66, 0]} castShadow>
        <boxGeometry args={[0.44, 0.72, 0.32]} />
        <Plastic color={color} />
      </mesh>
      {/* mantello */}
      <mesh position={[0, 0.66, -0.22]} castShadow>
        <coneGeometry args={[0.52, 1.34, 7, 1, true]} />
        <meshStandardMaterial color={accent} roughness={0.75} side={2} flatShading />
      </mesh>
      <mesh position={[0, 1.14, 0]} castShadow>
        <boxGeometry args={[0.74, 0.22, 0.4]} />
        <Metal color={accent} />
      </mesh>
      <mesh position={[0, 1.42, 0]} castShadow>
        <boxGeometry args={[0.3, 0.34, 0.3]} />
        <Plastic color={color} />
      </mesh>
      {/* corona */}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.sin(a) * 0.17, 1.68, Math.cos(a) * 0.17]} castShadow>
            <coneGeometry args={[0.05, 0.2, 4]} />
            <Metal color="#d4a344" />
          </mesh>
        );
      })}
      <mesh position={[0, 1.6, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.19, 0.1, 8]} />
        <Metal color="#d4a344" />
      </mesh>
    </>
  );
}

const BODIES: Record<Silhouette, (p: BodyProps) => JSX.Element> = {
  humanoid: Humanoid,
  hero: Humanoid,
  slime: Slime,
  goblin: Goblin,
  brute: Brute,
  swarm: Swarm,
  knight: Knight,
  golem: Golem,
  spider: Spider,
  shade: Shade,
  cleric: Cleric,
  rogue: Rogue,
  mage: Mage,
  ghoul: Ghoul,
  sigil: Sigil,
  boss: Boss,
};

/**
 * Una mesh caricata da `.glb`, al posto delle primitive.
 * Se il file non c'è o tarda, `Suspense` tiene la sagoma di default: il tavolo
 * non resta mai con un buco al posto di un pupazzetto.
 */
function CustomBody({ model, tint }: { model: CustomModel; tint?: string }) {
  const gltf = useGLTF(model.url);
  const object = useMemo(() => {
    const root = gltf.scene.clone(true);
    const color = model.tint ?? tint;
    root.traverse((o: Object3D) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (!color) return;
      mesh.material = new MeshStandardMaterial({
        color: new Color(color),
        roughness: 0.78,
        metalness: 0.06,
        flatShading: true,
      });
    });
    return root;
  }, [gltf.scene, model.tint, tint]);

  return (
    <primitive
      object={object}
      scale={model.scale ?? 1}
      position={[0, model.offsetY ?? 0, 0]}
      rotation={[0, model.rotationY ?? 0, 0]}
    />
  );
}

/* ── il pupazzetto ───────────────────────────────────────── */

export default function Miniature({
  position,
  silhouette = 'humanoid',
  idle = 'breathe',
  color = PLASTIC.enemy,
  accent = PLASTIC.enemyDark,
  scale = 1,
  dead = false,
  hurtKey = 0,
  facing = 0,
  aimed = false,
  modelKey,
  side = 'enemy',
}: MiniatureProps) {
  const group = useRef<Group>(null);
  const body = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const hit = useRef({ key: hurtKey, t: 0 });
  const phase = useMemo(() => Math.abs(Math.sin(position[0] * 12.9898 + position[2] * 78.233)) * 6.28, [position]);

  const Body = BODIES[silhouette];
  const floats = idle === 'float' || silhouette === 'sigil';
  const custom = resolveModel(silhouette, modelKey, side);

  useFrame((state, dt) => {
    const g = group.current;
    const b = body.current;
    if (!g || !b) return;
    const t = state.clock.elapsedTime + phase;

    if (hit.current.key !== hurtKey) {
      hit.current.key = hurtKey;
      hit.current.t = 0.36;
    }

    // contraccolpo: scatta indietro e rimbalza
    let kick = 0;
    if (hit.current.t > 0) {
      hit.current.t = Math.max(0, hit.current.t - dt);
      kick = hit.current.t;
    }
    g.position.x = position[0] + Math.sin(kick * 95) * kick * 0.42;
    g.position.z = position[2] + Math.sin(kick * 62) * kick * 0.22;
    g.position.y = position[1] + (floats ? 0.22 + Math.sin(t * 1.6) * 0.12 : 0) + Math.abs(Math.sin(kick * 40)) * kick * 0.3;

    if (dead) {
      b.rotation.z += (Math.PI / 2.1 - b.rotation.z) * Math.min(1, dt * 7);
      b.position.y += (-0.28 - b.position.y) * Math.min(1, dt * 7);
      return;
    }

    // respiro / pulsazione / sfarfallio, ognuno col suo ritmo
    switch (idle) {
      case 'pulse': {
        const s = 1 + Math.sin(t * 2.4) * 0.09;
        b.scale.set(1 + (1 - s) * 0.6, s, 1 + (1 - s) * 0.6);
        break;
      }
      case 'jitter':
        b.position.x = Math.sin(t * 13) * 0.035;
        b.position.y = Math.sin(t * 17 + 1) * 0.05;
        break;
      case 'sway':
        b.rotation.z = Math.sin(t * 1.1) * 0.05;
        break;
      case 'float':
        b.rotation.y += dt * 0.7;
        break;
      case 'breathe': {
        const s = 1 + Math.sin(t * 1.9) * 0.025;
        b.scale.set(1, s, 1);
        break;
      }
      default:
        break;
    }
    b.rotation.z += (0 - b.rotation.z) * (idle === 'sway' ? 0 : Math.min(1, dt * 6));
    b.position.y += (0 - b.position.y) * (idle === 'jitter' ? 0 : Math.min(1, dt * 6));

    if (ring.current) {
      const s = 1 + Math.sin(t * 5) * 0.08;
      ring.current.scale.set(s, s, s);
    }
  });

  const plastic = dead ? PLASTIC.dead : color;

  return (
    <group ref={group} position={position} rotation={[0, facing, 0]} scale={scale}>
      <Base color={dead ? PLASTIC.dead : accent} />
      <group ref={body}>
        {custom ? (
          <Suspense fallback={<Body color={plastic} accent={dead ? PLASTIC.dead : accent} />}>
            <CustomBody model={custom} tint={dead ? PLASTIC.dead : undefined} />
          </Suspense>
        ) : (
          <Body color={plastic} accent={dead ? PLASTIC.dead : accent} />
        )}
      </group>
      {aimed && (
        <mesh ref={ring} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.56, 0.72, 24]} />
          <meshBasicMaterial color="#d4a344" transparent opacity={0.9} />
        </mesh>
      )}
    </group>
  );
}
