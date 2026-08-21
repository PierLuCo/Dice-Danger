import { useGame } from './store/gameStore';
import CombatScreen from './render/ui/CombatScreen';
import CharacterSheet from './render/ui/CharacterSheet';
import DebugPanel from './render/ui/DebugPanel';
import {
  EndScreen,
  EvolutionScreen,
  MapParchment,
  RestScreen,
  RewardScreen,
  ShopScreen,
  TitleScreen,
  Toasts,
} from './render/ui/Screens';

export default function App() {
  const screen = useGame((s) => s.screen);
  useGame((s) => s.rev);

  const dragUid = useGame((s) => s.dragUid);
  const dragTargetId = useGame((s) => s.dragTargetId);
  const flight = useGame((s) => s.flight);
  const phase = useGame((s) => s.ctx?.state.phase ?? '-');

  /*
   * Gli attributi `data-*` qui sotto sono l'unico aggancio che i test end-to-end
   * hanno sullo stato: senza, l'unico modo per sapere se un dado è agganciato a
   * un bersaglio sarebbe guardare i pixel.
   */
  return (
    <div
      className="h-full w-full"
      data-drag={dragUid ?? ''}
      data-target={dragTargetId ?? ''}
      data-flight={flight?.uid ?? ''}
      data-phase={phase}
    >
      {screen === 'title' && <TitleScreen />}
      {screen === 'map' && <MapParchment />}
      {screen === 'combat' && <CombatScreen />}
      {screen === 'reward' && <RewardScreen />}
      {screen === 'shop' && <ShopScreen />}
      {screen === 'rest' && <RestScreen />}
      {screen === 'evolution' && <EvolutionScreen />}
      {screen === 'gameOver' && <EndScreen won={false} />}
      {screen === 'victory' && <EndScreen won />}
      <CharacterSheet />
      <DebugPanel />
      <Toasts />
    </div>
  );
}
