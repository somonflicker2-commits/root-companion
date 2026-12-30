import { shuffleArray } from './rng';
import type {
  BoardState,
  ClearingState,
  ClearingSuit,
  CraftableItemType,
  ForestState,
  MapId,
  PathEdge,
  RiverEdge,
} from './types';

export const BOARD_VIEWBOX_W = 2413;
export const BOARD_VIEWBOX_H = 2214;

export interface ClearingVisualLayout {
  px: number;
  py: number;
  gates: Array<[number, number]>;
  suitMarkerOffset?: [number, number];
  portPos?: [number, number];
}

export interface ItemSupplyGridSpec {
  xStart: number;
  xStep: number;
  yRow0: number;
  yRow1: number;
}

export const ITEM_SUPPLY_SLOTS_ORDER: Array<{
  row: 0 | 1;
  col: number;
  item: CraftableItemType;
  copyIndex: 0 | 1;
}> = [
  { row: 0, col: 0, item: 'bag', copyIndex: 0 },
  { row: 1, col: 0, item: 'bag', copyIndex: 1 },
  { row: 0, col: 1, item: 'boots', copyIndex: 0 },
  { row: 1, col: 1, item: 'boots', copyIndex: 1 },
  { row: 0, col: 2, item: 'crossbow', copyIndex: 0 },
  { row: 1, col: 2, item: 'hammer', copyIndex: 0 },
  { row: 0, col: 3, item: 'sword', copyIndex: 0 },
  { row: 1, col: 3, item: 'sword', copyIndex: 1 },
  { row: 0, col: 4, item: 'tea', copyIndex: 0 },
  { row: 1, col: 4, item: 'tea', copyIndex: 1 },
  { row: 0, col: 5, item: 'coin', copyIndex: 0 },
  { row: 1, col: 5, item: 'coin', copyIndex: 1 },
];

export const MAP_ITEM_SUPPLY_GRIDS: Record<MapId, ItemSupplyGridSpec> = {
  autumn: { xStart: 542, xStep: 88, yRow0: 78, yRow1: 152 },
  winter: { xStart: 1213, xStep: 88, yRow0: 138, yRow1: 223 },
  lake: { xStart: 425, xStep: 88, yRow0: 83, yRow1: 168 },
  mountain: { xStart: 523, xStep: 88, yRow0: 96, yRow1: 180 },
};

interface ClearingTemplate {
  id: number;
  nameRu: string;
  px: number;
  py: number;
  gates: Array<[number, number]>;
  portPos?: [number, number];
  suitMarkerOffset?: [number, number];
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
  px: number;
  py: number;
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
    { id: 1, nameRu: 'Лисий холм (СЗ)', px: 274, py: 301, gates: [[217, 284]], defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 1, hasStartingRuin: false },
    { id: 2, nameRu: 'Восточный карьер (СВ)', px: 2106, py: 506, gates: [[2103, 481], [2157, 587]], defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 4, buildingSlots: 2, hasStartingRuin: false },
    { id: 3, nameRu: 'Южная опушка (ЮВ)', px: 1991, py: 1930, gates: [[1953, 1907]], defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 1, buildingSlots: 1, hasStartingRuin: false },
    { id: 4, nameRu: 'Тихая заводь (ЮЗ)', px: 280, py: 1798, gates: [[360, 1797]], defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 2, buildingSlots: 1, hasStartingRuin: false },
    { id: 5, nameRu: 'Каменный мост', px: 1304, py: 199, gates: [[1239, 168], [1371, 152]], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 6, nameRu: 'Речная отмель', px: 1034, py: 635, gates: [[928, 585], [1063, 751]], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 7, nameRu: 'Западная дюна', px: 244, py: 903, gates: [[306, 816], [201, 1015]], defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 8, nameRu: 'Багряная прогалина', px: 742, py: 1224, gates: [[748, 1313], [849, 1206]], defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 9, nameRu: 'Старая мельница', px: 1522, py: 1067, gates: [[1488, 997], [1590, 1072], [1475, 1143]], defaultSuit: 'mouse', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 10, nameRu: 'Скалистый склон', px: 2173, py: 1151, gates: [[2201, 1068], [2094, 1183]], defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 11, nameRu: 'Нижний пруд', px: 1405, py: 1706, gates: [[1401, 1611], [1321, 1740]], defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 12, nameRu: 'Южный луг', px: 881, py: 1981, gates: [[955, 1865], [914, 1999]], defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
  ],
  paths: [
    { from: 1, to: 5 },
    { from: 1, to: 6 },
    { from: 1, to: 7 },
    { from: 5, to: 2 },
    { from: 6, to: 2 },
    { from: 6, to: 8 },
    { from: 2, to: 10 },
    { from: 7, to: 8 },
    { from: 7, to: 4 },
    { from: 8, to: 9 },
    { from: 8, to: 4 },
    { from: 8, to: 11 },
    { from: 9, to: 10 },
    { from: 9, to: 3 },
    { from: 10, to: 3 },
    { from: 4, to: 12 },
    { from: 12, to: 11 },
    { from: 11, to: 3 },
  ],
  rivers: [
    { from: 5, to: 6 },
    { from: 6, to: 9 },
    { from: 9, to: 11 },
    { from: 11, to: 4 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Северный бор', px: 837, py: 386, adjacentClearings: [1, 5, 2, 6], adjacentForests: ['f2', 'f3'] },
    { id: 'f2', nameRu: 'Западный ельник', px: 601, py: 770, adjacentClearings: [1, 6, 8, 7], adjacentForests: ['f1', 'f3', 'f4'] },
    { id: 'f3', nameRu: 'Ведьмин лес', px: 1350, py: 820, adjacentClearings: [6, 2, 10, 9, 8], adjacentForests: ['f1', 'f2', 'f5', 'f6'] },
    { id: 'f4', nameRu: 'Мшистый лог', px: 403, py: 1344, adjacentClearings: [7, 8, 4], adjacentForests: ['f2', 'f7'] },
    { id: 'f5', nameRu: 'Южная чаща', px: 1280, py: 1370, adjacentClearings: [8, 9, 3, 11], adjacentForests: ['f3', 'f6', 'f7'] },
    { id: 'f6', nameRu: 'Восточная падь', px: 1893, py: 1377, adjacentClearings: [9, 10, 3], adjacentForests: ['f3', 'f5'] },
    { id: 'f7', nameRu: 'Приречная роща', px: 840, py: 1650, adjacentClearings: [4, 8, 11, 12], adjacentForests: ['f4', 'f5'] },
  ],
  ferryStartClearingId: null,
  towerClearingId: null,
};

const WINTER_BLUEPRINT: MapBlueprint = {
  mapId: 'winter',
  randomSuits: true,
  clearings: [
    { id: 1, nameRu: 'Северный курган (СЗ)', px: 322, py: 292, gates: [[300, 286]], suitMarkerOffset: [95, 70], defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 1, hasStartingRuin: false },
    { id: 2, nameRu: 'Восточная пустошь (СВ)', px: 2104, py: 518, gates: [[2116, 526]], suitMarkerOffset: [-110, 65], defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 4, buildingSlots: 1, hasStartingRuin: false },
    { id: 3, nameRu: 'Морозная изгородь (ЮВ)', px: 2028, py: 1892, gates: [[2032, 1850], [2004, 1966]], suitMarkerOffset: [-125, -45], defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 1, buildingSlots: 2, hasStartingRuin: false },
    { id: 4, nameRu: 'Дозорная вышка (ЮЗ)', px: 337, py: 1792, gates: [[284, 1740], [410, 1774]], suitMarkerOffset: [105, -80], defaultSuit: 'fox', isCorner: true, oppositeCornerId: 2, buildingSlots: 2, hasStartingRuin: false },
    { id: 5, nameRu: 'Снежный ров', px: 908, py: 388, gates: [[940, 324], [908, 434]], suitMarkerOffset: [-110, 40], defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 6, nameRu: 'Студёная яма', px: 1432, py: 530, gates: [[1472, 482], [1378, 576]], suitMarkerOffset: [110, 45], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 7, nameRu: 'Западный сугроб', px: 334, py: 943, gates: [[320, 930]], suitMarkerOffset: [115, -35], defaultSuit: 'mouse', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 8, nameRu: 'Ледяной брод', px: 892, py: 1129, gates: [[836, 1040], [848, 1174], [980, 1170]], suitMarkerOffset: [-125, 35], defaultSuit: 'fox', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 9, nameRu: 'Речная излучина', px: 1527, py: 1037, gates: [[1432, 948], [1558, 996], [1486, 1114]], suitMarkerOffset: [125, -35], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 10, nameRu: 'Восточная переправа', px: 2203, py: 1294, gates: [[2220, 1328]], suitMarkerOffset: [-125, 10], defaultSuit: 'fox', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 11, nameRu: 'Южный утёс', px: 889, py: 1896, gates: [[916, 1844], [878, 1950]], suitMarkerOffset: [-120, -25], defaultSuit: 'mouse', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 12, nameRu: 'Снежная лощина', px: 1408, py: 1607, gates: [[1372, 1558], [1438, 1658]], suitMarkerOffset: [120, -25], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
  ],
  paths: [
    { from: 1, to: 5 },
    { from: 1, to: 7 },
    { from: 1, to: 8 },
    { from: 5, to: 6 },
    { from: 6, to: 2 },
    { from: 2, to: 9 },
    { from: 2, to: 10 },
    { from: 7, to: 4 },
    { from: 8, to: 4 },
    { from: 8, to: 11 },
    { from: 9, to: 12 },
    { from: 9, to: 3 },
    { from: 10, to: 3 },
    { from: 4, to: 11 },
    { from: 11, to: 12 },
    { from: 12, to: 3 },
  ],
  rivers: [
    { from: 7, to: 8 },
    { from: 8, to: 9 },
    { from: 9, to: 10 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Северо-западный ельник', px: 530, py: 760, adjacentClearings: [1, 7, 8], adjacentForests: ['f2', 'f4'] },
    { id: 'f2', nameRu: 'Мёртвая чаща', px: 1167, py: 777, adjacentClearings: [1, 5, 6, 2, 9, 8], adjacentForests: ['f1', 'f3', 'f6'] },
    { id: 'f3', nameRu: 'Восточный бор', px: 1946, py: 957, adjacentClearings: [2, 9, 10], adjacentForests: ['f2', 'f8'] },
    { id: 'f4', nameRu: 'Западный наст', px: 532, py: 1312, adjacentClearings: [7, 8, 4], adjacentForests: ['f1', 'f5'] },
    { id: 'f5', nameRu: 'Юго-западный сугроб', px: 748, py: 1592, adjacentClearings: [8, 4, 11], adjacentForests: ['f4', 'f6'] },
    { id: 'f6', nameRu: 'Сумрачный лес', px: 1194, py: 1346, adjacentClearings: [8, 9, 12, 11], adjacentForests: ['f2', 'f5', 'f7'] },
    { id: 'f7', nameRu: 'Юго-восточный лог', px: 1729, py: 1679, adjacentClearings: [9, 12, 3], adjacentForests: ['f6', 'f8'] },
    { id: 'f8', nameRu: 'Прибрежный лёд', px: 1893, py: 1377, adjacentClearings: [9, 10, 3], adjacentForests: ['f3', 'f7'] },
  ],
  ferryStartClearingId: null,
  towerClearingId: null,
};

const LAKE_BLUEPRINT: MapBlueprint = {
  mapId: 'lake',
  randomSuits: true,
  clearings: [
    { id: 1, nameRu: 'Усадьба в чаще (СЗ)', px: 360, py: 418, gates: [[360, 455]], suitMarkerOffset: [115, 35], defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 1, hasStartingRuin: false },
    { id: 2, nameRu: 'Тенистая опушка (СВ)', px: 2164, py: 728, gates: [[2231, 780]], suitMarkerOffset: [-120, 40], defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 4, buildingSlots: 1, hasStartingRuin: false },
    { id: 3, nameRu: 'Рыбацкий залив (ЮВ)', px: 2043, py: 1870, gates: [[1981, 1771], [2078, 1894]], portPos: [1756, 1727], suitMarkerOffset: [-130, 50], defaultSuit: 'fox', isCorner: true, oppositeCornerId: 1, isCoastal: true, buildingSlots: 2, hasStartingRuin: false },
    { id: 4, nameRu: 'Южная беседка (ЮЗ)', px: 300, py: 1773, gates: [[266, 1789]], suitMarkerOffset: [115, 25], defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 2, buildingSlots: 1, hasStartingRuin: false },
    { id: 5, nameRu: 'Северный луг', px: 1080, py: 272, gates: [[1119, 282]], suitMarkerOffset: [-125, 20], defaultSuit: 'mouse', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 6, nameRu: 'Зелёный пригорок', px: 1658, py: 502, gates: [[1591, 542], [1711, 508]], suitMarkerOffset: [115, -55], defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: false },
    { id: 7, nameRu: 'Западная лужайка', px: 253, py: 1058, gates: [[294, 1074]], suitMarkerOffset: [115, -35], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 8, nameRu: 'Северная пристань', px: 769, py: 798, gates: [[781, 707], [719, 834], [841, 806]], portPos: [992, 989], suitMarkerOffset: [-135, -30], defaultSuit: 'mouse', isCorner: false, isCoastal: true, buildingSlots: 3, hasStartingRuin: true },
    { id: 9, nameRu: 'Восточная бухта', px: 1569, py: 1070, gates: [[1496, 1027], [1633, 980], [1584, 1162]], portPos: [1300, 1145], suitMarkerOffset: [125, -75], defaultSuit: 'rabbit', isCorner: false, isCoastal: true, buildingSlots: 3, hasStartingRuin: true },
    { id: 10, nameRu: 'Восточный двор', px: 2127, py: 1256, gates: [[2050, 1228], [2170, 1261], [2151, 1382]], suitMarkerOffset: [-125, -55], defaultSuit: 'mouse', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 11, nameRu: 'Болотный причал', px: 821, py: 1467, gates: [[843, 1420], [794, 1552], [912, 1536]], portPos: [1090, 1377], suitMarkerOffset: [-135, 30], defaultSuit: 'rabbit', isCorner: false, isCoastal: true, buildingSlots: 3, hasStartingRuin: true },
    { id: 12, nameRu: 'Южная аллея', px: 1080, py: 1940, gates: [[1114, 1914]], suitMarkerOffset: [-125, 10], defaultSuit: 'fox', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
  ],
  paths: [
    { from: 1, to: 5 },
    { from: 1, to: 7 },
    { from: 1, to: 8 },
    { from: 5, to: 8 },
    { from: 5, to: 9 },
    { from: 5, to: 6 },
    { from: 6, to: 9 },
    { from: 6, to: 2 },
    { from: 2, to: 10 },
    { from: 7, to: 8 },
    { from: 7, to: 4 },
    { from: 9, to: 10 },
    { from: 10, to: 3 },
    { from: 4, to: 11 },
    { from: 4, to: 12 },
    { from: 11, to: 12 },
    { from: 12, to: 3 },
  ],
  rivers: [
    { from: 3, to: 8 },
    { from: 3, to: 9 },
    { from: 3, to: 11 },
    { from: 8, to: 9 },
    { from: 8, to: 11 },
    { from: 9, to: 11 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Западная роща', px: 418, py: 755, adjacentClearings: [1, 8, 7], adjacentForests: ['f2', 'f5'] },
    { id: 'f2', nameRu: 'Северный мыс', px: 754, py: 465, adjacentClearings: [1, 8, 5], adjacentForests: ['f1', 'f3'] },
    { id: 'f3', nameRu: 'Озёрный склон', px: 1224, py: 680, adjacentClearings: [8, 5, 9], adjacentForests: ['f2', 'f4', 'f5', 'f7'] },
    { id: 'f4', nameRu: 'Восточная опушка', px: 1860, py: 829, adjacentClearings: [6, 2, 10, 9], adjacentForests: ['f3', 'f7'] },
    { id: 'f5', nameRu: 'Дубовое сердце', px: 606, py: 1175, adjacentClearings: [11, 4, 7, 8], adjacentForests: ['f1', 'f3', 'f6', 'f7'] },
    { id: 'f6', nameRu: 'Южный камыш', px: 1220, py: 1675, adjacentClearings: [4, 11, 12, 3], adjacentForests: ['f5', 'f7'] },
    { id: 'f7', nameRu: 'Тихий плёс', px: 1842, py: 1447, adjacentClearings: [9, 10, 3], adjacentForests: ['f3', 'f4', 'f5', 'f6'] },
  ],
  ferryStartClearingId: 3,
  towerClearingId: null,
};

const MOUNTAIN_BLUEPRINT: MapBlueprint = {
  mapId: 'mountain',
  randomSuits: true,
  clearings: [
    { id: 1, nameRu: 'Северный склон (СЗ)', px: 273, py: 378, gates: [[238, 293], [326, 394]], suitMarkerOffset: [110, -40], defaultSuit: 'fox', isCorner: true, oppositeCornerId: 3, buildingSlots: 2, hasStartingRuin: false },
    { id: 2, nameRu: 'Восточный пик (СВ)', px: 2001, py: 495, gates: [[2082, 463], [1995, 556]], suitMarkerOffset: [-125, 35], defaultSuit: 'rabbit', isCorner: true, oppositeCornerId: 4, buildingSlots: 2, hasStartingRuin: false },
    { id: 3, nameRu: 'Южный гребень (ЮВ)', px: 2078, py: 1739, gates: [[2025, 1678], [2118, 1766]], suitMarkerOffset: [-125, 35], defaultSuit: 'fox', isCorner: true, oppositeCornerId: 1, buildingSlots: 2, hasStartingRuin: false },
    { id: 4, nameRu: 'Речное ущелье (ЮЗ)', px: 357, py: 1838, gates: [[277, 1795], [432, 1856]], suitMarkerOffset: [110, -65], defaultSuit: 'mouse', isCorner: true, oppositeCornerId: 2, buildingSlots: 2, hasStartingRuin: false },
    { id: 5, nameRu: 'Старая штольня', px: 1287, py: 356, gates: [[1290, 349]], suitMarkerOffset: [115, 25], defaultSuit: 'mouse', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 6, nameRu: 'Горный уступ', px: 713, py: 761, gates: [[639, 723], [760, 699], [733, 813]], suitMarkerOffset: [-120, -45], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 7, nameRu: 'Западный край', px: 215, py: 1273, gates: [[226, 1258]], suitMarkerOffset: [115, 15], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 8, nameRu: 'Каменный скат', px: 820, py: 1486, gates: [[800, 1435], [767, 1548], [883, 1531]], suitMarkerOffset: [-125, -35], defaultSuit: 'fox', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 9, nameRu: 'Башня перевала', px: 1188, py: 886, gates: [[1129, 795], [1219, 961]], suitMarkerOffset: [130, -45], defaultSuit: 'fox', isCorner: false, buildingSlots: 2, hasStartingRuin: true },
    { id: 10, nameRu: 'Восточный кряж', px: 2195, py: 1106, gates: [[2185, 1091]], suitMarkerOffset: [-120, -20], defaultSuit: 'mouse', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
    { id: 11, nameRu: 'Рудная долина', px: 1527, py: 1360, gates: [[1483, 1272], [1616, 1326], [1498, 1394]], suitMarkerOffset: [120, 45], defaultSuit: 'mouse', isCorner: false, buildingSlots: 3, hasStartingRuin: true },
    { id: 12, nameRu: 'Южный обрыв', px: 1388, py: 1900, gates: [[1398, 1869]], suitMarkerOffset: [-120, 0], defaultSuit: 'rabbit', isCorner: false, buildingSlots: 1, hasStartingRuin: false },
  ],
  paths: [
    { from: 1, to: 7 },
    { from: 1, to: 6 },
    { from: 7, to: 6, closed: true },
    { from: 6, to: 5, closed: true },
    { from: 5, to: 2, closed: true },
    { from: 6, to: 9 },
    { from: 6, to: 8 },
    { from: 5, to: 9 },
    { from: 5, to: 11 },
    { from: 2, to: 11 },
    { from: 2, to: 10 },
    { from: 7, to: 4 },
    { from: 4, to: 8 },
    { from: 8, to: 9 },
    { from: 8, to: 11, closed: true },
    { from: 8, to: 12 },
    { from: 9, to: 11 },
    { from: 11, to: 10, closed: true },
    { from: 11, to: 3 },
    { from: 10, to: 3 },
    { from: 12, to: 3, closed: true },
  ],
  rivers: [
    { from: 2, to: 9 },
    { from: 9, to: 4 },
  ],
  forests: [
    { id: 'f1', nameRu: 'Западный кедрач', px: 354, py: 814, adjacentClearings: [1, 6, 7], adjacentForests: ['f2', 'f5'] },
    { id: 'f2', nameRu: 'Верхний перевал', px: 1044, py: 636, adjacentClearings: [6, 5, 9], adjacentForests: ['f1', 'f3', 'f4'] },
    { id: 'f3', nameRu: 'Северный пик', px: 1608, py: 638, adjacentClearings: [5, 2, 11], adjacentForests: ['f2', 'f4', 'f6'] },
    { id: 'f4', nameRu: 'Перевальный лес', px: 1190, py: 1216, adjacentClearings: [6, 9, 11, 8], adjacentForests: ['f2', 'f3', 'f5', 'f7'] },
    { id: 'f5', nameRu: 'Лживый ветер', px: 528, py: 1442, adjacentClearings: [6, 7, 4, 8], adjacentForests: ['f1', 'f4', 'f7'] },
    { id: 'f6', nameRu: 'Орлиный гребень', px: 1930, py: 1180, adjacentClearings: [2, 11, 10, 3], adjacentForests: ['f3', 'f7'] },
    { id: 'f7', nameRu: 'Лунная падь', px: 1207, py: 1622, adjacentClearings: [8, 11, 12, 3], adjacentForests: ['f4', 'f5', 'f6'] },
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

export function getClearingVisualLayout(mapId: MapId, clearingId: number): ClearingVisualLayout {
  const bp = BLUEPRINTS[mapId];
  const tpl = bp.clearings.find((c) => c.id === clearingId) ?? bp.clearings[0]!;
  return {
    px: tpl.px,
    py: tpl.py,
    gates: tpl.gates,
    suitMarkerOffset: tpl.suitMarkerOffset,
    portPos: tpl.portPos,
  };
}

export function getForestVisualPosition(mapId: MapId, forestId: string): [number, number] {
  const bp = BLUEPRINTS[mapId];
  const f = bp.forests.find((item) => item.id === forestId);
  return f ? [f.px, f.py] : [1200, 1100];
}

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
      x: Math.round((tpl.px / BOARD_VIEWBOX_W) * 1000) / 10,
      y: Math.round((tpl.py / BOARD_VIEWBOX_H) * 1000) / 10,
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
      x: Math.round((f.px / BOARD_VIEWBOX_W) * 1000) / 10,
      y: Math.round((f.py / BOARD_VIEWBOX_H) * 1000) / 10,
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
