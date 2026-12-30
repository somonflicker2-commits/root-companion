import { shuffleArray } from './rng';
import type {
  CardSuit,
  CraftCostSuit,
  CraftableItemType,
  DeckCard,
  DeckType,
  QuestCard,
} from './types';

interface CardTemplate {
  effectId: string;
  nameRu: string;
  suit: CardSuit;
  copies: number;
  kind: DeckCard['kind'];
  craftCost: CraftCostSuit[];
  itemReward?: CraftableItemType;
  vpReward?: number;
  textRu: string;
  lawRef: string;
}

const SHARED_CARDS: CardTemplate[] = [
  // Dominance (4)
  {
    effectId: 'dominance_fox',
    nameRu: 'Превосходство лис',
    suit: 'fox',
    copies: 1,
    kind: 'dominance',
    craftCost: [],
    textRu: 'При 10+ ПО сыграй днём: убери маркер очков. Побеждаешь в начале своего Утра, если правишь 3 лисьими полянами.',
    lawRef: '3.3',
  },
  {
    effectId: 'dominance_rabbit',
    nameRu: 'Превосходство кроликов',
    suit: 'rabbit',
    copies: 1,
    kind: 'dominance',
    craftCost: [],
    textRu: 'При 10+ ПО сыграй днём: убери маркер очков. Побеждаешь в начале своего Утра, если правишь 3 кроличьими полянами.',
    lawRef: '3.3',
  },
  {
    effectId: 'dominance_mouse',
    nameRu: 'Превосходство мышей',
    suit: 'mouse',
    copies: 1,
    kind: 'dominance',
    craftCost: [],
    textRu: 'При 10+ ПО сыграй днём: убери маркер очков. Побеждаешь в начале своего Утра, если правишь 3 мышиными полянами.',
    lawRef: '3.3',
  },
  {
    effectId: 'dominance_bird',
    nameRu: 'Превосходство птиц',
    suit: 'bird',
    copies: 1,
    kind: 'dominance',
    craftCost: [],
    textRu: 'При 10+ ПО сыграй днём: убери маркер очков. Побеждаешь в начале своего Утра, если правишь 2 противоположными углами.',
    lawRef: '3.3',
  },
  // Ambush (5)
  {
    effectId: 'ambush',
    nameRu: 'Засада',
    suit: 'fox',
    copies: 1,
    kind: 'ambush',
    craftCost: [],
    textRu: 'В защите на лисьей поляне перед броском кубов нанеси 2 удара. Атакующий может отменить своей Засадой.',
    lawRef: '4.3.1',
  },
  {
    effectId: 'ambush',
    nameRu: 'Засада',
    suit: 'rabbit',
    copies: 1,
    kind: 'ambush',
    craftCost: [],
    textRu: 'В защите на кроличьей поляне перед броском кубов нанеси 2 удара. Атакующий может отменить своей Засадой.',
    lawRef: '4.3.1',
  },
  {
    effectId: 'ambush',
    nameRu: 'Засада',
    suit: 'mouse',
    copies: 1,
    kind: 'ambush',
    craftCost: [],
    textRu: 'В защите на мышиной поляне перед броском кубов нанеси 2 удара. Атакующий может отменить своей Засадой.',
    lawRef: '4.3.1',
  },
  {
    effectId: 'ambush',
    nameRu: 'Засада',
    suit: 'bird',
    copies: 2,
    kind: 'ambush',
    craftCost: [],
    textRu: 'В защите на любой поляне перед броском кубов нанеси 2 удара. Атакующий может отменить своей подходящей Засадой.',
    lawRef: '4.3.1',
  },
  // Items (20)
  { effectId: 'item_bag', nameRu: 'Птичий узелок', suit: 'bird', copies: 1, kind: 'item', craftCost: ['mouse'], itemReward: 'bag', vpReward: 1, textRu: 'Смастери Сумку из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_boots', nameRu: 'Лесные скороходы', suit: 'bird', copies: 1, kind: 'item', craftCost: ['rabbit'], itemReward: 'boots', vpReward: 1, textRu: 'Смастери Сапоги из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_sword', nameRu: 'Торговец оружием', suit: 'bird', copies: 1, kind: 'item', craftCost: ['fox', 'fox'], itemReward: 'sword', vpReward: 2, textRu: 'Смастери Меч из запаса и получи +2 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_crossbow', nameRu: 'Арбалет', suit: 'bird', copies: 1, kind: 'item', craftCost: ['fox'], itemReward: 'crossbow', vpReward: 1, textRu: 'Смастери Арбалет из запаса и получи +1 ПО.', lawRef: '4.1.2' },

  { effectId: 'item_bag', nameRu: 'Поношенный ранец', suit: 'fox', copies: 1, kind: 'item', craftCost: ['mouse'], itemReward: 'bag', vpReward: 1, textRu: 'Смастери Сумку из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_boots', nameRu: 'Походное снаряжение', suit: 'fox', copies: 1, kind: 'item', craftCost: ['rabbit'], itemReward: 'boots', vpReward: 1, textRu: 'Смастери Сапоги из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_tea', nameRu: 'Корешковый чай', suit: 'fox', copies: 1, kind: 'item', craftCost: ['mouse'], itemReward: 'tea', vpReward: 2, textRu: 'Смастери Чай из запаса и получи +2 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_sword', nameRu: 'Лисья сталь', suit: 'fox', copies: 1, kind: 'item', craftCost: ['fox', 'fox'], itemReward: 'sword', vpReward: 2, textRu: 'Смастери Меч из запаса и получи +2 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_hammer', nameRu: 'Наковальня', suit: 'fox', copies: 1, kind: 'item', craftCost: ['fox'], itemReward: 'hammer', vpReward: 2, textRu: 'Смастери Молот из запаса и получи +2 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_coin', nameRu: 'Плата за крышу', suit: 'fox', copies: 1, kind: 'item', craftCost: ['rabbit', 'rabbit'], itemReward: 'coin', vpReward: 3, textRu: 'Смастери Монеты из запаса и получи +3 ПО.', lawRef: '4.1.2' },

  { effectId: 'item_bag', nameRu: 'Тропа контрабандиста', suit: 'rabbit', copies: 1, kind: 'item', craftCost: ['mouse'], itemReward: 'bag', vpReward: 1, textRu: 'Смастери Сумку из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_boots', nameRu: 'В гости к друзьям', suit: 'rabbit', copies: 1, kind: 'item', craftCost: ['rabbit'], itemReward: 'boots', vpReward: 1, textRu: 'Смастери Сапоги из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_tea', nameRu: 'Корешковый чай', suit: 'rabbit', copies: 1, kind: 'item', craftCost: ['mouse'], itemReward: 'tea', vpReward: 2, textRu: 'Смастери Чай из запаса и получи +2 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_coin', nameRu: 'Ярмарка выпечки', suit: 'rabbit', copies: 1, kind: 'item', craftCost: ['rabbit', 'rabbit'], itemReward: 'coin', vpReward: 3, textRu: 'Смастери Монеты из запаса и получи +3 ПО.', lawRef: '4.1.2' },

  { effectId: 'item_bag', nameRu: 'Мышь в мешке', suit: 'mouse', copies: 1, kind: 'item', craftCost: ['mouse'], itemReward: 'bag', vpReward: 1, textRu: 'Смастери Сумку из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_boots', nameRu: 'Походное снаряжение', suit: 'mouse', copies: 1, kind: 'item', craftCost: ['rabbit'], itemReward: 'boots', vpReward: 1, textRu: 'Смастери Сапоги из запаса и получи +1 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_tea', nameRu: 'Корешковый чай', suit: 'mouse', copies: 1, kind: 'item', craftCost: ['mouse'], itemReward: 'tea', vpReward: 2, textRu: 'Смастери Чай из запаса и получи +2 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_sword', nameRu: 'Меч', suit: 'mouse', copies: 1, kind: 'item', craftCost: ['fox', 'fox'], itemReward: 'sword', vpReward: 2, textRu: 'Смастери Меч из запаса и получи +2 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_coin', nameRu: 'Инвестиции', suit: 'mouse', copies: 1, kind: 'item', craftCost: ['rabbit', 'rabbit'], itemReward: 'coin', vpReward: 3, textRu: 'Смастери Монеты из запаса и получи +3 ПО.', lawRef: '4.1.2' },
  { effectId: 'item_crossbow', nameRu: 'Арбалет', suit: 'mouse', copies: 1, kind: 'item', craftCost: ['fox'], itemReward: 'crossbow', vpReward: 1, textRu: 'Смастери Арбалет из запаса и получи +1 ПО.', lawRef: '4.1.2' },
];

const STANDARD_EFFECTS: CardTemplate[] = [
  { effectId: 'armorers', nameRu: 'Оружейники', suit: 'bird', copies: 2, kind: 'persistent', craftCost: ['fox'], textRu: 'В бою можешь сбросить эту карту, чтобы проигнорировать все выпавшие на кубиках удары врага.', lawRef: '4.1' },
  { effectId: 'sappers', nameRu: 'Сапёры', suit: 'bird', copies: 2, kind: 'persistent', craftCost: ['mouse'], textRu: 'В защите в бою можешь сбросить эту карту, чтобы нанести 1 дополнительный удар.', lawRef: '4.1' },
  { effectId: 'brutal_tactics', nameRu: 'Жестокая тактика', suit: 'bird', copies: 2, kind: 'persistent', craftCost: ['fox', 'fox'], textRu: 'В атаке можешь нанести 1 дополнительный удар, но тогда защитник получает +1 ПО.', lawRef: '4.1' },
  { effectId: 'royal_claim', nameRu: 'Королевская заявка', suit: 'bird', copies: 1, kind: 'persistent', craftCost: ['any', 'any', 'any', 'any'], textRu: 'В Утро можешь сбросить эту карту, чтобы получить по 1 ПО за каждую поляну под своим правлением.', lawRef: '4.1' },

  { effectId: 'favor_foxes', nameRu: 'Милость лис', suit: 'fox', copies: 1, kind: 'immediate', craftCost: ['fox', 'fox', 'fox'], textRu: 'Мгновенно убери ВСЕ вражеские компоненты со всех лисьих полян (получая ПО за здания и жетоны).', lawRef: '4.1.3' },
  { effectId: 'stand_and_deliver', nameRu: 'Кошелёк или жизнь', suit: 'fox', copies: 2, kind: 'persistent', craftCost: ['mouse', 'mouse', 'mouse'], textRu: 'В Утро можешь взять случайную карту у соперника, но он получает +1 ПО.', lawRef: '4.1' },
  { effectId: 'tax_collector', nameRu: 'Сборщик налогов', suit: 'fox', copies: 3, kind: 'persistent', craftCost: ['fox', 'rabbit', 'mouse'], textRu: 'Раз в День можешь убрать одного своего воина с карты, чтобы взять 1 карту.', lawRef: '4.1' },

  { effectId: 'favor_rabbits', nameRu: 'Милость кроликов', suit: 'rabbit', copies: 1, kind: 'immediate', craftCost: ['rabbit', 'rabbit', 'rabbit'], textRu: 'Мгновенно убери ВСЕ вражеские компоненты со всех кроличьих полян (получая ПО за здания и жетоны).', lawRef: '4.1.3' },
  { effectId: 'command_warren', nameRu: 'Командный пункт', suit: 'rabbit', copies: 2, kind: 'persistent', craftCost: ['rabbit', 'rabbit'], textRu: 'В начале Дня можешь начать одно сражение.', lawRef: '4.1' },
  { effectId: 'cobbler', nameRu: 'Сапожник', suit: 'rabbit', copies: 2, kind: 'persistent', craftCost: ['rabbit', 'rabbit'], textRu: 'В начале Вечера можешь совершить одно перемещение.', lawRef: '4.1' },
  { effectId: 'better_burrow_bank', nameRu: 'Надёжный банк', suit: 'rabbit', copies: 2, kind: 'persistent', craftCost: ['rabbit', 'rabbit'], textRu: 'В начале Утра ты и выбранный другой игрок берёте по 1 карте.', lawRef: '4.1' },

  { effectId: 'favor_mice', nameRu: 'Милость мышей', suit: 'mouse', copies: 1, kind: 'immediate', craftCost: ['mouse', 'mouse', 'mouse'], textRu: 'Мгновенно убери ВСЕ вражеские компоненты со всех мышиных полян (получая ПО за здания и жетоны).', lawRef: '4.1.3' },
  { effectId: 'codebreakers', nameRu: 'Дешифровщики', suit: 'mouse', copies: 2, kind: 'persistent', craftCost: ['mouse'], textRu: 'Раз в День можешь посмотреть руку выбранного соперника.', lawRef: '4.1' },
  { effectId: 'scouting_party', nameRu: 'Разведчики', suit: 'mouse', copies: 2, kind: 'persistent', craftCost: ['mouse', 'mouse'], textRu: 'На тебя не действуют вражеские карты Засады.', lawRef: '4.3.1' },
];

const EXILES_EFFECTS: CardTemplate[] = [
  { effectId: 'saboteurs', nameRu: 'Диверсанты', suit: 'bird', copies: 3, kind: 'persistent', craftCost: ['any'], textRu: 'В начале Утра можешь сбросить эту карту, чтобы сбросить выложенную постоянную карту соперника.', lawRef: '4.1' },
  { effectId: 'eyrie_emigre', nameRu: 'Эмигрант Династий', suit: 'bird', copies: 1, kind: 'persistent', craftCost: ['fox', 'fox'], textRu: 'В конце Утра соверши перемещение, а затем начни бой на конечной поляне (иначе сбрось эту карту).', lawRef: '4.1' },
  { effectId: 'corvid_planners', nameRu: 'Планировщики ворон', suit: 'bird', copies: 1, kind: 'persistent', craftCost: ['any', 'any'], textRu: 'При перемещении можешь игнорировать правило правления поляной.', lawRef: '4.2.1' },
  { effectId: 'boat_builders', nameRu: 'Корабелы', suit: 'bird', copies: 1, kind: 'persistent', craftCost: ['any', 'any'], textRu: 'Считаешь реки обычными открытыми тропами.', lawRef: '4.2' },
  { effectId: 'soup_kitchens', nameRu: 'Полевые кухни', suit: 'bird', copies: 1, kind: 'persistent', craftCost: ['fox', 'rabbit', 'mouse'], textRu: 'Твои жетоны теперь считаются при определении правления, и каждый твой жетон даёт 2 очка правления.', lawRef: '2.5' },

  { effectId: 'partisans_fox', nameRu: 'Партизаны лис', suit: 'fox', copies: 1, kind: 'persistent', craftCost: ['fox'], textRu: 'В бою на лисьей поляне можешь нанести +1 удар, сбросив все карты из руки, кроме лисьих.', lawRef: '4.3' },
  { effectId: 'propaganda_bureau', nameRu: 'Бюро пропаганды', suit: 'fox', copies: 1, kind: 'persistent', craftCost: ['any', 'any', 'any'], textRu: 'Раз в День можешь потратить карту масти поляны, чтобы заменить там вражеского воина своим.', lawRef: '4.1' },
  { effectId: 'false_orders', nameRu: 'Ложные приказы', suit: 'fox', copies: 2, kind: 'persistent', craftCost: ['fox'], textRu: 'В Утро можешь сбросить эту карту, чтобы переместить половину воинов врага (округляя вверх) с поляны на соседнюю.', lawRef: '4.1' },
  { effectId: 'informants', nameRu: 'Осведомители', suit: 'fox', copies: 2, kind: 'persistent', craftCost: ['fox', 'fox'], textRu: 'Вечером, если должен брать карты, можешь сбросить эту карту и вместо добора забрать одну Засаду из сброса.', lawRef: '4.1' },

  { effectId: 'partisans_rabbit', nameRu: 'Партизаны кроликов', suit: 'rabbit', copies: 1, kind: 'persistent', craftCost: ['rabbit'], textRu: 'В бою на кроличьей поляне можешь нанести +1 удар, сбросив все карты из руки, кроме кроличьих.', lawRef: '4.3' },
  { effectId: 'tunnels_card', nameRu: 'Туннели', suit: 'rabbit', copies: 2, kind: 'persistent', craftCost: ['rabbit'], textRu: 'Поляны с любыми твоими компонентами ремесла считаются соседними друг с другом.', lawRef: '4.2' },
  { effectId: 'charm_offensive', nameRu: 'Обаяние', suit: 'rabbit', copies: 1, kind: 'persistent', craftCost: ['rabbit'], textRu: 'В начале Вечера можешь взять 1 карту и выбрать соперника, который получит +1 ПО.', lawRef: '4.1' },
  { effectId: 'coffin_makers', nameRu: 'Гробовщики', suit: 'rabbit', copies: 1, kind: 'persistent', craftCost: ['rabbit', 'rabbit'], textRu: 'Погибающие воины попадают на эту карту (+1 ПО за каждых 5 воинов в начале Утра, затем они возвращаются в запасы).', lawRef: '4.1' },
  { effectId: 'swap_meet', nameRu: 'Обмен', suit: 'rabbit', copies: 2, kind: 'persistent', craftCost: ['rabbit'], textRu: 'Раз в Утро можешь взять случайную карту у соперника и отдать ему любую карту с руки.', lawRef: '4.1' },

  { effectId: 'partisans_mouse', nameRu: 'Партизаны мышей', suit: 'mouse', copies: 1, kind: 'persistent', craftCost: ['mouse'], textRu: 'В бою на мышиной поляне можешь нанести +1 удар, сбросив все карты из руки, кроме мышиных.', lawRef: '4.3' },
  { effectId: 'league_of_mice', nameRu: 'Лига отважных мышей', suit: 'mouse', copies: 2, kind: 'persistent', craftCost: ['mouse'], textRu: 'Раз в День можешь повернуть свой созданный предмет, чтобы совершить перемещение или начать бой.', lawRef: '4.1' },
  { effectId: 'murine_brokers', nameRu: 'Мышиные брокеры', suit: 'mouse', copies: 1, kind: 'persistent', craftCost: ['mouse', 'mouse'], textRu: 'Когда другой игрок мастерит предмет, возьми 1 карту.', lawRef: '4.1' },
  { effectId: 'master_engravers', nameRu: 'Мастера-гравёры', suit: 'mouse', copies: 1, kind: 'persistent', craftCost: ['mouse', 'mouse'], textRu: 'Когда мастеришь предмет, получай +1 дополнительное ПО.', lawRef: '4.1.2' },
];

export function buildDeck(deckType: DeckType, playerCount: number): DeckCard[] {
  const templates = [
    ...SHARED_CARDS,
    ...(deckType === 'exiles' ? EXILES_EFFECTS : STANDARD_EFFECTS),
  ];
  const cards: DeckCard[] = [];
  let seq = 1;
  for (const tpl of templates) {
    if (playerCount <= 2 && tpl.kind === 'dominance') {
      continue;
    }
    for (let i = 0; i < tpl.copies; i += 1) {
      cards.push({
        id: `c_${deckType}_${seq}`,
        effectId: tpl.effectId,
        nameRu: tpl.nameRu,
        suit: tpl.suit,
        kind: tpl.kind,
        craftCost: [...tpl.craftCost],
        itemReward: tpl.itemReward,
        vpReward: tpl.vpReward,
        textRu: tpl.textRu,
        lawRef: tpl.lawRef,
      });
      seq += 1;
    }
  }
  return shuffleArray(cards);
}

export function buildQuestDeck(): QuestCard[] {
  const raw: Array<[string, 'fox' | 'rabbit' | 'mouse', [QuestCard['items'][0], QuestCard['items'][1]]]> = [
    ['Изгнание бандитов', 'fox', ['sword', 'torch']],
    ['Поручение', 'fox', ['tea', 'boots']],
    ['Сбор средств', 'fox', ['tea', 'coin']],
    ['Логистика', 'fox', ['boots', 'bag']],
    ['Починка навеса', 'fox', ['torch', 'hammer']],

    ['Охрана тропы', 'rabbit', ['torch', 'sword']],
    ['Укрощение медведя', 'rabbit', ['sword', 'crossbow']],
    ['Помощь травнику', 'rabbit', ['tea', 'bag']],
    ['Доставка посылки', 'rabbit', ['boots', 'torch']],
    ['Временный приют', 'rabbit', ['torch', 'bag']],

    ['Изгнание бандитов', 'mouse', ['sword', 'sword']],
    ['Защита кладовой', 'mouse', ['torch', 'crossbow']],
    ['Срочное письмо', 'mouse', ['boots', 'boots']],
    ['Речь на площади', 'mouse', ['torch', 'tea']],
    ['Кузнечная помощь', 'mouse', ['hammer', 'sword']],
  ];

  return shuffleArray(
    raw.map(([nameRu, suit, items], idx) => ({
      id: `q_${idx + 1}`,
      nameRu,
      suit,
      items,
    })),
  );
}
