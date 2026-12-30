import type {
  BuildingType,
  CardSuit,
  ClearingSuit,
  CorvidPlotType,
  CraftableItemType,
  DuchyMinisterId,
  DuchyRank,
  EyrieDecreeColumn,
  EyrieLeaderId,
  FactionId,
  HundredsMoodId,
  ItemType,
  MapId,
  RelicType,
  TokenType,
  TurnPhase,
  VagabondRoleId,
} from './types';

export interface FactionMeta {
  id: FactionId;
  nameRu: string;
  shortRu: string;
  color: string;
  accentBg: string;
  reach: number;
  isMilitant: boolean;
  setupOrderLetter: string;
  expansion: 'base' | 'riverfolk' | 'underworld' | 'marauder';
  summaryRu: string;
  lawSection: string;
}

export const FACTIONS: Record<FactionId, FactionMeta> = {
  cats: {
    id: 'cats',
    nameRu: 'Маркиза де Коте',
    shortRu: 'Коты',
    color: '#ef7d3c',
    accentBg: 'rgba(239, 125, 60, 0.16)',
    reach: 10,
    isMilitant: true,
    setupOrderLetter: 'A',
    expansion: 'base',
    summaryRu: 'Строит лесопилки, мастерские и казармы, защищая линии поставки древесины.',
    lawSection: '6',
  },
  eyrie: {
    id: 'eyrie',
    nameRu: 'Крылатые династии',
    shortRu: 'Птицы',
    color: '#4e93ec',
    accentBg: 'rgba(78, 147, 236, 0.16)',
    reach: 7,
    isMilitant: true,
    setupOrderLetter: 'B',
    expansion: 'base',
    summaryRu: 'Расширяет сеть гнёзд и каждый ход обязана выполнять растущий Указ без смуты.',
    lawSection: '7',
  },
  alliance: {
    id: 'alliance',
    nameRu: 'Лесной союз',
    shortRu: 'Союз',
    color: '#5ec97e',
    accentBg: 'rgba(94, 201, 126, 0.16)',
    reach: 3,
    isMilitant: false,
    setupOrderLetter: 'C',
    expansion: 'base',
    summaryRu: 'Распространяет сочувствие, копит сторонников и поднимает восстания с базами.',
    lawSection: '8',
  },
  vagabond: {
    id: 'vagabond',
    nameRu: 'Бродяга',
    shortRu: 'Бродяга',
    color: '#c9c2b4',
    accentBg: 'rgba(201, 194, 180, 0.16)',
    reach: 5,
    isMilitant: false,
    setupOrderLetter: 'D',
    expansion: 'base',
    summaryRu: 'Одиночка в лесах: исследует руины, чинит снаряжение, помогает или воюет.',
    lawSection: '9',
  },
  vagabond2: {
    id: 'vagabond2',
    nameRu: 'Второй Бродяга',
    shortRu: 'Бродяга II',
    color: '#a89682',
    accentBg: 'rgba(168, 150, 130, 0.16)',
    reach: 2,
    isMilitant: false,
    setupOrderLetter: 'E',
    expansion: 'riverfolk',
    summaryRu: 'Второй искатель приключений, конкурирующий за руины, предметы и задания.',
    lawSection: '9.2.1',
  },
  lizards: {
    id: 'lizards',
    nameRu: 'Культ ящериц',
    shortRu: 'Ящеры',
    color: '#e5c84b',
    accentBg: 'rgba(229, 200, 75, 0.16)',
    reach: 2,
    isMilitant: false,
    setupOrderLetter: 'F',
    expansion: 'riverfolk',
    summaryRu: 'Разбивает неприступные сады, проводит ритуалы по картам и заговоры за послушников.',
    lawSection: '10',
  },
  riverfolk: {
    id: 'riverfolk',
    nameRu: 'Речное братство',
    shortRu: 'Выдры',
    color: '#57c4be',
    accentBg: 'rgba(87, 196, 190, 0.16)',
    reach: 5,
    isMilitant: false,
    setupOrderLetter: 'G',
    expansion: 'riverfolk',
    summaryRu: 'Продаёт открытые карты руки, речные пути и наёмников за воинов соперников.',
    lawSection: '11',
  },
  duchy: {
    id: 'duchy',
    nameRu: 'Подземное герцогство',
    shortRu: 'Кроты',
    color: '#d4947a',
    accentBg: 'rgba(212, 148, 122, 0.16)',
    reach: 8,
    isMilitant: true,
    setupOrderLetter: 'H',
    expansion: 'underworld',
    summaryRu: 'Роет туннели из Норы и склоняет на свою сторону министров трёх рангов.',
    lawSection: '12',
  },
  corvids: {
    id: 'corvids',
    nameRu: 'Вороний заговор',
    shortRu: 'Вороны',
    color: '#b482d6',
    accentBg: 'rgba(180, 130, 214, 0.16)',
    reach: 3,
    isMilitant: false,
    setupOrderLetter: 'I',
    expansion: 'underworld',
    summaryRu: 'Закладывает тайные жетоны бомб, капканов, налётов и вымогательства без проверки правления.',
    lawSection: '13',
  },
  hundreds: {
    id: 'hundreds',
    nameRu: 'Повелитель сотен',
    shortRu: 'Крысы',
    color: '#ea6362',
    accentBg: 'rgba(234, 99, 98, 0.16)',
    reach: 9,
    isMilitant: true,
    setupOrderLetter: 'J',
    expansion: 'marauder',
    summaryRu: 'Ведёт полководца и поджигает поляны толпами, получая очки за полное угнетение.',
    lawSection: '14',
  },
  keepers: {
    id: 'keepers',
    nameRu: 'Хранители в железе',
    shortRu: 'Барсуки',
    color: '#b9c2d4',
    accentBg: 'rgba(185, 194, 212, 0.16)',
    reach: 8,
    isMilitant: true,
    setupOrderLetter: 'K',
    expansion: 'marauder',
    summaryRu: 'Ищут древние реликвии в лесах и возвращают их на путевые станции по приказам свиты.',
    lawSection: '15',
  },
};

export const FACTION_ORDER: FactionId[] = [
  'cats',
  'eyrie',
  'alliance',
  'vagabond',
  'vagabond2',
  'lizards',
  'riverfolk',
  'duchy',
  'corvids',
  'hundreds',
  'keepers',
];

export const RECOMMENDED_REACH_BY_PLAYERS: Record<number, number> = {
  2: 17,
  3: 18,
  4: 21,
  5: 25,
  6: 28,
};

export const SUIT_NAMES_RU: Record<CardSuit, string> = {
  fox: 'Лиса',
  rabbit: 'Кролик',
  mouse: 'Мышь',
  bird: 'Птица',
};

export const SUIT_COLORS: Record<CardSuit, string> = {
  fox: '#d9574f',
  rabbit: '#e3b648',
  mouse: '#df8853',
  bird: '#5fa4db',
};

export const PHASE_NAMES_RU: Record<TurnPhase, string> = {
  birdsong: 'Утро',
  daylight: 'День',
  evening: 'Вечер',
};

export const ITEM_NAMES_RU: Record<ItemType, string> = {
  boots: 'Сапоги',
  bag: 'Сумка',
  crossbow: 'Арбалет',
  hammer: 'Молот',
  sword: 'Меч',
  tea: 'Чай',
  coin: 'Монеты',
  torch: 'Факел',
};

export const INITIAL_ITEM_SUPPLY: Record<CraftableItemType, number> = {
  boots: 2,
  bag: 2,
  crossbow: 1,
  hammer: 1,
  sword: 2,
  tea: 2,
  coin: 2,
};

export const RUIN_ITEMS_SET: CraftableItemType[] = ['boots', 'bag', 'hammer', 'sword'];

export const CATS_BUILDING_COSTS = [0, 1, 2, 3, 3, 4] as const;
export const CATS_BUILDING_VP: Record<'sawmill' | 'workshop' | 'recruiter', readonly number[]> = {
  sawmill: [0, 1, 2, 3, 4, 5],
  workshop: [0, 2, 2, 3, 4, 5],
  recruiter: [0, 1, 2, 3, 3, 4],
};

export const EYRIE_ROOST_VP = [0, 0, 1, 2, 3, 4, 4, 5] as const;

export const EYRIE_LEADERS: Record<
  EyrieLeaderId,
  { nameRu: string; viziers: [EyrieDecreeColumn, EyrieDecreeColumn]; bonusRu: string }
> = {
  builder: {
    nameRu: 'Строитель',
    viziers: ['recruit', 'move'],
    bonusRu: 'Получает полные ПО за ремесло предметов (без штрафа Презирающих торговлю).',
  },
  charismatic: {
    nameRu: 'Харизматик',
    viziers: ['recruit', 'battle'],
    bonusRu: 'При каждой вербовке размещает 2 воинов вместо 1.',
  },
  commander: {
    nameRu: 'Командир',
    viziers: ['move', 'battle'],
    bonusRu: 'В атаке наносит 1 дополнительный удар.',
  },
  despot: {
    nameRu: 'Деспот',
    viziers: ['move', 'build'],
    bonusRu: 'Получает +1 ПО за бой, в котором уничтожил хотя бы одно здание или жетон.',
  },
};

export const ALLIANCE_SYMPATHY_COST = [1, 1, 1, 2, 2, 2, 3, 3, 3, 3] as const;
export const ALLIANCE_SYMPATHY_VP = [0, 1, 1, 1, 2, 2, 3, 4, 4, 4] as const;

export const LIZARDS_GARDEN_VP = [0, 0, 2, 2, 3, 4] as const;

export interface VagabondRoleDef {
  id: VagabondRoleId;
  nameRu: string;
  startingItems: ItemType[];
  specialNameRu: string;
  specialDescRu: string;
  expansion: 'base' | 'riverfolk' | 'vagabondPack';
}

export const VAGABOND_ROLES: Record<VagabondRoleId, VagabondRoleDef> = {
  thief: {
    id: 'thief',
    nameRu: 'Вор',
    startingItems: ['boots', 'torch', 'tea', 'sword'],
    specialNameRu: 'Кража',
    specialDescRu: 'Поверни Факел: возьми случайную карту у любой фракции на своей поляне.',
    expansion: 'base',
  },
  tinker: {
    id: 'tinker',
    nameRu: 'Механик',
    startingItems: ['boots', 'torch', 'bag', 'hammer'],
    specialNameRu: 'Подённая работа',
    specialDescRu: 'Поверни Факел: возьми из сброса карту, совпадающую по масти с твоей поляной.',
    expansion: 'base',
  },
  ranger: {
    id: 'ranger',
    nameRu: 'Следопыт',
    startingItems: ['boots', 'torch', 'crossbow', 'sword'],
    specialNameRu: 'Укрытие',
    specialDescRu: 'Поверни Факел: почини до 3 повреждённых предметов.',
    expansion: 'base',
  },
  vagrant: {
    id: 'vagrant',
    nameRu: 'Бродяжка',
    startingItems: ['coin', 'torch', 'boots'],
    specialNameRu: 'Подстрекательство',
    specialDescRu: 'Поверни Факел: начни бой между двумя фракциями на своей поляне (сам выбираешь атакующего и защитника).',
    expansion: 'riverfolk',
  },
  arbiter: {
    id: 'arbiter',
    nameRu: 'Арбитр',
    startingItems: ['boots', 'torch', 'sword', 'sword'],
    specialNameRu: 'Защитник',
    specialDescRu: 'Перед броском кубов защитник на твоей поляне может нанять тебя (+1 ПО за каждый целый меч и твои мечи увеличивают потолок ударов защиты).',
    expansion: 'riverfolk',
  },
  scoundrel: {
    id: 'scoundrel',
    nameRu: 'Разбойник',
    startingItems: ['boots', 'boots', 'torch', 'crossbow'],
    specialNameRu: 'Выжженная земля',
    specialDescRu: 'Навсегда выложи Факел на свою поляну: уничтожь там ВСЕ вражеские компоненты, больше никто не может размещать там компоненты.',
    expansion: 'riverfolk',
  },
  adventurer: {
    id: 'adventurer',
    nameRu: 'Искатель приключений',
    startingItems: ['boots', 'torch', 'hammer'],
    specialNameRu: 'Импровизация',
    specialDescRu: 'Раз в ход повреди любой готовый предмет, чтобы засчитать его за недостающий предмет при выполнении задания.',
    expansion: 'vagabondPack',
  },
  ronin: {
    id: 'ronin',
    nameRu: 'Ронин',
    startingItems: ['boots', 'boots', 'torch', 'sword'],
    specialNameRu: 'Молниеносный удар',
    specialDescRu: 'В бою поверни готовый Меч, чтобы нанести 1 дополнительный удар.',
    expansion: 'vagabondPack',
  },
  harrier: {
    id: 'harrier',
    nameRu: 'Скиталец',
    startingItems: ['coin', 'torch', 'sword', 'crossbow'],
    specialNameRu: 'Парение',
    specialDescRu: 'Поверни Факел: переместись в одиночку на ЛЮБУЮ поляну карты, игнорируя тропы и вражду без траты Сапог.',
    expansion: 'vagabondPack',
  },
};

export interface DuchyMinisterDef {
  id: DuchyMinisterId;
  nameRu: string;
  rank: DuchyRank;
  cardsToSway: number;
  crownVp: readonly number[];
  abilityRu: string;
}

export const DUCHY_MINISTERS: Record<DuchyMinisterId, DuchyMinisterDef> = {
  foremole: {
    id: 'foremole',
    nameRu: 'Прораб',
    rank: 'squire',
    cardsToSway: 2,
    crownVp: [1, 1, 1],
    abilityRu: 'Покажи любую карту, чтобы построить цитадель или рынок на любой подконтрольной поляне.',
  },
  captain: {
    id: 'captain',
    nameRu: 'Капитан',
    rank: 'squire',
    cardsToSway: 2,
    crownVp: [1, 1, 1],
    abilityRu: 'Начни одно сражение.',
  },
  marshal: {
    id: 'marshal',
    nameRu: 'Маршал',
    rank: 'squire',
    cardsToSway: 2,
    crownVp: [1, 1, 1],
    abilityRu: 'Соверши одно перемещение.',
  },
  brigadier: {
    id: 'brigadier',
    nameRu: 'Бригадир',
    rank: 'noble',
    cardsToSway: 3,
    crownVp: [2, 2, 2],
    abilityRu: 'Соверши до 2 перемещений ИЛИ начни до 2 сражений.',
  },
  banker: {
    id: 'banker',
    nameRu: 'Банкир',
    rank: 'noble',
    cardsToSway: 3,
    crownVp: [2, 2, 2],
    abilityRu: 'Потрать любое число карт одной масти и получи столько же ПО.',
  },
  mayor: {
    id: 'mayor',
    nameRu: 'Мэр',
    rank: 'noble',
    cardsToSway: 3,
    crownVp: [2, 2, 2],
    abilityRu: 'Выполни способность любого уже назначенного оруженосца или дворянина.',
  },
  duchess: {
    id: 'duchess',
    nameRu: 'Герцогиня грязи',
    rank: 'lord',
    cardsToSway: 4,
    crownVp: [3, 3, 3],
    abilityRu: 'Получи 2 ПО, если все 3 туннеля находятся на карте.',
  },
  baron: {
    id: 'baron',
    nameRu: 'Барон угля',
    rank: 'lord',
    cardsToSway: 4,
    crownVp: [3, 3, 3],
    abilityRu: 'Получи по 1 ПО за каждый рынок на карте.',
  },
  earl: {
    id: 'earl',
    nameRu: 'Граф камня',
    rank: 'lord',
    cardsToSway: 4,
    crownVp: [3, 3, 3],
    abilityRu: 'Получи по 1 ПО за каждую цитадель на карте.',
  },
};

export const CORVID_PLOT_NAMES_RU: Record<CorvidPlotType, string> = {
  bomb: 'Бомба',
  snare: 'Капкан',
  extortion: 'Вымогательство',
  raid: 'Налёт',
};

export interface HundredsMoodDef {
  id: HundredsMoodId;
  nameRu: string;
  blockedByItem: CraftableItemType | null;
  effectRu: string;
}

export const HUNDREDS_MOODS: Record<HundredsMoodId, HundredsMoodDef> = {
  stubborn: {
    id: 'stubborn',
    nameRu: 'Упрямство',
    blockedByItem: 'tea',
    effectRu: 'В бою с участием полководца игнорируй первый полученный удар.',
  },
  wrathful: {
    id: 'wrathful',
    nameRu: 'Ярость',
    blockedByItem: 'sword',
    effectRu: 'Атакуя с полководцем, нанеси 1 дополнительный удар.',
  },
  bitter: {
    id: 'bitter',
    nameRu: 'Горечь',
    blockedByItem: 'bag',
    effectRu: 'В начале боя с полководцем можешь снять толпы с его и соседних полян, поставив туда столько же воинов.',
  },
  grandiose: {
    id: 'grandiose',
    nameRu: 'Величие',
    blockedByItem: 'coin',
    effectRu: 'Днём сначала продвигай полководца, а затем выполняй командование.',
  },
  relentless: {
    id: 'relentless',
    nameRu: 'Неумолимость',
    blockedByItem: 'boots',
    effectRu: 'Если при продвижении полководец и переместился, и сразился, соверши им ещё одно перемещение или бой.',
  },
  rowdy: {
    id: 'rowdy',
    nameRu: 'Буйство',
    blockedByItem: null,
    effectRu: 'Вечером добери +1 карту (или +2 карты, если на поляне полководца есть 3+ вражеских компонента).',
  },
  lavish: {
    id: 'lavish',
    nameRu: 'Щедрость',
    blockedByItem: 'hammer',
    effectRu: 'В конце утра можешь навсегда сбросить предметы из сокровищницы, разместив у полководца по 2 воина за каждый.',
  },
  jubilant: {
    id: 'jubilant',
    nameRu: 'Ликование',
    blockedByItem: 'crossbow',
    effectRu: 'Когда вечером подстрекаешь толпу на поляне полководца, можешь до 4 раз распространить толпы кубиком толпы.',
  },
};

export const HUNDREDS_OPPRESSION_VP = [0, 1, 1, 2, 2, 3, 4] as const;

export const RELIC_NAMES_RU: Record<RelicType, string> = {
  figure: 'Фигурка',
  tablet: 'Табличка',
  jewelry: 'Украшение',
};

export const BUILDING_NAMES_RU: Record<BuildingType, string> = {
  sawmill: 'Лесопилка',
  workshop: 'Мастерская',
  recruiter: 'Казарма',
  roost: 'Гнездо',
  base_fox: 'База Союза (Лиса)',
  base_rabbit: 'База Союза (Кролик)',
  base_mouse: 'База Союза (Мышь)',
  garden_fox: 'Сад Ящеров (Лиса)',
  garden_rabbit: 'Сад Ящеров (Кролик)',
  garden_mouse: 'Сад Ящеров (Мышь)',
  citadel: 'Цитадель Кротов',
  market: 'Рынок Кротов',
  stronghold: 'Крепость Сотни',
  waystation_figure: 'Станция Хранителей (Фигурка)',
  waystation_tablet: 'Станция Хранителей (Табличка)',
  waystation_jewelry: 'Станция Хранителей (Украшение)',
  ruin: 'Руины',
};

export const TOKEN_NAMES_RU: Record<TokenType, string> = {
  keep: 'Цитадель Маркизы',
  wood: 'Дерево',
  sympathy: 'Сочувствие Союза',
  tradepost_fox: 'Торговый пост (Лиса)',
  tradepost_rabbit: 'Торговый пост (Кролик)',
  tradepost_mouse: 'Торговый пост (Мышь)',
  tunnel: 'Туннель Кротов',
  mob: 'Толпа Сотни',
  scorched_earth: 'Выжженная земля',
};

export const MAP_META: Record<MapId, { nameRu: string; descRu: string; randomSuits: boolean }> = {
  autumn: {
    nameRu: 'Осень',
    descRu: 'Классическая карта с фиксированными мастями полян и одной рекой.',
    randomSuits: false,
  },
  winter: {
    nameRu: 'Зима',
    descRu: 'Симметричные тропы, случайная раскладка мастей полян, река разделяет леса.',
    randomSuits: true,
  },
  lake: {
    nameRu: 'Озеро',
    descRu: 'Центральное озеро связывает прибрежные поляны, а Паром перевозит отряды и даёт карту.',
    randomSuits: true,
  },
  mountain: {
    nameRu: 'Горы',
    descRu: 'Шесть заваленных троп можно расчищать за 1 ПО, а Башня на перевале приносит 1 ПО за контроль.',
    randomSuits: true,
  },
};

export const ALL_CLEARING_SUITS: ClearingSuit[] = ['fox', 'rabbit', 'mouse'];
