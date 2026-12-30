(()=>{
const theme=$('#theme'),language=$('#language')
const pairs=`Главная|Home
Следующий игрок|Next player
Следующий ход|Next turn
Завершение хода|Turn ended
Засада|Ambush
Доминирование|Dominance
Сапоги|Boots
Монеты|Coins
Арбалет|Crossbow
Сумка|Bag
Меч|Sword
Чай|Tea
Молот|Hammer
Обмен|Swap Meet
Гравёры|Master Engravers
Брокер|Broker
Туннели|Tunnels
Диверсанты|Saboteurs
Ложные приказы|False Orders
Осведомители|Informants
Полевые кухни|Soup Kitchens
Партизаны лис|Fox Partisans
Партизаны мышей|Mouse Partisans
Партизаны кроликов|Rabbit Partisans
Корабелы|Boat Builders
Планировщики ворон|Corvid Planners
Сапожник|Cobbler
Командный пункт|Command Warren
Оружейники|Armorers
Жестокая тактика|Brutal Tactics
Положи по жетону на каждую лесопилку. Если запаса не хватает, выбери, где разместить доступные жетоны.|Place one wood at each sawmill. If short on wood, choose which mills receive it.
Сначала используй доступные мастерские или сразу переходи к действиям.|Use your workshops or skip ahead to actions.
Проверь стоимость и масти мастерских на столе.|Check the cost and workshop suits on the board.
Сверхурочные · +1 дерево|Overwork · +1 wood
+1 действие|+1 action
Правила|Rules
Профиль|Profile
Тема|Theme
Чёрная|Dark
Светлая|Light
Язык|Language
Друзья|Friends
Скоро|Coming soon
Регистрация|Sign up
Локальный профиль|Local profile
Создать лобби|Create lobby
Присоединиться|Join
Продолжить|Continue
Общий счёт|Scoreboard
Установить|Install
Основные правила|Basic rules
ИИ-помощник|AI assistant
За 15 минут|15-minute guide
Задать вопрос|Ask a question
Фракции|Factions
Правила фракций на русском|Faction rules in Russian
Настройки партии|Game setup
Игроки|Players
Рекомендуемые|Recommended
Время на ход|Turn time
Без таймера|No timer
Кубики|Dice
Цифровые|Digital
Физические|Physical
Колода|Deck
Старая|Standard
Новая|Exiles and Partisans
Карта|Map
Осенняя|Autumn
Зимняя|Winter
Озеро|Lake
Горы|Mountain
Осень|Autumn
Зима|Winter
Вы|You
Свободные места пропускаются.|Empty seats are skipped.
Начать партию|Start game
Назад|Back
Начать игру|Start game
Начать новую игру|Start new game
Продолжить прежнюю партию|Resume saved game
Новая игра заменит эту партию и её журнал.|Starting a new game will replace this game and its log.
Выбрать фракции|Choose factions
Состав партии|Lineup
Проверьте выбор перед началом игры.|Check your factions before starting.
Выберите одну свободную фракцию.|Select an available faction.
Удерживайте для подробностей|Hold for details
Сбросить|Reset
Добавить|Add
ИИ|AI
В меню|Menu
Выйти|Exit
Параметры партии|Game settings
Очки|Score
Бой|Battle
Ход|Turn
Карты|Cards
Счёт партии|Scores
Сражение|Battle
Бросить кубики|Roll dice
Утро|Birdsong
День|Daylight
Вечер|Evening
Состав|Pieces
Раскладка|Setup
Способности|Abilities
Спросить о правилах|Ask about rules
Очистить|Clear
Спросить|Ask
Закрыть|Close
Карта партии|Game map
Выбирать автоматически|Auto-select
Выбрать состав|Choose lineup
Имя друга|Friend’s name
Добавить за стол|Add player
Освободить место|Remove player
Журнал партии|Game log
Производство|Production
Ремесло|Craft
Завершить ход|End turn
Смастерить карту|Craft a card
Смастерить|Craft
К действиям|Take actions
К вечеру|Evening
Вербовка выполнена|Recruited
Марш|March
Сверхурочные|Overwork
Лесопилки|Sawmills
Казармы|Recruiters
Мастерские|Workshops
Строительство · цена в древесине|Build · wood cost
Награда за постройку в ПО · изменить запасы|Build VP · edit supply
Мышь|Mouse
Лиса|Fox
Кролик|Rabbit
Птица|Bird
Сбросить карту|Discard card
В руку|Back to hand
На стол|Play
Готово|Done
↶ Отменить|↶ Undo
Подземное герцогство|Underground Duchy
Крылатые династии|Eyrie Dynasties
Маркиза де Коте|Marquise de Cat
Лесной союз|Woodland Alliance
Бродяга|Vagabond
Речное братство|Riverfolk Company
Культ ящериц|Lizard Cult
Вороний заговор|Corvid Conspiracy
Повелитель сотен|Lord of the Hundreds
Хранители в железе|Keepers in Iron
Диаспора кувшинок|Lilypad Diaspora
Сумеречный совет|Twilight Council
Плуты глухолесья|Knaves of the Deepwood
Лягушки · Lilypad Diaspora|Frogs
Летучие мыши · Twilight Council|Bats
Скунсы · Knaves of the Deepwood|Skunks
Понятно|Got it
Например, засада или крафт|Search rules in Russian
Данные хранятся только в этом браузере.|Data is stored in this browser.
Локальный помощник подбирает ответы из правил и данных партии. Расстановку на поле он не видит.|The local assistant answers in Russian using rules and game data. It cannot see the board.`
const dict=new Map(pairs.split('\n').map(l=>l.split('|')))
function translate(x){
 return dict.get(x)??x.replace(/^Колода · /,'Deck · ').replace(/ · (\d+) ПО$/,' · $1 VP').replace(/^Твой ход · /,'Your turn · ').replace(/^(\d+) мин$/,'$1 min').replace(/^Место /,'Seat ').replace(/^Ход (\d+)/,'Turn $1').replace(/^Осталось действий · /,'Actions left · ').replace(/^Собрать древесину/,'Collect wood').replace(/^Ещё варианты/,'More lineups').replace(/^Вербовка ·/,'Recruit ·').replace(' · выбор фракции',' · choose faction').replace(/^В запасе · (\d+) воинов +\/ +На поле · (\d+) дерева/,'Supply · $1 warriors / Board · $2 wood')
}
const memory=new WeakMap()
function update(n){
 if(!n||n.nodeType===8)return
 if(n.nodeType===3){
  if(n.parentElement?.closest('script,style,#learn,#nick,#avatar,#log,.question'))return
  const old=memory.get(n),src=old?.out===n.data?old.src:n.data
  const out=language.value==='en'?src.replace(src.trim(),()=>translate(src.trim())):src
  memory.set(n,{src,out})
  if(out!==n.data)n.data=out
 }else if(n.nodeType===1){
  if(n.tagName==='OPTION'&&!n.hasAttribute('value'))n.value=n.value
  if(n.placeholder){n.dataset.ru??=n.placeholder;n.placeholder=language.value==='en'?translate(n.dataset.ru):n.dataset.ru}
  for(const child of n.childNodes)update(child)
 }
}
function apply(){
 document.documentElement.classList.toggle('light',theme.value==='light')
 document.documentElement.lang=language.value
 try{localStorage.rootTheme=theme.value;localStorage.rootLanguage=language.value}catch{}
 window.refreshLesson?.()
 update(document.body)
}
try{theme.value=localStorage.rootTheme||'dark';language.value=localStorage.rootLanguage||'ru'}catch{}
theme.onchange=language.onchange=apply
apply()
new MutationObserver(records=>{
 for(const r of records)if(r.type==='characterData')update(r.target);else for(const n of r.addedNodes)update(n)
}).observe(document.body,{subtree:true,childList:true,characterData:true})
})()
