/**
 * Lo store è un guscio sottile intorno al core.
 *
 * Non contiene regole: chiama `src/core`, poi incrementa `rev` per far
 * ridisegnare React. Lo stato di combattimento è mutabile per scelta (il bot
 * ne esegue milioni di copie): `rev` è il segnale di cambiamento.
 */
import { create } from 'zustand';
import type {
  Assignment,
  CombatState,
  Ctx,
  Die,
  FaceIndex,
  MapNode,
  RolledDie,
  RunState,
} from '../core/types';
import { HERO_ID } from '../core/types';
import { makeRng, seedFromString, seedToString, type Rng } from '../core/rng';
import {
  assign,
  assignVeto,
  endTurn,
  legalTargets,
  makeCtx,
  reroll,
  startCombat,
  type AssignOpts,
} from '../core/combat';
import { effectiveFace } from '../core/resolve';
import {
  applyEvolution,
  applyReward,
  buy,
  clearNode,
  enterNode,
  evolutionOffer,
  finishCombat,
  graftOffer,
  hpScaleFor,
  newRun,
  rest,
  rewardChoices,
  stockShop,
  type Reward,
  type RestChoice,
  type ShopItem,
} from '../core/run';
import { frattura, incisione, innesto, potenziamento, type SurgeryKind } from '../core/surgery';

export type Screen =
  | 'title'
  | 'map'
  | 'combat'
  | 'reward'
  | 'shop'
  | 'rest'
  | 'evolution'
  | 'gameOver'
  | 'victory';

/** Cosa sta aspettando il click del giocatore. */
export type Pending = null | 'wild' | 'sacrifice' | 'anchor';

/** Un'operazione di chirurgia comprata e non ancora usata. */
export interface PendingSurgery {
  op: SurgeryKind;
  /** facce offerte dall'Innesto in questo negozio. */
  offer?: string[];
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

interface GameStore {
  screen: Screen;
  run: RunState | null;
  combat: CombatState | null;
  ctx: Ctx | null;
  node: MapNode | null;
  rev: number;

  selectedUid: string | null;
  pendingOpts: AssignOpts;
  pending: Pending;

  rewards: Reward[];
  shopItems: ShopItem[];
  evolutions: string[];
  pendingSurgery: PendingSurgery | null;
  surgeryPick: { dieId: string; faceIndex: FaceIndex } | null;

  sheetOpen: boolean;
  logOpen: boolean;
  toasts: Toast[];
  seedText: string;
  /** true = i dadi 3D saltano l'animazione (impostazione del giocatore). */
  fastDice: boolean;

  // ── azioni ──
  setSeedText(text: string): void;
  startRun(heroId: string, seedText?: string): void;
  backToTitle(): void;

  travelTo(nodeId: string): void;

  selectDie(uid: string | null): void;
  clickDie(uid: string): void;
  clickTarget(targetId: string): void;
  doReroll(): void;
  doEndTurn(): void;
  leaveCombat(): void;

  takeReward(index: number, dieId?: string): void;
  buyItem(item: ShopItem, dieId?: string): void;
  leaveShop(): void;
  doRest(choice: RestChoice, opts?: { dieId?: string; faceIndex?: FaceIndex }): void;
  chooseEvolution(id: string): void;

  startSurgery(op: SurgeryKind, offer?: string[]): void;
  pickSurgeryFace(dieId: string, faceIndex: FaceIndex): void;
  finishSurgery(arg?: { faceId?: string; otherIndex?: FaceIndex }): void;
  cancelSurgery(): void;

  toggleSheet(): void;
  toggleLog(): void;
  toggleFastDice(): void;
  toast(text: string, kind?: 'info' | 'error'): void;
}

let toastSeq = 0;
let runRngRef: Rng = makeRng(1);

export const useGame = create<GameStore>((set, get) => {
  const bump = (patch: Partial<GameStore> = {}) =>
    set((s) => ({ ...patch, rev: s.rev + 1 }));

  const pushToast = (text: string, kind: 'info' | 'error' = 'info') => {
    toastSeq += 1;
    const toast: Toast = { id: toastSeq, text, kind };
    set((s) => ({ toasts: [...s.toasts.slice(-3), toast] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== toast.id) })), 2600);
  };

  /** Il combattimento è finito: aggiorna la run e porta alla schermata giusta. */
  const settleCombat = () => {
    const { run, combat, node } = get();
    if (!run || !combat || !node) return;
    const outcome = finishCombat(run, combat);
    if (!outcome.won) {
      bump({ screen: 'gameOver', combat: null, ctx: null });
      return;
    }
    if (outcome.leveledUp) pushToast(`Livello ${run.loadout.level} — +3 HP massimi e cura completa`);
    const rewards = rewardChoices(run, runRngRef);
    run.rngState = runRngRef.state;
    bump({ screen: 'reward', rewards, combat: null, ctx: null });
  };

  const afterNode = () => {
    const { run, node } = get();
    if (!run || !node) return;
    if (node.kind === 'boss') {
      const offer = evolutionOffer(run, runRngRef);
      run.rngState = runRngRef.state;
      if (offer.length > 0) {
        bump({ screen: 'evolution', evolutions: offer });
        return;
      }
    }
    clearNode(run);
    bump({ screen: run.status === 'won' ? 'victory' : 'map' });
  };

  return {
    screen: 'title',
    run: null,
    combat: null,
    ctx: null,
    node: null,
    rev: 0,
    selectedUid: null,
    pendingOpts: {},
    pending: null,
    rewards: [],
    shopItems: [],
    evolutions: [],
    pendingSurgery: null,
    surgeryPick: null,
    sheetOpen: false,
    logOpen: false,
    toasts: [],
    seedText: '',
    fastDice: false,

    setSeedText: (text) => set({ seedText: text }),

    startRun: (heroId, seedText) => {
      const text = (seedText ?? get().seedText).trim();
      const seed = text ? seedFromString(text.toUpperCase()) : (Math.random() * 2 ** 31) | 0;
      const run = newRun(seed, heroId);
      runRngRef = makeRng(run.rngState);
      bump({
        run,
        screen: 'map',
        combat: null,
        ctx: null,
        node: null,
        seedText: seedToString(seed),
        sheetOpen: false,
      });
    },

    backToTitle: () => bump({ screen: 'title', run: null, combat: null, ctx: null, node: null }),

    travelTo: (nodeId) => {
      const { run } = get();
      if (!run) return;
      const node = enterNode(run, nodeId);

      if (node.kind === 'shop') {
        const items = stockShop(run, runRngRef);
        run.rngState = runRngRef.state;
        bump({ node, screen: 'shop', shopItems: items });
        return;
      }
      if (node.kind === 'rest') {
        bump({ node, screen: 'rest' });
        return;
      }

      const combat = startCombat(run.loadout, node.enemyDefIds, {
        seed: runRngRef.int(0x3fffffff),
        bossModifierId: node.bossModifierId,
        hpScale: hpScaleFor(node),
      });
      run.rngState = runRngRef.state;
      bump({
        node,
        combat,
        ctx: makeCtx(combat, run.loadout),
        screen: 'combat',
        selectedUid: null,
        pending: null,
        pendingOpts: {},
      });
    },

    selectDie: (uid) => bump({ selectedUid: uid, pending: null, pendingOpts: {} }),

    clickDie: (uid) => {
      const { ctx, selectedUid, pending, pendingOpts } = get();
      if (!ctx) return;
      const rolled = ctx.state.hand.find((r) => r.uid === uid);
      if (!rolled || rolled.assigned) return;

      // Sto scegliendo il compagno di un Jolly / Baratto / Ancora.
      if (pending && selectedUid && uid !== selectedUid) {
        const key = pending === 'wild' ? 'wildUid' : pending === 'sacrifice' ? 'sacrificeUid' : 'anchorUid';
        const opts: AssignOpts = { ...pendingOpts, [key]: uid };
        const targets = legalTargets(ctx, selectedUid, opts);
        if (targets.length === 1 && targets[0] === HERO_ID) {
          doAssign(selectedUid, HERO_ID, opts);
          return;
        }
        bump({ pendingOpts: opts, pending: null });
        return;
      }

      if (selectedUid === uid) {
        bump({ selectedUid: null, pending: null, pendingOpts: {} });
        return;
      }

      const face = effectiveFace(ctx, rolled);
      const needs: Pending =
        face.kind === 'wild' ? 'wild' : face.kind === 'barter' ? 'sacrifice' : face.kind === 'anchor' ? 'anchor' : null;
      bump({ selectedUid: uid, pending: needs, pendingOpts: {} });

      if (!needs) {
        const targets = legalTargets(ctx, uid);
        if (targets.length === 1 && targets[0] === HERO_ID) doAssign(uid, HERO_ID, {});
      }
    },

    clickTarget: (targetId) => {
      const { selectedUid, pendingOpts } = get();
      if (!selectedUid) return;
      doAssign(selectedUid, targetId, pendingOpts);
    },

    doReroll: () => {
      const { ctx } = get();
      if (!ctx) return;
      if (!reroll(ctx)) {
        pushToast('Niente rilanci.', 'error');
        return;
      }
      bump({ selectedUid: null, pending: null, pendingOpts: {} });
    },

    doEndTurn: () => {
      const { ctx } = get();
      if (!ctx) return;
      endTurn(ctx);
      bump({ selectedUid: null, pending: null, pendingOpts: {} });
      if (ctx.state.phase === 'won' || ctx.state.phase === 'lost') settleCombat();
    },

    leaveCombat: () => settleCombat(),

    takeReward: (index, dieId) => {
      const { run, rewards } = get();
      if (!run) return;
      const reward = rewards[index];
      if (reward) applyReward(run, reward, { dieId });
      afterNode();
    },

    buyItem: (item, dieId) => {
      const { run } = get();
      if (!run) return;
      if (item.kind === 'surgery') {
        if (run.loadout.gold < item.price) {
          pushToast('Oro insufficiente.', 'error');
          return;
        }
        get().startSurgery(item.op, item.op === 'innesto' ? graftOffer(run.floor, runRngRef) : undefined);
        return;
      }
      const ok = buy(run, item, { dieId });
      if (!ok) {
        pushToast(item.kind === 'accessory' && !dieId ? 'Scegli su quale dado montarlo.' : 'Oro insufficiente.', 'error');
        return;
      }
      set((s) => ({ shopItems: s.shopItems.filter((i) => i.id !== item.id) }));
      pushToast(`Comprato: ${item.label}`);
      bump();
    },

    leaveShop: () => afterNode(),

    doRest: (choice, opts) => {
      const { run } = get();
      if (!run) return;
      try {
        rest(run, choice, opts);
      } catch (e) {
        pushToast(String((e as Error).message), 'error');
        return;
      }
      afterNode();
    },

    chooseEvolution: (id) => {
      const { run } = get();
      if (!run) return;
      applyEvolution(run, id);
      clearNode(run);
      bump({ screen: run.status === 'won' ? 'victory' : 'map', evolutions: [] });
    },

    startSurgery: (op, offer) => bump({ pendingSurgery: { op, offer }, surgeryPick: null, sheetOpen: true }),

    pickSurgeryFace: (dieId, faceIndex) => bump({ surgeryPick: { dieId, faceIndex } }),

    finishSurgery: (arg) => {
      const { run, pendingSurgery, surgeryPick, shopItems } = get();
      if (!run || !pendingSurgery || !surgeryPick) return;
      const die = run.loadout.dice.find((d) => d.id === surgeryPick.dieId);
      if (!die) return;
      const price = shopItems.find((i) => i.kind === 'surgery' && i.op === pendingSurgery.op)?.price ?? 0;

      try {
        switch (pendingSurgery.op) {
          case 'potenziamento': potenziamento(die, surgeryPick.faceIndex, arg?.faceId); break;
          case 'innesto': innesto(die, surgeryPick.faceIndex, arg?.faceId ?? 'dmg2'); break;
          case 'incisione': incisione(die, surgeryPick.faceIndex, arg?.otherIndex ?? surgeryPick.faceIndex); break;
          case 'frattura': frattura(die, surgeryPick.faceIndex, arg?.otherIndex ?? 0); break;
        }
      } catch (e) {
        pushToast(String((e as Error).message), 'error');
        return;
      }

      run.loadout.gold -= price;
      pushToast(`${die.name}: operazione riuscita.`);
      bump({
        pendingSurgery: null,
        surgeryPick: null,
        sheetOpen: false,
        shopItems: shopItems.filter((i) => !(i.kind === 'surgery' && i.op === pendingSurgery.op)),
      });
    },

    cancelSurgery: () => bump({ pendingSurgery: null, surgeryPick: null }),

    toggleSheet: () => set((s) => ({ sheetOpen: !s.sheetOpen })),
    toggleLog: () => set((s) => ({ logOpen: !s.logOpen })),
    toggleFastDice: () => set((s) => ({ fastDice: !s.fastDice })),
    toast: pushToast,
  };

  function doAssign(uid: string, targetId: string, opts: AssignOpts): void {
    const { ctx } = get();
    if (!ctx) return;
    const veto = assignVeto(ctx, uid, targetId, opts);
    if (veto) {
      pushToast(veto, 'error');
      return;
    }
    assign(ctx, uid, targetId, opts);
    bump({ selectedUid: null, pending: null, pendingOpts: {} });
    if (ctx.state.phase === 'won' || ctx.state.phase === 'lost') settleCombat();
  }
});

// ─────────────────────────────────────────────────────────────
// Selettori d'appoggio (leggono lo stato mutabile del core)
// ─────────────────────────────────────────────────────────────

export function useCtx(): Ctx | null {
  return useGame((s) => s.ctx);
}

export function handOf(state: CombatState | null): RolledDie[] {
  return state ? state.hand.filter((r) => !r.assigned) : [];
}

export function assignedOf(state: CombatState | null): RolledDie[] {
  return state ? state.hand.filter((r) => r.assigned) : [];
}

export function dieOf(run: RunState | null, dieId: string): Die | undefined {
  return run?.loadout.dice.find((d) => d.id === dieId);
}

export function lastAssignment(state: CombatState | null): Assignment | null {
  return state?.lastAssignment ?? null;
}
