import { shuffleArray } from './rng';
import type {
  BoardState,
  ClearingState,
  ClearingSuit,
  ForestState,
  MapId,
  PathEdge,
  RiverEdge,
} from './types';

interface ClearingTemplate {
  id: number;
  nameRu: string;
  x: number;
  y: number;
  defaultSuit: ClearingSuit;
  isCorner: boolean;
  oppositeCornerId?: number;
  isCoastal?: boolean;
  buildingSlots: number;
  hasStartingRuin: boolean;
}

interface ForestTemplate {
  id: string;
  nameRu: string;
  x: number;
  y: number;
  adjacentClearings: number[];
  adjacentForests: string[];
}

interface MapBlueprint {
  mapId: MapId;
  randomSuits: boolean;
  clearings: ClearingTemplate[];
  forests: ForestTemplate[];
  paths: Array<{ from: number; to: number; closed?: boolean }>;
  rivers: RiverEdge[];
  ferryStartClearingId: number | null;
  towerClearingId: number | null;
}

const AUTUMN_BLUEPRINT: MapBlueprint = {
  mapId: 'autumn',
  randomSuits: false,
  clearings: [
    { id: 1, nameRu: 'Северо-западный форт', x: 14, y: 15, defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 1, hasStartingRuin: false },
    { id: 2, nameRu: 'Северо-восточный брод', x: 86, y: 18, defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 4, buildingSlots: 2, hasStartingRuin: false },
    { id: 3, nameRu: 'Юго-восточная опушка', x: 86, y: 84, defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 1, buildingSlots: 2, hasStartingRuin: false },
    { id: 4, nameRu: 'Юго-западное устье', x: 14, y: 83, defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 2, buildingSlots: 1, hasStartingRuin: false },
    { id: 5, nameRu: 'Северный тракт', x: 50, y: 13, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 6, nameRu: 'Старое святилище', x: 37, y: 36, defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 7, nameRu: 'Западная чаща', x: 13, y: 49, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 8, nameRu: 'Речные руины', x: 35, y: 63, defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 9, nameRu: 'Центральная переправа', x: 63, y: 43, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 10, nameRu: 'Восточный хребет', x: 87, y: 52, defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 11, nameRu: 'Разорённый посад', x: 62, y: 71, defaultSuit: 'mouse', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 12, nameRu: 'Южная тропа', x: 42, y: 87, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
  ],
  paths: [
    { from: 1, to: 5 },
    { from: 1, to: 6 },
    { from: 1, to: 7 },
    { from: 5, to: 2 },
    { from: 5, to: 6 },
    { from: 2, to: 9 },
    { from: 2, to: 10 },
    { from: 6, to: 7 },
    { from: 6, to: 9 },
    { from: 7, to: 4 },
    { from: 7, to: 8 },
    { from: 8, to: 4 },
    { from: 8, to: 12 },
    { from: 8, to: 11 },
    { from: 9, to: 10 },
    { from: 9, to: 11 },
    { from: 10, to: 11 },
    { from: 10, to: 3 },
    { from: 11, to: 3 },
    { from: 11, to: 12 },
    { from: 12, to: 3 },
    { from: 4, to: 12 },
  ],
  rivers: [
    { from: 4, to: 8 },
    { from: 8, to: 9 },
    { from: 9, to: 5 },
    { from: 5, to: 2 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Волчий бор', x: 31, y: 21, adjacentClearings: [1, 5, 6], adjacentForests: ['f2', 'f3'] },
    { id: 'f2', nameRu: 'Медовая роща', x: 63, y: 25, adjacentClearings: [5, 2, 9, 6], adjacentForests: ['f1', 'f4', 'f5'] },
    { id: 'f3', nameRu: 'Мшистый лог', x: 22, y: 38, adjacentClearings: [1, 6, 7], adjacentForests: ['f1', 'f4'] },
    { id: 'f4', nameRu: 'Сердце леса', x: 47, y: 52, adjacentClearings: [6, 7, 8, 11, 9], adjacentForests: ['f2', 'f3', 'f5', 'f6', 'f7'] },
    { id: 'f5', nameRu: 'Ясеневый склон', x: 76, y: 41, adjacentClearings: [2, 9, 10], adjacentForests: ['f2', 'f4', 'f7'] },
    { id: 'f6', nameRu: 'Тихая заводь', x: 23, y: 69, adjacentClearings: [7, 8, 4, 12], adjacentForests: ['f4', 'f7'] },
    { id: 'f7', nameRu: 'Южная дубрава', x: 66, y: 80, adjacentClearings: [8, 11, 10, 3, 12], adjacentForests: ['f4', 'f5', 'f6'] },
  ],
  ferryStartClearingId: null,
  towerClearingId: null,
};

const WINTER_BLUEPRINT: MapBlueprint = {
  mapId: 'winter',
  randomSuits: true,
  clearings: [
    { id: 1, nameRu: 'Ледяной бастион', x: 14, y: 16, defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 1, hasStartingRuin: false },
    { id: 2, nameRu: 'Северный маяк', x: 86, y: 16, defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 4, buildingSlots: 1, hasStartingRuin: false },
    { id: 3, nameRu: 'Южный форпост', x: 86, y: 84, defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 1, buildingSlots: 2, hasStartingRuin: false },
    { id: 4, nameRu: 'Морозный причал', x: 14, y: 84, defaultSuit: 'fox', isCorner: true, oppositeCornerId: 2, buildingSlots: 2, hasStartingRuin: false },
    { id: 5, nameRu: 'Снежный кряж', x: 38, y: 15, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 6, nameRu: 'Белая падь', x: 62, y: 15, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 7, nameRu: 'Западный лёд', x: 14, y: 49, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 8, nameRu: 'Замёрзшие руины', x: 38, y: 46, defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 9, nameRu: 'Восточная полынья', x: 62, y: 46, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 10, nameRu: 'Восточный обрыв', x: 86, y: 49, defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 11, nameRu: 'Юго-западный скит', x: 38, y: 78, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 12, nameRu: 'Юго-восточный стан', x: 62, y: 78, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
  ],
  paths: [
    { from: 1, to: 5 },
    { from: 1, to: 7 },
    { from: 5, to: 6 },
    { from: 5, to: 8 },
    { from: 6, to: 2 },
    { from: 6, to: 9 },
    { from: 2, to: 10 },
    { from: 7, to: 8 },
    { from: 7, to: 4 },
    { from: 7, to: 11 },
    { from: 10, to: 9 },
    { from: 10, to: 12 },
    { from: 10, to: 3 },
    { from: 4, to: 11 },
    { from: 11, to: 8 },
    { from: 11, to: 12 },
    { from: 12, to: 9 },
    { from: 12, to: 3 },
  ],
  rivers: [
    { from: 7, to: 8 },
    { from: 8, to: 9 },
    { from: 9, to: 10 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Северо-западный ельник', x: 25, y: 30, adjacentClearings: [1, 5, 8, 7], adjacentForests: ['f2'] },
    { id: 'f2', nameRu: 'Студёная пуща', x: 50, y: 29, adjacentClearings: [5, 6, 9, 8], adjacentForests: ['f1', 'f3'] },
    { id: 'f3', nameRu: 'Северо-восточный бор', x: 75, y: 30, adjacentClearings: [6, 2, 10, 9], adjacentForests: ['f2'] },
    { id: 'f4', nameRu: 'Западный сугроб', x: 24, y: 67, adjacentClearings: [7, 11, 4], adjacentForests: ['f5'] },
    { id: 'f5', nameRu: 'Южная просека', x: 50, y: 64, adjacentClearings: [7, 8, 9, 10, 12, 11], adjacentForests: ['f4', 'f6'] },
    { id: 'f6', nameRu: 'Восточный наст', x: 76, y: 67, adjacentClearings: [10, 3, 12], adjacentForests: ['f5'] },
  ],
  ferryStartClearingId: null,
  towerClearingId: null,
};

const LAKE_BLUEPRINT: MapBlueprint = {
  mapId: 'lake',
  randomSuits: true,
  clearings: [
    { id: 1, nameRu: 'Западный мыс', x: 14, y: 16, defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 2, hasStartingRuin: false },
    { id: 2, nameRu: 'Северная гавань', x: 85, y: 16, defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 4, isCoastal: true, buildingSlots: 1, hasStartingRuin: false },
    { id: 3, nameRu: 'Восточный утёс', x: 86, y: 84, defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 1, buildingSlots: 1, hasStartingRuin: false },
    { id: 4, nameRu: 'Камышовый залив', x: 15, y: 84, defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 2, isCoastal: true, buildingSlots: 1, hasStartingRuin: false },
    { id: 5, nameRu: 'Северный перевал', x: 47, y: 14, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 6, nameRu: 'Северный пирс', x: 54, y: 34, defaultSuit: 'fox', isCorner: false, isCoastal: true, buildingSlots: 2, hasStartingRuin: true },
    { id: 7, nameRu: 'Западная роща', x: 14, y: 50, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 8, nameRu: 'Западная пристань', x: 35, y: 51, defaultSuit: 'rabbit', isCorner: false, isCoastal: true, buildingSlots: 3, hasStartingRuin: true },
    { id: 9, nameRu: 'Восточный берег', x: 69, y: 52, defaultSuit: 'fox', isCorner: false, isCoastal: true, buildingSlots: 3, hasStartingRuin: true },
    { id: 10, nameRu: 'Дальний кряж', x: 88, y: 49, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 11, nameRu: 'Южная бухта', x: 51, y: 69, defaultSuit: 'fox', isCorner: false, isCoastal: true, buildingSlots: 2, hasStartingRuin: true },
    { id: 12, nameRu: 'Южный тракт', x: 56, y: 88, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
  ],
  paths: [
    { from: 1, to: 5 },
    { from: 1, to: 7 },
    { from: 1, to: 8 },
    { from: 5, to: 2 },
    { from: 5, to: 6 },
    { from: 2, to: 6 },
    { from: 2, to: 9 },
    { from: 2, to: 10 },
    { from: 6, to: 8 },
    { from: 6, to: 9 },
    { from: 7, to: 8 },
    { from: 7, to: 4 },
    { from: 8, to: 4 },
    { from: 8, to: 11 },
    { from: 9, to: 10 },
    { from: 9, to: 11 },
    { from: 10, to: 3 },
    { from: 11, to: 4 },
    { from: 11, to: 12 },
    { from: 11, to: 3 },
    { from: 4, to: 12 },
    { from: 12, to: 3 },
  ],
  rivers: [
    { from: 2, to: 6 },
    { from: 6, to: 8 },
    { from: 8, to: 4 },
    { from: 4, to: 11 },
    { from: 11, to: 9 },
    { from: 9, to: 2 },
    { from: 6, to: 9 },
    { from: 8, to: 11 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Сосновый берег', x: 32, y: 26, adjacentClearings: [1, 5, 6, 8], adjacentForests: ['f2', 'f3'] },
    { id: 'f2', nameRu: 'Плёсовый лес', x: 67, y: 22, adjacentClearings: [5, 2, 6], adjacentForests: ['f1', 'f4'] },
    { id: 'f3', nameRu: 'Западный камыш', x: 22, y: 45, adjacentClearings: [1, 8, 7], adjacentForests: ['f1', 'f5'] },
    { id: 'f4', nameRu: 'Озёрная грива', x: 78, y: 36, adjacentClearings: [2, 9, 10], adjacentForests: ['f2', 'f6'] },
    { id: 'f5', nameRu: 'Тихий омут', x: 22, y: 67, adjacentClearings: [7, 8, 4], adjacentForests: ['f3', 'f7'] },
    { id: 'f6', nameRu: 'Восточный яр', x: 78, y: 69, adjacentClearings: [9, 10, 3, 11], adjacentForests: ['f4', 'f7'] },
    { id: 'f7', nameRu: 'Южное побережье', x: 46, y: 80, adjacentClearings: [4, 11, 3, 12], adjacentForests: ['f5', 'f6'] },
  ],
  ferryStartClearingId: 4,
  towerClearingId: null,
};

const MOUNTAIN_BLUEPRINT: MapBlueprint = {
  mapId: 'mountain',
  randomSuits: true,
  clearings: [
    { id: 1, nameRu: 'Западная цитадель', x: 14, y: 16, defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 2, hasStartingRuin: false },
    { id: 2, nameRu: 'Восточный пик', x: 86, y: 16, defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 4, buildingSlots: 2, hasStartingRuin: false },
    { id: 3, nameRu: 'Южный бастион', x: 86, y: 84, defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 1, buildingSlots: 2, hasStartingRuin: false },
    { id: 4, nameRu: 'Долинный лагерь', x: 14, y: 84, defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 2, buildingSlots: 2, hasStartingRuin: false },
    { id: 5, nameRu: 'Северный уступ', x: 48, y: 15, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 6, nameRu: 'Горная шахта', x: 33, y: 38, defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 7, nameRu: 'Западный карниз', x: 13, y: 50, defaultSuit: 'mouse', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 8, nameRu: 'Каменный завал', x: 34, y: 66, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 9, nameRu: 'Башня перевала', x: 54, y: 49, defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 10, nameRu: 'Восточный склон', x: 86, y: 50, defaultSuit: 'fox', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 11, nameRu: 'Рудный двор', x: 68, y: 66, defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 12, nameRu: 'Южная расселина', x: 50, y: 86, defaultSuit: 'rabbit', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
  ],
  paths: [
    { from: 1, to: 5 },
    { from: 1, to: 7 },
    { from: 1, to: 6, closed: true },
    { from: 5, to: 2 },
    { from: 5, to: 6 },
    { from: 5, to: 9, closed: true },
    { from: 2, to: 10 },
    { from: 2, to: 9 },
    { from: 6, to: 7 },
    { from: 6, to: 9 },
    { from: 6, to: 8, closed: true },
    { from: 7, to: 4 },
    { from: 7, to: 8 },
    { from: 8, to: 4 },
    { from: 8, to: 12 },
    { from: 8, to: 9, closed: true },
    { from: 9, to: 11 },
    { from: 9, to: 10, closed: true },
    { from: 10, to: 3 },
    { from: 10, to: 11 },
    { from: 11, to: 3 },
    { from: 11, to: 12, closed: true },
    { from: 12, to: 4 },
    { from: 12, to: 3 },
  ],
  rivers: [
    { from: 5, to: 9 },
    { from: 9, to: 11 },
    { from: 11, to: 3 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Кедровый уступ', x: 29, y: 23, adjacentClearings: [1, 5, 6], adjacentForests: ['f2', 'f3'] },
    { id: 'f2', nameRu: 'Орлиное плато', x: 64, y: 25, adjacentClearings: [5, 2, 9], adjacentForests: ['f1', 'f4', 'f5'] },
    { id: 'f3', nameRu: 'Тёмное ущелье', x: 22, y: 46, adjacentClearings: [1, 6, 7], adjacentForests: ['f1', 'f4', 'f6'] },
    { id: 'f4', nameRu: 'Перевальный лес', x: 43, y: 51, adjacentClearings: [6, 8, 9], adjacentForests: ['f2', 'f3', 'f6', 'f7'] },
    { id: 'f5', nameRu: 'Скалистый бор', x: 76, y: 39, adjacentClearings: [2, 9, 10], adjacentForests: ['f2', 'f7'] },
    { id: 'f6', nameRu: 'Нижний лог', x: 23, y: 69, adjacentClearings: [7, 8, 4], adjacentForests: ['f3', 'f4', 'f7'] },
    { id: 'f7', nameRu: 'Каменная падь', x: 58, y: 73, adjacentClearings: [8, 9, 11, 10, 3, 12, 4], adjacentForests: ['f4', 'f5', 'f6'] },
  ],
  ferryStartClearingId: null,
  towerClearingId: 9,
};

const BLUEPRINTS: Record<MapId, MapBlueprint> = {
  autumn: AUTUMN_BLUEPRINT,
  winter: WINTER_BLUEPRINT,
  lake: LAKE_BLUEPRINT,
  mountain: MOUNTAIN_BLUEPRINT,
};

export function createInitialBoard(mapId: MapId, includeSecondRuinSet: boolean): BoardState {
  const bp = BLUEPRINTS[mapId];
  const suitPool: ClearingSuit[] = bp.randomSuits
    ? shuffleArray<ClearingSuit>([
        'fox',
        'fox',
        'fox',
        'fox',
        'rabbit',
        'rabbit',
        'rabbit',
        'rabbit',
        'mouse',
        'mouse',
        'mouse',
        'mouse',
      ])
    : bp.clearings.map((c) => c.defaultSuit);

  const ruinPool1 = shuffleArray(['boots', 'bag', 'hammer', 'sword'] as const);
  const ruinPool2 = includeSecondRuinSet
    ? shuffleArray(['boots', 'bag', 'hammer', 'sword'] as const)
    : [];
  let ruinIdx = 0;

  const clearings: Record<number, ClearingState> = {};
  bp.clearings.forEach((tpl, index) => {
    const suit = suitPool[index] ?? tpl.defaultSuit;
    const buildings = [];
    if (tpl.hasStartingRuin) {
      const items = [ruinPool1[ruinIdx]!];
      if (includeSecondRuinSet && ruinPool2[ruinIdx]) {
        items.push(ruinPool2[ruinIdx]!);
      }
      ruinIdx += 1;
      buildings.push({
        id: `ruin_${tpl.id}`,
        faction: 'neutral' as const,
        type: 'ruin' as const,
        ruinItems: items,
        ruinCount: items.length,
      });
    }
    clearings[tpl.id] = {
      id: tpl.id,
      nameRu: tpl.nameRu,
      x: tpl.x,
      y: tpl.y,
      suit,
      isCorner: tpl.isCorner,
      oppositeCornerId: tpl.oppositeCornerId,
      isCoastal: tpl.isCoastal,
      buildingSlots: tpl.buildingSlots,
      hasStartingRuin: tpl.hasStartingRuin,
      warriors: {},
      warlord: false,
      buildings,
      tokens: [],
      plots: [],
      relics: [],
    };
  });

  const forests: Record<string, ForestState> = {};
  for (const f of bp.forests) {
    forests[f.id] = {
      id: f.id,
      nameRu: f.nameRu,
      x: f.x,
      y: f.y,
      adjacentClearings: [...f.adjacentClearings],
      adjacentForests: [...f.adjacentForests],
      relics: [],
    };
  }

  const paths: PathEdge[] = bp.paths.map((p) => ({
    from: p.from,
    to: p.to,
    closed: Boolean(p.closed),
  }));

  return {
    mapId,
    clearings,
    forests,
    paths,
    rivers: bp.rivers.map((r) => ({ ...r })),
    ferryClearingId: bp.ferryStartClearingId,
    ferryUsedByThisTurn: [],
    towerClearingId: bp.towerClearingId,
  };
}
