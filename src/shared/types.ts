export type ClearingSuit = 'fox' | 'rabbit' | 'mouse';
export type CardSuit = ClearingSuit | 'bird';
export type CraftCostSuit = ClearingSuit | 'any';

export type FactionId =
  | 'cats'
  | 'eyrie'
  | 'alliance'
  | 'vagabond'
  | 'vagabond2'
  | 'lizards'
  | 'riverfolk'
  | 'duchy'
  | 'corvids'
  | 'hundreds'
  | 'keepers';

export type VagabondRoleId =
  | 'thief'
  | 'tinker'
  | 'ranger'
  | 'vagrant'
  | 'arbiter'
  | 'scoundrel'
  | 'adventurer'
  | 'ronin'
  | 'harrier';

export type MapId = 'autumn' | 'winter' | 'lake' | 'mountain';
export type DeckType = 'standard' | 'exiles';
export type SetupMode = 'standard' | 'adset';
export type TableMode = 'digital' | 'physical_board';
export type TurnPhase = 'birdsong' | 'daylight' | 'evening';

export type ItemType =
  | 'boots'
  | 'bag'
  | 'crossbow'
  | 'hammer'
  | 'sword'
  | 'tea'
  | 'coin'
  | 'torch';

export type CraftableItemType = Exclude<ItemType, 'torch'>;

export type BuildingType =
  | 'sawmill'
  | 'workshop'
  | 'recruiter'
  | 'roost'
  | 'base_fox'
  | 'base_rabbit'
  | 'base_mouse'
  | 'garden_fox'
  | 'garden_rabbit'
  | 'garden_mouse'
  | 'citadel'
  | 'market'
  | 'stronghold'
  | 'waystation_figure'
  | 'waystation_tablet'
  | 'waystation_jewelry'
  | 'ruin';

export type TokenType =
  | 'keep'
  | 'wood'
  | 'sympathy'
  | 'tradepost_fox'
  | 'tradepost_rabbit'
  | 'tradepost_mouse'
  | 'tunnel'
  | 'mob'
  | 'scorched_earth';

export type CorvidPlotType = 'bomb' | 'snare' | 'extortion' | 'raid';
export type RelicType = 'figure' | 'tablet' | 'jewelry';
export type WaystationPairId = 'figure_tablet' | 'tablet_jewelry' | 'jewelry_figure';

export type EyrieLeaderId = 'builder' | 'charismatic' | 'commander' | 'despot';
export type EyrieDecreeColumn = 'recruit' | 'move' | 'battle' | 'build';

export type DuchyRank = 'squire' | 'noble' | 'lord';
export type DuchyMinisterId =
  | 'foremole'
  | 'captain'
  | 'marshal'
  | 'brigadier'
  | 'banker'
  | 'mayor'
  | 'duchess'
  | 'baron'
  | 'earl';

export type HundredsMoodId =
  | 'stubborn'
  | 'wrathful'
  | 'bitter'
  | 'grandiose'
  | 'relentless'
  | 'rowdy'
  | 'lavish'
  | 'jubilant';

export type KeepersRetinueColumn = 'move' | 'battle_delve' | 'move_recover';

export interface DeckCard {
  id: string;
  effectId: string;
  nameRu: string;
  suit: CardSuit;
  kind: 'item' | 'persistent' | 'immediate' | 'ambush' | 'dominance';
  craftCost: CraftCostSuit[];
  itemReward?: CraftableItemType;
  vpReward?: number;
  textRu: string;
  lawRef: string;
  hidden?: boolean;
}

export interface QuestCard {
  id: string;
  nameRu: string;
  suit: ClearingSuit;
  items: [ItemType, ItemType];
  hidden?: boolean;
}

export interface RelicPiece {
  id: string;
  relicType: RelicType;
  value: 1 | 2 | 3;
  revealed: boolean;
  carrierFaction?: FactionId;
}

export interface PlotPiece {
  id: string;
  plotType: CorvidPlotType | 'hidden';
  revealed: boolean;
}

export interface BuildingPiece {
  id: string;
  faction: FactionId | 'neutral';
  type: BuildingType;
  waystationPair?: WaystationPairId;
  ruinItems?: ItemType[];
  ruinCount?: number;
}

export interface TokenPiece {
  id: string;
  faction: FactionId | 'neutral';
  type: TokenType;
}

export interface ClearingState {
  id: number;
  nameRu: string;
  x: number;
  y: number;
  suit: ClearingSuit;
  isCorner: boolean;
  oppositeCornerId?: number;
  isCoastal?: boolean;
  buildingSlots: number;
  hasStartingRuin: boolean;
  warriors: Partial<Record<FactionId, number>>;
  warlord: boolean;
  buildings: BuildingPiece[];
  tokens: TokenPiece[];
  plots: PlotPiece[];
  relics: RelicPiece[];
}

export interface ForestState {
  id: string;
  nameRu: string;
  x: number;
  y: number;
  adjacentClearings: number[];
  adjacentForests: string[];
  relics: RelicPiece[];
}

export interface PathEdge {
  from: number;
  to: number;
  closed: boolean;
}

export interface RiverEdge {
  from: number;
  to: number;
}

export interface BoardState {
  mapId: MapId;
  clearings: Record<number, ClearingState>;
  forests: Record<string, ForestState>;
  paths: PathEdge[];
  rivers: RiverEdge[];
  ferryClearingId: number | null;
  ferryUsedByThisTurn: FactionId[];
  towerClearingId: number | null;
}

export type VagabondLocation =
  | { kind: 'clearing'; clearingId: number }
  | { kind: 'forest'; forestId: string };

export interface VagabondItem {
  id: string;
  type: ItemType;
  exhausted: boolean;
  damaged: boolean;
  onTrack: boolean;
}

export type RelationshipLevel = 'indifferent' | 'cordial' | 'allied' | 'hostile';

export interface CatsFactionState {
  woodSupply: number;
  warriorSupply: number;
  buildingsPlaced: { sawmill: number; workshop: number; recruiter: number };
  workshopsUsedClearings: number[];
  recruitedThisTurn: boolean;
  actionsLeft: number;
  marchSourceClearing: number | null;
  marchMovesLeft: number;
  birdsongWoodRemaining: number;
}

export interface EyrieFactionState {
  warriorSupply: number;
  roostsPlaced: number;
  leader: EyrieLeaderId | null;
  availableLeaders: EyrieLeaderId[];
  decree: Record<EyrieDecreeColumn, DeckCard[]>;
  addedToDecreeThisTurn: number;
  birdAddedToDecreeThisTurn: boolean;
  decreeColumnIndex: number;
  usedDecreeCardIds: string[];
  roostsUsedClearings: number[];
  craftedThisTurn: boolean;
}

export interface AllianceFactionState {
  warriorSupply: number;
  officers: number;
  supporters: DeckCard[];
  sympathyPlaced: number;
  basesBuilt: Record<ClearingSuit, boolean>;
  sympathyUsedClearings: number[];
  militaryOpsLeft: number;
  birdsongStep: 'revolt' | 'spread';
}

export interface VagabondFactionState {
  role: VagabondRoleId;
  location: VagabondLocation;
  items: VagabondItem[];
  relations: Partial<Record<FactionId, RelationshipLevel>>;
  aidCountThisTurn: Partial<Record<FactionId, number>>;
  slippedThisTurn: boolean;
  improvisedThisTurn: boolean;
  questsCompleted: Record<ClearingSuit, number>;
}

export interface RiverfolkFactionState {
  warriorSupply: number;
  prices: { handCard: 1 | 2 | 3 | 4; riverboats: 1 | 2 | 3 | 4; mercenaries: 1 | 2 | 3 | 4 };
  payments: FactionId[];
  funds: FactionId[];
  committed: FactionId[];
  tradepostsPlaced: Record<ClearingSuit, number>;
  tradepostsDestroyed: Record<ClearingSuit, number>;
  emptyTracksUsedForCraft: Record<ClearingSuit, number>;
  eveningPricesSet: boolean;
}

export interface LizardsFactionState {
  warriorSupply: number;
  acolyteCount: number;
  outcastSuit: ClearingSuit;
  hatedOutcast: boolean;
  gardensPlaced: Record<ClearingSuit, number>;
  lostSouls: DeckCard[];
  revealedCards: DeckCard[];
  scoredSuitsThisTurn: Record<ClearingSuit, boolean>;
  gardensUsedClearings: number[];
}

export interface DuchyFactionState {
  warriorSupply: number;
  burrowWarriors: number;
  buildingsPlaced: { citadel: number; market: number };
  tunnelsPlaced: number;
  ministersSwayed: DuchyMinisterId[];
  ministersUsedThisTurn: DuchyMinisterId[];
  crownsAvailable: Record<DuchyRank, number>;
  revealedCards: DeckCard[];
  assemblyActionsLeft: number;
  swayedThisTurn: boolean;
  buildingsUsedIds: string[];
  dayStage: 'craft_and_assembly' | 'parliament' | 'sway';
}

export interface CorvidsFactionState {
  warriorSupply: number;
  plotReserve: Record<CorvidPlotType, number>;
  recruitedThisTurn: boolean;
  actionsLeft: number;
  plotsPlacedThisTurn: number;
  plotsUsedIds: string[];
  birdsongStage: 'craft' | 'flip' | 'recruit';
  eveningExertUsed: boolean;
}

export interface HundredsFactionState {
  warriorSupply: number;
  warlordOnBoard: boolean;
  strongholdsPlaced: number;
  mobsPlaced: number;
  mood: HundredsMoodId;
  hoardItems: CraftableItemType[];
  commandLeft: number;
  prowessLeft: number;
  advanceState: 'ready' | 'may_battle' | 'relentless_bonus';
  strongholdsUsedClearings: number[];
  birdsongStage: 'raze' | 'recruit' | 'anoint' | 'mood';
  dayStage: 'craft' | 'first_phase' | 'second_phase';
  jubilantRollsLeft: number;
}

export interface KeepersFactionState {
  warriorSupply: number;
  retinue: Record<KeepersRetinueColumn, DeckCard[]>;
  retinueColumnIndex: number;
  usedRetinueCardIds: string[];
  waystationsAvailable: WaystationPairId[];
  encampedClearings: number[];
  decampedClearings: number[];
  recoveredBoard: Record<RelicType, Array<RelicPiece | null>>;
  stationsUsedIds: string[];
  birdsongStage: 'encamp' | 'decamp' | 'recruit';
  eveningStage: 'live_off_land' | 'retinue_edit' | 'draw';
}

export interface FactionStateMap {
  cats?: CatsFactionState;
  eyrie?: EyrieFactionState;
  alliance?: AllianceFactionState;
  vagabond?: VagabondFactionState;
  vagabond2?: VagabondFactionState;
  riverfolk?: RiverfolkFactionState;
  lizards?: LizardsFactionState;
  duchy?: DuchyFactionState;
  corvids?: CorvidsFactionState;
  hundreds?: HundredsFactionState;
  keepers?: KeepersFactionState;
}

export type BattleStage =
  | 'defender_ambush_window'
  | 'attacker_counter_ambush'
  | 'pre_roll_effects'
  | 'assign_hits_attacker'
  | 'assign_hits_defender';

export interface ActiveBattle {
  clearingId: number;
  attacker: FactionId;
  defender: FactionId;
  allyFaction: FactionId | null;
  instigator: FactionId | null;
  arbiterEnlisted: boolean;
  arbiterOffered: boolean;
  lootingDeclared: boolean;
  stage: BattleStage;
  ambushPlayedCard: DeckCard | null;
  ambushDeadlineMs: number;
  rolledDice: [number, number] | null;
  attackerBrutalTactics: boolean;
  attackerArmorersUsed: boolean;
  defenderArmorersUsed: boolean;
  defenderSappersUsed: boolean;
  roninSwiftStrikeUsed: boolean;
  pendingHitsToAttacker: number;
  pendingHitsToDefender: number;
  buildingsOrTokensRemovedByAttacker: number;
}

export type PendingInterrupt =
  | {
      kind: 'field_hospital';
      faction: 'cats';
      clearingId: number;
      warriorsLost: number;
    }
  | {
      kind: 'outrage_pay';
      offender: FactionId;
      suit: ClearingSuit;
      clearingId: number;
    }
  | {
      kind: 'price_of_failure';
      faction: 'duchy';
      highestRankMinisters: DuchyMinisterId[];
    }
  | {
      kind: 'discard_to_limit';
      faction: FactionId;
      limit: number;
    }
  | {
      kind: 'choose_plunder_item';
      attacker: FactionId;
      victim: FactionId;
    };

export interface PlayerSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  connected: boolean;
  isHost: boolean;
  faction: FactionId | null;
  score: number;
  dominanceSuit: CardSuit | null;
  coalitionWith: FactionId | null;
  hand: DeckCard[];
  craftedCards: DeckCard[];
  usedPersistentIdsThisTurn: string[];
  craftedItems: CraftableItemType[];
  riverfolkServices: {
    purchasedThisTurn: number;
    riverboatsActive: boolean;
    mercenariesActive: boolean;
    buyingFinished: boolean;
  };
}

export interface SetupDraftState {
  mode: SetupMode;
  stage:
    | 'choose_factions'
    | 'adset_deal_and_map'
    | 'adset_draft_and_place'
    | 'standard_place_factions'
    | 'discard_to_three'
    | 'complete';
  factionPool: FactionId[];
  lockedMilitantFaction: FactionId | null;
  setupOrderFactions: FactionId[];
  currentSetupIndex: number;
  subStep: string;
  selectedCornerClearings: number[];
}

export type PhysicalOpKind =
  | 'move_warriors'
  | 'place_warriors'
  | 'remove_warriors'
  | 'place_building'
  | 'remove_building'
  | 'place_token'
  | 'remove_token'
  | 'flip_plot'
  | 'place_relic'
  | 'remove_relic'
  | 'move_vagabond'
  | 'move_ferry'
  | 'open_path'
  | 'place_warlord';

export interface PhysicalDeltaOp {
  id: string;
  turn: number;
  faction: FactionId;
  kind: PhysicalOpKind;
  titleRu: string;
  detailRu: string;
  fromClearingId?: number;
  toClearingId?: number;
  forestId?: string;
  count?: number;
  pieceLabelRu?: string;
  checked: boolean;
}

export interface GameLogEntry {
  id: string;
  timestamp: number;
  turn: number;
  faction: FactionId | null;
  textRu: string;
  lawRef?: string;
}

export interface GameOptions {
  mapId: MapId;
  deckType: DeckType;
  setupMode: SetupMode;
  tableMode: TableMode;
  turnTimerSeconds: number;
  ambushWindowSeconds: number;
  enabledExpansions: {
    riverfolk: boolean;
    underworld: boolean;
    marauder: boolean;
    vagabondPack: boolean;
    exilesDeck: boolean;
  };
}

export interface GameState {
  roomCode: string;
  status: 'lobby' | 'setup' | 'playing' | 'finished';
  options: GameOptions;
  players: PlayerSeat[];
  turn: number;
  round: number;
  activeFaction: FactionId | null;
  phase: TurnPhase;
  turnStartedAt: number;
  winnerFactions: FactionId[];
  victoryReasonRu: string | null;
  board: BoardState;
  deck: DeckCard[];
  discardPile: DeckCard[];
  availableDominance: DeckCard[];
  itemSupply: Record<CraftableItemType, number>;
  coffinMakersWarriors: Partial<Record<FactionId, number>>;
  activeQuests: QuestCard[];
  questDeck: QuestCard[];
  factions: FactionStateMap;
  setup: SetupDraftState;
  battle: ActiveBattle | null;
  interrupts: PendingInterrupt[];
  revealedHandsTo: Partial<Record<FactionId, FactionId[]>>;
  physicalOpsThisTurn: PhysicalDeltaOp[];
  physicalSetupGuideDismissed: boolean;
  log: GameLogEntry[];
}

export interface RuleExplanation {
  summary: string;
  details: string;
  lawRef: string;
}

export interface GameCommand {
  type: string;
  faction?: FactionId;
  clearingId?: number;
  toClearingId?: number;
  forestId?: string;
  targetFaction?: FactionId;
  cardId?: string;
  cardIds?: string[];
  count?: number;
  buildingType?: BuildingType;
  tokenType?: TokenType;
  plotType?: CorvidPlotType;
  suit?: CardSuit;
  leaderId?: EyrieLeaderId;
  decreeColumn?: EyrieDecreeColumn;
  retinueColumn?: KeepersRetinueColumn;
  ministerId?: DuchyMinisterId;
  rank?: DuchyRank;
  moodId?: HundredsMoodId;
  roleId?: VagabondRoleId;
  itemType?: ItemType;
  itemId?: string;
  questId?: string;
  questReward?: 'vp' | 'cards';
  waystationPair?: WaystationPairId;
  waystationSide?: RelicType;
  relicId?: string;
  serviceType?: 'handCard' | 'riverboats' | 'mercenaries';
  price?: 1 | 2 | 3 | 4;
  flag?: boolean;
  pieceId?: string;
}

export interface ActionChoice {
  id: string;
  label: string;
  sublabel?: string;
  category: 'phase' | 'faction' | 'card' | 'map' | 'reaction' | 'setup' | 'service';
  clearingId?: number;
  toClearingId?: number;
  cardId?: string;
  legal: boolean;
  command: GameCommand;
  explanation: RuleExplanation;
}
