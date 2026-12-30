import { type ReactElement, useEffect, useState } from 'react';
import type { FactionId } from '../shared/types';
import { HomeEntryView, RoomLobbyView } from './components/LobbyView';
import { PlayerGameScreen } from './components/PlayerGameScreen';
import { ReplayTheaterView } from './components/ReplayTheaterView';
import { RulesModal } from './components/RulesModal';
import { TableTvView } from './components/TableTvView';
import { useRoomConnection } from './useRoomConnection';

export function App(): ReactElement {
  const isTableTvRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/table');

  const [replaysOpen, setReplaysOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname.startsWith('/replays'),
  );
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesFaction, setRulesFaction] = useState<FactionId | null>(null);
  const [offlineBanner, setOfflineBanner] = useState(false);

  const conn = useRoomConnection(false);

  useEffect(() => {
    document.documentElement.dataset.theme = 'parchment';
  }, []);

  useEffect(() => {
    if (conn.connected) {
      setOfflineBanner(false);
      return;
    }
    const timer = setTimeout(() => setOfflineBanner(true), 3000);
    return () => clearTimeout(timer);
  }, [conn.connected]);

  if (isTableTvRoute) {
    return <TableTvView />;
  }

  const openReplays = () => {
    setReplaysOpen(true);
  };

  const closeReplays = () => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/replays')) {
      window.history.replaceState(null, '', '/');
    }
    setReplaysOpen(false);
  };

  if (replaysOpen) {
    return <ReplayTheaterView onExitToHome={closeReplays} />;
  }

  const openRules = (faction?: FactionId | null) => {
    setRulesFaction(faction ?? null);
    setRulesOpen(true);
  };

  return (
    <>
      {offlineBanner && (
        <div className="offline-notice-bar" role="status">
          Нет связи с локальным сервером комнаты — переподключение...
        </div>
      )}

      {!conn.gameState ? (
        <HomeEntryView
          connected={conn.connected}
          initialRoomCode={conn.roomCode}
          playerToken={conn.playerToken}
          errorRu={conn.errorRu}
          onSend={conn.send}
          onOpenRules={() => openRules(null)}
          onOpenReplays={openReplays}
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
          onOpenReplays={openReplays}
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
          onOpenReplays={openReplays}
          onLeave={conn.leaveRoomLocal}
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
