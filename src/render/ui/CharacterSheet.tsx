/**
 * La scheda personaggio e la chirurgia sui dadi (§10.3).
 * La build è una configurazione, non un inventario: qui si riscrivono le facce.
 */
import { useState } from 'react';
import type { Die, FaceIndex } from '../../core/types';
import { face, upgradeOptions } from '../../core/faces';
import { ACCESSORIES } from '../../core/accessories';
import { RELICS } from '../../core/relics';
import { EVOLUTIONS } from '../../core/evolutions';
import { HEROES } from '../../core/heroes';
import { SURGERY_DESC, SURGERY_NAME } from '../../core/surgery';
import { useGame } from '../../store/gameStore';
import { Btn, DieStrip, FaceChip, Panel } from './atoms';

export default function CharacterSheet() {
  const open = useGame((s) => s.sheetOpen);
  const run = useGame((s) => s.run);
  const pendingSurgery = useGame((s) => s.pendingSurgery);
  const surgeryPick = useGame((s) => s.surgeryPick);
  const pickSurgeryFace = useGame((s) => s.pickSurgeryFace);
  const finishSurgery = useGame((s) => s.finishSurgery);
  const cancelSurgery = useGame((s) => s.cancelSurgery);
  const toggleSheet = useGame((s) => s.toggleSheet);
  useGame((s) => s.rev);

  const [secondStep, setSecondStep] = useState(false);

  if (!open || !run) return null;
  const lo = run.loadout;
  const hero = HEROES[lo.heroId];
  const op = pendingSurgery?.op;

  const close = () => {
    if (pendingSurgery) { cancelSurgery(); setSecondStep(false); }
    toggleSheet();
  };

  const onFaceClick = (die: Die, i: FaceIndex) => {
    if (!op) return;
    if (op === 'incisione' || op === 'frattura') {
      if (!surgeryPick || !secondStep) {
        pickSurgeryFace(die.id, i);
        setSecondStep(true);
        return;
      }
      if (surgeryPick.dieId !== die.id) {
        pickSurgeryFace(die.id, i);
        return;
      }
      finishSurgery({ otherIndex: i });
      setSecondStep(false);
      return;
    }
    pickSurgeryFace(die.id, i);
  };

  const pickedDie = surgeryPick ? lo.dice.find((d) => d.id === surgeryPick.dieId) : undefined;
  const pickedFace = pickedDie && surgeryPick ? pickedDie.faces[surgeryPick.faceIndex] : undefined;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm">
      <div className="parchment flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg">
        <header className="flex items-center gap-3 border-b border-ink/25 px-5 py-3">
          <span className="text-2xl">{hero?.glyph}</span>
          <div>
            <h2 className="font-display text-xl">{hero?.name}</h2>
            <p className="font-hud text-[11px] opacity-70">{hero?.passive}</p>
          </div>
          <div className="ml-auto flex items-center gap-4 font-hud text-xs">
            <span>❤ {lo.hp}/{lo.maxHp}</span>
            <span>liv. {lo.level} ({lo.xp}/3)</span>
            <span>🪙 {lo.gold}</span>
            <span>🎲 {lo.dice.length} dadi</span>
            <Btn tone="wood" onClick={close}>Chiudi</Btn>
          </div>
        </header>

        {op && (
          <div className="border-b border-ink/25 bg-blood/15 px-5 py-2">
            <div className="font-hud text-xs uppercase tracking-widest opacity-70">Chirurgia — {SURGERY_NAME[op]}</div>
            <div className="text-sm">{SURGERY_DESC[op]}</div>
            <div className="mt-1 text-sm font-semibold">
              {op === 'incisione' && (secondStep ? 'Ora scegli dove spostarla (stesso dado).' : 'Scegli la faccia da spostare.')}
              {op === 'frattura' && (secondStep ? 'Ora scegli la faccia che salta di due rank.' : 'Scegli la faccia da spezzare.')}
              {op === 'potenziamento' && (pickedFace ? 'Scegli il potenziamento qui sotto.' : 'Scegli la faccia da potenziare.')}
              {op === 'innesto' && (pickedFace ? 'Scegli la faccia da innestare qui sotto.' : 'Scegli la faccia da sostituire.')}
            </div>

            {op === 'potenziamento' && pickedFace && (
              <div className="mt-2 flex items-center gap-2">
                {upgradeOptions(pickedFace).map((o) => (
                  <button key={o.id} type="button" onClick={() => finishSurgery({ faceId: o.id })} className="hover:scale-110 transition">
                    <FaceChip face={o} size="lg" />
                  </button>
                ))}
                {upgradeOptions(pickedFace).length === 0 && (
                  <span className="text-sm opacity-70">Questa faccia è già in cima all'albero.</span>
                )}
              </div>
            )}

            {op === 'innesto' && pickedFace && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {(pendingSurgery?.offer ?? []).map((id) => (
                  <button key={id} type="button" onClick={() => finishSurgery({ faceId: id })} className="hover:scale-110 transition">
                    <FaceChip face={face(id)} size="lg" />
                  </button>
                ))}
              </div>
            )}

            <Btn tone="ghost" className="mt-2 !text-ink" onClick={() => { cancelSurgery(); setSecondStep(false); }}>
              Annulla operazione
            </Btn>
          </div>
        )}

        <div className="grid flex-1 grid-cols-[1fr_260px] gap-4 overflow-hidden p-5">
          <div className="overflow-y-auto pr-2">
            <h3 className="mb-2 font-hud text-xs uppercase tracking-widest opacity-60">
              I dadi — l'indice della faccia è pubblico e conta (0↔5, 1↔4, 2↔3)
            </h3>
            <div className="flex flex-col gap-2">
              {lo.dice.map((die) => {
                const acc = die.accessory ? ACCESSORIES[die.accessory] : undefined;
                const isPicked = surgeryPick?.dieId === die.id;
                return (
                  <div
                    key={die.id}
                    className={`rounded-md border p-2 ${isPicked ? 'border-blood bg-blood/10' : 'border-ink/20 bg-black/5'}`}
                  >
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm border border-ink/40" style={{ background: die.tint }} />
                      <span className="text-sm font-semibold">{die.name}</span>
                      {die.isSignature && <span className="rounded bg-gold px-1 font-hud text-[10px]">FIRMA</span>}
                      {acc && (
                        <span className="rounded bg-arcane/80 px-1 font-hud text-[10px] text-bone" title={acc.desc}>
                          {acc.glyph} {acc.name}
                        </span>
                      )}
                    </div>
                    <DieStrip
                      die={die}
                      size="md"
                      onFaceClick={op ? (i) => onFaceClick(die, i) : undefined}
                      selectedIndex={isPicked ? surgeryPick?.faceIndex : undefined}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="overflow-y-auto">
            <h3 className="mb-2 font-hud text-xs uppercase tracking-widest opacity-60">Reliquie</h3>
            <div className="mb-4 flex flex-col gap-1.5">
              {lo.relics.length === 0 && <span className="text-sm opacity-60">Nessuna, per ora.</span>}
              {lo.relics.map((id) => {
                const r = RELICS[id];
                if (!r) return null;
                return (
                  <Panel key={id} className="!bg-black/10 !border-ink/20 !text-ink">
                    <div className="text-sm font-semibold">{r.glyph} {r.name}</div>
                    <div className="text-xs opacity-75">{r.desc}</div>
                  </Panel>
                );
              })}
            </div>

            <h3 className="mb-2 font-hud text-xs uppercase tracking-widest opacity-60">Evoluzioni</h3>
            <div className="flex flex-col gap-1.5">
              {lo.evolutions.length === 0 && <span className="text-sm opacity-60">Si sbloccano dopo i boss.</span>}
              {lo.evolutions.map((id) => {
                const e = EVOLUTIONS[id];
                if (!e) return null;
                return (
                  <Panel key={id} className="!bg-black/10 !border-ink/20 !text-ink">
                    <div className="text-sm font-semibold">{e.name}</div>
                    <div className="text-xs opacity-75">{e.desc}</div>
                  </Panel>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
