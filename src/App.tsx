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

  return (
    <div className="h-full w-full">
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
