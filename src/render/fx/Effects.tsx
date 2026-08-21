/**
 * Dal log del core agli effetti sul tavolo.
 *
 * Il core racconta cos'è successo — `damage`, `heal`, `shield`, `death` — e qui
 * quel racconto diventa schegge, onde d'urto, scosse e numeri che saltano.
 * Continua a valere la regola 9: la scena legge un fatto e lo mette in scena,
 * non decide niente.
 */
import { useEffect, useRef } from 'react';
import type { Ctx, LogEntry } from '../../core/types';
import { HERO_ID } from '../../core/types';
import { useGame } from '../../store/gameStore';
import { BAG_SPOT, HERO_SPOT, enemySpot } from '../scene/layout';
import ParticleField, { spawnParticles } from './particles';
import Shockwaves, { spawnWave } from './shockwave';
import { shakeCamera } from './cameraShake';

/** Quanto è "grosso" un numero, da 0 a 1. Serve a scalare tutto il resto. */
function power(amount: number): number {
  if (amount <= 0) return 0;
  return Math.max(0.12, Math.min(1, Math.log10(1 + amount) / 2.2));
}

export default function Effects({ ctx }: { ctx: Ctx }) {
  const rev = useGame((s) => s.rev);
  const cursor = useRef(0);

  useEffect(() => {
    const log = ctx.state.log;
    if (cursor.current > log.length) cursor.current = 0;
    if (cursor.current === log.length) return;

    const spot = (id: string): [number, number, number] => {
      if (id === HERO_ID) return HERO_SPOT;
      const i = ctx.state.enemies.findIndex((e) => e.id === id);
      if (i < 0) return [0, 0, 0];
      return enemySpot(i, ctx.state.enemies.length);
    };

    for (let i = cursor.current; i < log.length; i++) {
      const e: LogEntry = log[i];

      switch (e.t) {
        case 'damage': {
          const at = spot(e.targetId);
          const p = power(e.amount);
          const crit = e.mult >= 2 || e.amount >= 15;
          spawnParticles({
            at: [at[0], at[1] + 0.9, at[2]],
            count: Math.round(8 + p * 26),
            color: crit ? '#ffd479' : '#ff8b6a',
            speed: 3 + p * 7,
            spread: 1,
            up: 1.6 + p * 2,
            size: 0.13 + p * 0.12,
            life: 0.6 + p * 0.35,
          });
          spawnWave({
            at,
            color: crit ? '#ffcf6b' : '#ff7a5c',
            radius: 1 + p * 1.8,
            flash: 18 + p * 55,
          });
          shakeCamera(0.08 + p * 0.5, crit ? 44 : 32);
          break;
        }

        case 'heroHurt': {
          if (e.amount <= 0) break;
          const p = power(e.amount);
          spawnParticles({
            at: [HERO_SPOT[0], 1.0, HERO_SPOT[2]],
            count: Math.round(6 + p * 16),
            color: '#c8434a',
            speed: 2.6 + p * 4,
            up: 1.4,
            size: 0.14,
            life: 0.6,
          });
          spawnWave({ at: HERO_SPOT, color: '#c8434a', radius: 1.2 + p, flash: 26 + p * 40 });
          shakeCamera(0.2 + p * 0.55, 26);
          break;
        }

        case 'heal': {
          const p = power(e.amount);
          spawnParticles({
            at: [HERO_SPOT[0], 0.5, HERO_SPOT[2]],
            count: 12 + Math.round(p * 12),
            color: '#7fe08a',
            speed: 1.1,
            spread: 0.35,
            gravity: 2.6,
            up: 1.4,
            drag: 1.4,
            size: 0.12,
            life: 1.1,
          });
          spawnWave({ at: HERO_SPOT, color: '#7fe08a', radius: 1.1, flash: 16, life: 0.55 });
          break;
        }

        case 'shield': {
          const p = power(e.amount);
          spawnParticles({
            at: [HERO_SPOT[0], 0.8, HERO_SPOT[2]],
            count: 10 + Math.round(p * 10),
            color: '#8fd0e8',
            speed: 1.6,
            spread: 0.7,
            gravity: 1.4,
            drag: 1.8,
            size: 0.13,
            life: 0.8,
          });
          spawnWave({ at: HERO_SPOT, color: '#8fd0e8', radius: 1.3, flash: 14, life: 0.5 });
          break;
        }

        case 'vigor': {
          spawnParticles({
            at: [HERO_SPOT[0], 0.9, HERO_SPOT[2]],
            count: 18,
            color: '#e0707c',
            speed: 1.3,
            spread: 0.5,
            gravity: 2.2,
            up: 1.6,
            drag: 1.2,
            size: 0.15,
            life: 1.3,
          });
          break;
        }

        case 'death': {
          const at = spot(e.targetId);
          // il pupazzetto si sbriciola
          spawnParticles({
            at: [at[0], at[1] + 0.7, at[2]],
            count: 22,
            color: '#9aa3ad',
            speed: 3.4,
            up: 2.2,
            size: 0.17,
            life: 1.1,
          });
          // e lascia le monete, che sbocciano e poi filano nel sacchetto
          spawnParticles({
            at: [at[0], at[1] + 0.9, at[2]],
            shape: 'coin',
            count: 16,
            color: '#f5c542',
            speed: 3.4,
            up: 3.6,
            size: 0.17,
            life: 1.7,
            gravity: -7,
            drag: 0.35,
            homeTo: [BAG_SPOT[0], BAG_SPOT[1] + 0.9, BAG_SPOT[2]],
            homeDelay: 0.38,
          });
          spawnWave({ at, color: '#f0c14b', radius: 2.2, flash: 40, life: 0.6 });
          shakeCamera(0.35, 30);
          break;
        }

        case 'status': {
          if (e.targetId === HERO_ID) break;
          const at = spot(e.targetId);
          const tone =
            e.kind === 'poison' ? '#8fd05a'
              : e.kind === 'burn' ? '#ff9a3c'
                : e.kind === 'freeze' ? '#8fd0e8'
                  : e.kind === 'mark' ? '#ffb35c'
                    : '#cfd6e0';
          spawnParticles({
            at: [at[0], at[1] + 0.9, at[2]],
            count: 9,
            color: tone,
            speed: 1.4,
            spread: 0.8,
            gravity: e.kind === 'burn' ? 3 : -3,
            drag: 1.6,
            size: 0.12,
            life: 0.9,
          });
          break;
        }

        case 'chainCap':
          shakeCamera(1, 60);
          break;

        case 'overflow':
          shakeCamera(1, 70);
          spawnWave({ at: [0, 0, 0], color: '#ff9de2', radius: 8, flash: 90, life: 0.9 });
          break;

        default:
          break;
      }
    }

    cursor.current = log.length;
  }, [rev, ctx]);

  return (
    <>
      <ParticleField />
      <Shockwaves />
    </>
  );
}
