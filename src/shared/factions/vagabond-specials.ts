import { FACTIONS, VAGABOND_ROLES } from '../constants';
import {
  getFactionWarriorCount,
  getPlayerByFaction,
  getTotalPiecesOfFaction,
} from '../board-rules';
import { startBattle } from '../combat';
import { nextId, randomInt } from '../rng';
import {
  appendLog,
  recordPhysicalOp,
  removeComponentFromClearing,
  removeWarriorsFromClearing,
} from '../state-helpers';
import type { ActionChoice, GameCommand, GameState, VagabondItem } from '../types';

export function appendVagabondRoleActions(
  state: GameState,
  vagFaction: 'vagabond' | 'vagabond2',
  cid: number,
  hasTorch: boolean,
  actions: ActionChoice[],
): void {
  const vag = state.factions[vagFaction]!;
  const curC = state.board.clearings[cid]!;
  const roleDef = VAGABOND_ROLES[vag.role];

  if (vag.role === 'thief') {
    for (const seat of state.players) {
      const f = seat.faction;
      if (!f || f === vagFaction || seat.hand.length === 0) continue;
      if (getTotalPiecesOfFaction(state, cid, f) > 0) {
        actions.push({
          id: `${vagFaction}_steal_${f}`,
          label: `Кража (Факел): украсть случайную карту у ${FACTIONS[f].shortRu}`,
          category: 'faction',
          legal: hasTorch,
          command: { type: 'VAGABOND_ROLE_SPECIAL', targetFaction: f },
          explanation: { summary: roleDef.specialNameRu, details: roleDef.specialDescRu, lawRef: '9.8' },
        });
      }
    }
  } else if (vag.role === 'tinker') {
    const pile = state.factions.lizards ? state.factions.lizards.lostSouls : state.discardPile;
    for (const card of pile) {
      if (card.suit === curC.suit || card.suit === 'bird') {
        actions.push({
          id: `${vagFaction}_daylabor_${card.id}`,
          label: `Подённая работа (Факел): забрать «${card.nameRu}» из сброса`,
          category: 'card',
          cardId: card.id,
          legal: hasTorch,
          command: { type: 'VAGABOND_ROLE_SPECIAL', cardId: card.id },
          explanation: { summary: roleDef.specialNameRu, details: roleDef.specialDescRu, lawRef: '9.8' },
        });
      }
    }
  } else if (vag.role === 'ranger') {
    if (vag.items.some((it) => it.damaged)) {
      actions.push({
        id: `${vagFaction}_hideout`,
        label: 'Укрытие (Факел): починить до 3 повреждённых предметов',
        category: 'faction',
        legal: hasTorch,
        command: { type: 'VAGABOND_ROLE_SPECIAL' },
        explanation: { summary: roleDef.specialNameRu, details: roleDef.specialDescRu, lawRef: '9.8' },
      });
    }
  } else if (vag.role === 'harrier') {
    for (const toC of Object.values(state.board.clearings)) {
      if (toC.id === cid || toC.tokens.some((t) => t.type === 'scorched_earth')) continue;
      actions.push({
        id: `${vagFaction}_glide_${toC.id}`,
        label: `Парение (Факел): перелететь на поляну №${toC.id}`,
        sublabel: toC.nameRu,
        category: 'map',
        toClearingId: toC.id,
        legal: hasTorch,
        command: { type: 'VAGABOND_ROLE_SPECIAL', toClearingId: toC.id },
        explanation: { summary: roleDef.specialNameRu, details: roleDef.specialDescRu, lawRef: '9.8' },
      });
    }
  } else if (vag.role === 'scoundrel') {
    actions.push({
      id: `${vagFaction}_scorched_${cid}`,
      label: `Выжженная земля (Факел): сжечь поляну №${cid} навсегда!`,
      sublabel: 'Факел уходит из игры, все чужие компоненты на поляне уничтожаются',
      category: 'faction',
      clearingId: cid,
      legal: hasTorch,
      command: { type: 'VAGABOND_ROLE_SPECIAL' },
      explanation: { summary: roleDef.specialNameRu, details: roleDef.specialDescRu, lawRef: '9.8' },
    });
  } else if (vag.role === 'vagrant') {
    const present = state.players
      .map((p) => p.faction)
      .filter((f): f is NonNullable<typeof f> => Boolean(f && f !== vagFaction && getTotalPiecesOfFaction(state, cid, f) > 0));
    for (const att of present) {
      if (att !== 'vagabond' && att !== 'vagabond2' && getFactionWarriorCount(curC, att) <= 0) continue;
      for (const def of present) {
        if (att === def) continue;
        actions.push({
          id: `${vagFaction}_instigate_${att}_${def}`,
          label: `Подстрекательство (Факел): стравить ${FACTIONS[att].shortRu} → ${FACTIONS[def].shortRu}`,
          category: 'faction',
          clearingId: cid,
          legal: hasTorch,
          command: { type: 'VAGABOND_ROLE_SPECIAL', faction: att, targetFaction: def },
          explanation: { summary: roleDef.specialNameRu, details: roleDef.specialDescRu, lawRef: '9.8' },
        });
      }
    }
  }
}

export function executeVagabondRoleSpecial(
  state: GameState,
  vagFaction: 'vagabond' | 'vagabond2',
  torch: VagabondItem,
  cmd: GameCommand,
): boolean {
  const vag = state.factions[vagFaction]!;
  const player = getPlayerByFaction(state, vagFaction);
  if (!player || vag.location.kind !== 'clearing') return false;
  const cid = vag.location.clearingId;
  const curC = state.board.clearings[cid]!;

  if (vag.role === 'thief' && cmd.targetFaction) {
    const tSeat = getPlayerByFaction(state, cmd.targetFaction);
    if (!tSeat || tSeat.hand.length === 0) return false;
    torch.exhausted = true;
    const rIdx = randomInt(tSeat.hand.length);
    const [stolen] = tSeat.hand.splice(rIdx, 1);
    if (stolen) player.hand.push(stolen);
    appendLog(state, vagFaction, `Вор крадёт случайную карту у ${FACTIONS[cmd.targetFaction].shortRu}!`, '9.8');
    return true;
  }
  if (vag.role === 'tinker' && cmd.cardId) {
    const pile = state.factions.lizards ? state.factions.lizards.lostSouls : state.discardPile;
    const idx = pile.findIndex((c) => c.id === cmd.cardId && (c.suit === curC.suit || c.suit === 'bird'));
    if (idx < 0) return false;
    torch.exhausted = true;
    const [picked] = pile.splice(idx, 1);
    if (picked) player.hand.push(picked);
    appendLog(state, vagFaction, `Механик забирает «${picked?.nameRu}» из сброса!`, '9.8');
    return true;
  }
  if (vag.role === 'ranger') {
    torch.exhausted = true;
    let rep = 3;
    for (const it of vag.items) {
      if (it.damaged && rep > 0) {
        it.damaged = false;
        rep -= 1;
      }
    }
    appendLog(state, vagFaction, 'Следопыт чинит до 3 предметов в Укрытии.', '9.8');
    return true;
  }
  if (vag.role === 'harrier' && cmd.toClearingId) {
    const toC = state.board.clearings[cmd.toClearingId];
    if (!toC || toC.tokens.some((t) => t.type === 'scorched_earth')) return false;
    torch.exhausted = true;
    vag.location = { kind: 'clearing', clearingId: toC.id };
    recordPhysicalOp(state, {
      faction: vagFaction,
      kind: 'move_vagabond',
      titleRu: `Перенеси ${FACTIONS[vagFaction].shortRu} (Парение) на поляну №${toC.id}`,
      detailRu: toC.nameRu,
      fromClearingId: cid,
      toClearingId: toC.id,
    });
    return true;
  }
  if (vag.role === 'scoundrel') {
    const tIdx = vag.items.findIndex((it) => it.id === torch.id);
    if (tIdx >= 0) vag.items.splice(tIdx, 1);
    for (const seat of state.players) {
      const f = seat.faction;
      if (!f || f === vagFaction) continue;
      if (f !== 'vagabond' && f !== 'vagabond2') {
        const w = getFactionWarriorCount(curC, f);
        if (w > 0) removeWarriorsFromClearing(state, cid, f, w, vagFaction);
      }
    }
    for (const b of [...curC.buildings]) {
      if (b.faction !== 'neutral') removeComponentFromClearing(state, cid, 'building', b.id, vagFaction);
    }
    for (const t of [...curC.tokens]) {
      if (t.faction !== 'neutral') removeComponentFromClearing(state, cid, 'token', t.id, vagFaction);
    }
    for (const pl of [...curC.plots]) removeComponentFromClearing(state, cid, 'plot', pl.id, vagFaction);
    curC.tokens.push({ id: nextId('scorched'), faction: vagFaction, type: 'scorched_earth' });
    appendLog(state, vagFaction, `ВЫЖЖЕННАЯ ЗЕМЛЯ! Разбойник навсегда выжигает поляну №${cid}!`, '9.8');
    return true;
  }
  if (vag.role === 'vagrant' && cmd.faction && cmd.targetFaction) {
    torch.exhausted = true;
    return startBattle(state, cid, cmd.faction, cmd.targetFaction, { instigator: vagFaction });
  }
  return false;
}
