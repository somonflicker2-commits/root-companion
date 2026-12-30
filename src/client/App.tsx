import { type ReactElement, useEffect, useState } from 'react';
import type { FactionId } from '../shared/types';
import { HomeEntryView, RoomLobbyView } from './components/LobbyView';
import { PlayerGameScreen } from './components/PlayerGameScreen';
import { RulesModal } from './components/RulesModal';
import { TableTvView } from './components/TableTvView';
import { useRoomConnection } from './useRoomConnection';

function getInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem('root_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    return 'dark';
  }
  return 'dark';
}

export function App(): ReactElement {
  const isTableTvRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/table');

  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesFaction, setRulesFaction] = useState<FactionId | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('root_theme', theme);
    } catch (err) {
      console.warn('Theme save skipped:', err);
    }
  }, [theme]);

  const conn = useRoomConnection(false);

  if (isTableTvRoute) {
    return <TableTvView />;
  }

  const openRules = (faction?: FactionId | null) => {
    setRulesFaction(faction ?? null);
    setRulesOpen(true);
  };

  return (
    <>
      {!conn.gameState ? (
        <HomeEntryView
          connected={conn.connected}
          initialRoomCode={conn.roomCode}
          playerToken={conn.playerToken}
          errorRu={conn.errorRu}
          onSend={conn.send}
          onOpenRules={() => openRules(null)}
        />
      ) : conn.gameState.status === 'lobby' ? (
        <RoomLobbyView
          state={conn.gameState}
          yourPlayerId={conn.yourPlayerId ?? ''}
          lanInfo={conn.lanInfo}
          errorRu={conn.errorRu}
          onSend={conn.send}
          onLeave={conn.leaveRoomLocal}
          onOpenRules={() => openRules(null)}
        />
      ) : (
        <PlayerGameScreen
          state={conn.gameState}
          yourPlayerId={conn.yourPlayerId ?? ''}
          actions={conn.actions}
          undo={conn.undo}
          errorRu={conn.errorRu}
          onSend={conn.send}
          onOpenRules={openRules}
          onLeave={conn.leaveRoomLocal}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        />
      )}

      <RulesModal
        open={rulesOpen}
        initialFaction={rulesFaction}
        onClose={() => setRulesOpen(false)}
      />
    </>
  );
}
