(()=>{
const root=$('#learn'),search=$('#searchRules')
const pic=k=>'<img alt="" src="smooth-'+k+'.png">'
const suit=k=>'<img alt="" src="fieldbook/'+k+'.svg">'
const row=(...items)=>'<div class="demo">'+items.join('')+'</div>'
const text=(ru,en)=>document.documentElement.lang==='en'?en:ru
const add=(el,t,html)=>{const a=document.createElement(t);a.innerHTML=html;el.append(a);return a}
function showLesson(){
 root.replaceChildren()
 const en=document.documentElement.lang==='en'
 const h=add(root,'div','<small>ROOT &nbsp; / &nbsp; 15 '+text('МИН','MIN')+'</small><h2>'+text('Первая партия','Your first game')+'</h2>')
 h.className='learnHead'
 const lesson=(title,visual,ru,english)=>{
  const box=add(root,'section','')
  add(box,'h3','<em>'+root.querySelectorAll('section').length+'</em>'+title)
  add(box,'div',visual)
  for(const sentence of (en?english:ru).split('|'))add(box,'p',sentence)
  return box
 }
 lesson(text('Зачем играть','How to win'),row(pic('C'),'<strong>28</strong> → <strong>30</strong>',pic('E')),
 'Каждый управляет своей фракцией. Коты строят здания, птицы удерживают гнёзда, а Союз распространяет сочувствие. Первый, кто набрал 30 победных очков (ПО), сразу побеждает.|Например, у тебя 28 ПО. Построил мастерскую за 2 ПО — игра закончена. Ждать конца круга не нужно.',
 'Each player controls a faction. Cats build, birds maintain roosts and the Alliance spreads sympathy. Reach 30 victory points (VP) to win immediately.|At 28 VP, building a workshop worth 2 VP wins the game. Do not finish the round.')
 lesson(text('Подготовь стол','Set up the table'),row(pic('C'),pic('E'),pic('A'),pic('V')),
 'Для первой партии возьми осеннюю карту. Вдвоём попробуйте котов и птиц. Втроём добавьте Союз, вчетвером — Бродягу.|Определите первого игрока, ходите по часовой стрелке. Положите все маркеры очков на 0. Перемешайте одну колоду и раздайте по 3 карты в закрытую. Вдвоём сначала уберите карты превосходства.|Положите руины в отмеченные ячейки, подготовьте предметы по значкам на поле и два кубика. Разложите фракции по буквам на обороте планшетов, начиная с A. Ниже можно открыть свою раскладку.',
 'Try the autumn map. Start with Cats and Eyrie for two, add the Alliance for three and Vagabond for four.|Choose a first player and play clockwise. Start at 0 VP. Shuffle one deck and deal three private cards each. For two players, remove dominance cards first.|Place ruins on marked slots, prepare the item supply and two dice. Set up factions in letter order on the backs of the boards, starting with A.')
 const example=lesson(text('Кто правит поляной','Who rules a clearing'),row(pic('C'),pic('C'),'<strong>2 : 1</strong>',pic('E')),
 'Поляны — большие круги, тропы соединяют соседние поляны. На каждой отдельно сложи своих воинов и здания. Жетоны вроде древесины не считаются.|Коты с двумя воинами правят против одной птицы. Добавь птицам гнездо — счёт станет 2 на 2. Обычно при ничьей никто не правит, но птицы выигрывают такую ничью благодаря своей способности.',
 'Clearings are circles joined by paths. Count each faction’s warriors and buildings in each clearing. Tokens such as wood do not count.|Two cats rule against one bird. Add a roost and it is 2 to 2. Normally no one rules a tie, but the Eyrie wins this tie.')
 const toggle=add(example,'button',text('Добавить гнездо','Add a roost'))
 let tied=false
 toggle.onclick=()=>{tied=!tied;example.querySelector('strong').textContent=tied?'2 : 2':'2 : 1';toggle.textContent=tied?text('Правят птицы · убрать гнездо','Birds rule · remove roost'):text('Правят коты · добавить гнездо','Cats rule · add a roost')}
 lesson(text('Как проходит ход','Your turn'),['morning','day','evening'].map((k,i)=>'<div class="phaseStrip '+k+'"><span>'+(en?['Birdsong','Daylight','Evening']:['Утро','День','Вечер'])[i]+'</span></div>').join(''),
 'Сверяйся со своим планшетом сверху вниз. Заверши все три фазы, затем передай ход соседу слева. Количество действий зависит от фракции.|Пример за котов. Утром положи древесину на лесопилки. Днём можешь мастерить, затем выполни до 3 действий. Вечером возьми карты по планшету и сбрось лишние до 5.',
 'Read your board from top to bottom. Finish all three phases before passing play to the left. Each faction has its own action limit.|Cats place wood at sawmills, may craft and take up to three actions, then draw as shown on their board and discard down to five.')
 lesson(text('Как перемещаться','Moving warriors'),row(pic('C'),' ● ─────→ ● ',pic('E')),
 'Перемести одного или сразу нескольких своих воинов с одной поляны на соседнюю по тропе. Ты должен править в начале пути или в конце. Проверь это до перемещения.|Можно войти на вражескую поляну из своей. Бой сам не начинается — на него нужно отдельное действие.',
 'Move one or more warriors along a path to an adjacent clearing. Before moving, you must rule the origin or destination.|You can enter an enemy clearing from one you rule. Moving does not start a battle.')
 const fight=lesson(text('Попробуй бой','Try a battle'),row(pic('C'),'<strong>3 : 1</strong>',pic('E')),
 'У тебя 2 кота. На поляне противник с 1 птицей и гнездом. Объяви атаку. Защитник может сыграть подходящую засаду на 2 удара, а ты — отменить её своей подходящей засадой. Если атакующих воинов не осталось, бой окончен.|Без засады брось два кубика. Атакующий обычно берёт большее число, защитник — меньшее. Удары с кубиков ограничены числом своих воинов до потерь. При атаке беззащитных построек или жетонов есть 1 дополнительный удар.|Потери одновременны. Сначала каждый снимает своих воинов, потом сам выбирает свои здания и жетоны. За каждое убранное вражеское здание или жетон получи 1 ПО. За обычного воина — 0.',
 'You have two cats against one bird and a roost. Declare the defender. They may play a matching ambush for two hits. Cancel it with your own matching ambush. If no attackers remain, stop.|Roll two dice. The attacker usually takes the higher roll. Each side caps rolled hits at its warrior count before losses. Attacking defenseless buildings or tokens gives an extra hit.|Resolve hits together. Remove your own warriors first, then choose your buildings or tokens. Each enemy building or token removed earns 1 VP. Ordinary warriors give none.')
 const result=add(fight,'p',''),roll=add(fight,'button',text('Бросить ещё раз','Roll again'))
 function battle(x,y){
  const a=Math.min(2,Math.max(x,y)),d=Math.min(1,x,y)
  fight.querySelector('strong').textContent=x+' : '+y
  result.textContent=en?'Hits dealt: '+a+' · Taken: '+d+(a===2?' · Roost removed, +1 VP':' · Roost survives, 0 VP'):'Наносишь '+a+' · Получаешь '+d+(a===2?' · Гнездо уничтожено, +1 ПО':' · Гнездо осталось, 0 ПО')
 }
 battle(3,1);roll.onclick=()=>battle(Math.random()*4|0,Math.random()*4|0)
 lesson(text('Карты и ремесло','Cards and crafting'),row(suit('fox'),suit('rabbit'),suit('bird')),
 'Масть карты смотри в левом верхнем углу. Лиса, кролик и мышь соответствуют полянам. Птица обычно заменяет любую масть. При оплате действия сбрось карту, если требуется её потратить.|Для ремесла смотри стоимость внизу слева. Например, две лисы требуют двух подходящих компонентов на лисьих полянах. У котов это мастерские. Каждую используй для ремесла один раз за ход, оставляя на поле.|Создавая предмет, возьми его из запаса, получи указанные ПО и сбрось карту. Если предмета нет, создать его нельзя. Постоянное свойство оставь перед собой, одноразовое выполни и сбрось.',
 'The top left shows suit. Fox, rabbit and mouse match clearings. Birds are usually wild. Spending a card discards it.|Crafting cost is at bottom left. Two foxes require two crafting pieces in fox clearings. Cats use workshops. Activate each piece once per turn without removing it.|For an item, take it from the supply, score the printed VP and discard the card. An unavailable item cannot be crafted. Keep persistent effects in front of you and discard immediate effects after resolving them.')
 add(root,'button',text('Открыть раскладку своей фракции','Choose your faction')).onclick=()=>{go('rules');$('#factionList').scrollIntoView()}
}
window.refreshLesson=showLesson
showLesson()
search.addEventListener('input',()=>{
 const active=!!search.value.trim()
 root.hidden=active
 $('#answers').hidden=!active
 $('#chapters').hidden=true
})
})()
