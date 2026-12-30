const suits=['Мышь','Кролик','Лиса','Птица']
function manifest(modern,duel=false){
 const shared=['Сапоги|Монеты|Арбалет|Сумка|Меч|Чай','Сапоги|Монеты|Сумка|Чай','Сапоги|Монеты|Молот|Сумка|Меч|Чай','Сапоги|Арбалет|Сумка|Меч|Засада']
 const effects=modern?[
 'Гравёры|Брокер|Партизаны мышей|Лига мышей|Лига мышей',
 'Партизаны кроликов|Туннели|Туннели|Обаяние|Гробовщики|Обмен|Обмен',
 'Осведомители|Осведомители|Ложные приказы|Ложные приказы|Бюро пропаганды|Партизаны лис',
 'Диверсанты|Диверсанты|Диверсанты|Эмигрант|Планировщики ворон|Корабелы|Полевые кухни'
 ]:[
 'Милость мышей|Дешифровщики|Дешифровщики|Разведчики|Разведчики',
 'Милость кроликов|Командный пункт|Командный пункт|Сапожник|Сапожник|Банк|Банк',
 'Милость лис|Кошелёк или жизнь|Кошелёк или жизнь|Сборщик налогов|Сборщик налогов|Сборщик налогов',
 'Оружейники|Оружейники|Королевская заявка|Жестокая тактика|Жестокая тактика|Сапёры|Сапёры']
 return shared.flatMap((s,i)=>[...s.split('|'),...effects[i].split('|'),'Засада',...(duel?[]:['Доминирование'])].map(name=>({name,suit:i})))
}
function shufflePile(list){
 for(let i=list.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[list[i],list[j]]=[list[j],list[i]]
 }
 return list
}
function takeCards(pack,p,n){
 while(n-->0){
  if(!pack.draw.length)pack.draw=shufflePile(pack.discard.splice(0))
  if(!pack.draw.length)break
  p.cards.push(pack.draw.pop())
 }
 if(p.cats)p.cats.hand=p.cards.length
}
function dealCards(game){
 const pack=game.pack={draw:shufflePile(manifest(game.options?.deck==='Новая',game.players.length===2)),discard:[]}
 for(const p of game.players){
  p.cards=[];p.built=[]
  takeCards(pack,p,p.cats?.hand??3)
 }
}
function useCard(pack,p,index,craft){
 const [card]=p.cards.splice(index,1)
 const vp=({Сапоги:1,Сумка:1,Арбалет:1,Монеты:3,Чай:2,Меч:2,Молот:2})[card.name]||0
 if(craft&&!vp)p.built.push(card)
 else pack.discard.push(card)
 if(p.cats)p.cats.hand=p.cards.length
 return craft?vp:0
}
function cardChoice(parent,p,craft,bird,done){
 const old=parent.querySelector('.chooseCard')
 if(old){old.remove();return}
 const list=document.createElement('div')
 list.className='chooseCard'
 list.textContent=craft?'Какую карту мастеришь? Проверь стоимость на столе.':'Выбери карту для сброса'
 p.cards.forEach((card,i)=>{
  if(bird&&card.suit!==3||craft&&['Засада','Доминирование'].includes(card.name))return
  const b=document.createElement('button')
  b.textContent=suits[card.suit]+' · '+card.name
  b.onclick=()=>done(i)
  list.append(b)
 })
 if(!list.children.length)list.textContent='Подходящих карт нет'
 parent.append(list)
 list.scrollIntoView({block:'nearest'})
}
function battleHits(roll,a,d,mods){
 const high=Math.max(...roll),low=Math.min(...roll)
 const attack=(mods.dArmor?0:Math.min(a,mods.alliance?low:high))+Number(!d)+Number(!!mods.brutal)+Number(!!mods.commander)+(+mods.extraA||0)
 const defense=(mods.aArmor?0:Math.min(d,mods.alliance?high:low))+Number(!!mods.sappers)+Number(!!mods.plot)+(+mods.extraD||0)
 return [attack,defense]
}
let shownHand=null
function drawTools(p,id){
 const hand=$('#handBody'), tips=$('#turnTips')
 hand.replaceChildren()
 const active=p&&data.pack&&p.cards
 tips.textContent=(!p?'Для подсказок по фракции запусти партию из лобби.':(window.turnNotes?.[id==='W'?'V':id]||'Проверь эффекты карт перед действием.'))
 if(active&&p.cards.length>5)tips.textContent+=' В конце вечера оставь пять карт.'
 if(active&&p.built.length)tips.textContent+=' На столе · '+p.built.map(c=>c.name).join(', ')
 drawBattle(p,id)
 if(!p){hand.textContent='Выбери колоду в лобби и начни партию.';return}
 function button(parent,title,fn){
  const b=document.createElement('button')
  b.textContent=title;b.onclick=fn;parent.append(b);return b
 }
 if(!active){
  button(hand,'Раздать карты для этой партии',()=>{dealCards(data);data.steps=[];save('Колода подключена')})
  return
 }
 const pack=data.pack
 const locked=data.players.length>1&&shownHand!==p
 const title=document.createElement('h2')
 title.textContent='Рука · '+p.cards.length
 hand.append(title)
 if(locked){button(hand,'Показать карты · '+p.name,()=>{shownHand=p;drawTools(p,id)});return}
 const bar=document.createElement('div');bar.className='row'
 bar.textContent='Колода '+pack.draw.length+' · Сброс '+pack.discard.length
 if(data.players.length>1)button(bar,'Скрыть',()=>{shownHand=null;drawTools(p,id)})
 button(bar,'+ Карта',()=>{remember('Добор');takeCards(pack,p,1);save('Добор карты')}).disabled=!pack.draw.length&&!pack.discard.length
 hand.append(bar)
 if(p.cards.length>5){
  const note=document.createElement('p');note.textContent='Лишних карт к концу вечера · '+(p.cards.length-5);hand.append(note)
 }
 for(const built of [false,true]){
  const list=built?p.built:p.cards
  if(built&&list.length){const h=document.createElement('h3');h.textContent='На столе';hand.append(h)}
  const grid=document.createElement('div');grid.className='cardGrid';hand.append(grid)
  list.forEach((card,i)=>{
   const el=document.createElement('div')
   el.className='pocket suit'+card.suit
   const suit=document.createElement('span'),name=document.createElement('b')
   suit.textContent=suits[card.suit];name.textContent=card.name
   el.append(suit,name)
   if(!built&&id!=='C'&&!['Засада','Доминирование'].includes(card.name))button(el,'На стол',()=>{
    remember('Карта на стол');p.built.push(...p.cards.splice(i,1));save('Карта на столе')
   })
   button(el,'Сбросить',()=>{
    remember('Сброс карты')
    pack.discard.push(...list.splice(i,1))
    if(p.cats)p.cats.hand=p.cards.length
    save('Сброшена карта')
   })
   grid.append(el)
  })
 }
}
function drawBattle(p,id){
 const panel=$('#battleControls'), out=$('#hits')
 if(panel.owner!==p||!panel.children.length||panel.built!==p?.built?.length){
  panel.owner=p;panel.built=p?.built?.length
  panel.innerHTML='<div class="duel"><label>Атака<input id="attackN" type="number" inputmode="numeric" min="0" max="99" value="3"></label><label>Защита<input id="defenseN" type="number" inputmode="numeric" min="0" max="99" value="2"></label></div><p>Укажи воинов после засады. Для Бродяги укажи целые мечи.</p><label>Защищается<select id="opponent"><option value="">Выбери фракцию</option></select></label><div id="combatEffects"></div><details><summary>Другие эффекты</summary><div id="otherEffects"></div><div class="duel"><label>+ к атаке<input id="extraA" type="number" min="0" max="30" value="0"></label><label>+ к защите<input id="extraD" type="number" min="0" max="30" value="0"></label></div></details>'
  for(const [key,[name]] of Object.entries(factions)){
   if(key===id)continue
   const option=document.createElement('option');option.value=key;option.textContent=name;$('#opponent').append(option)
  }
  for(const [key,label] of Object.entries({brutal:'Жестокая тактика · +1 удар, защитнику +1 ПО',sappers:'Сапёры у защиты',aArmor:'Оружейники у атаки',dArmor:'Оружейники у защиты',commander:'Командир Династий атакует',plot:'Скрытый заговор на поляне'})){
   const el=document.createElement('label')
   el.innerHTML='<input type="checkbox" id="'+key+'">'+label
   const known=p?.built?.some(c=>c.name===({brutal:'Жестокая тактика',aArmor:'Оружейники'})[key])
   $(known?'#combatEffects':'#otherEffects').append(el)
  }
 }
 function update(){
  const target=$('#opponent').value
  $('#plot').parentElement.hidden=target!=='R'
  const a=+$('#attackN').value,d=+$('#defenseN').value
  if(![...panel.querySelectorAll('input[type=number]')].every(e=>e.value&&e.validity.valid)){out.textContent='Укажи целые числа от нуля.';return}
  if(!a&&!['V','W'].includes(id)){out.textContent='Нет атакующих воинов. Проверь, закончился ли бой после засады.';return}
  if(!data.dice){out.textContent='Перед броском проверь засаду.';return}
  const mods={alliance:target==='A',plot:target==='R'&&$('#plot').checked,extraA:$('#extraA').value,extraD:$('#extraD').value}
  for(const k of ['brutal','sappers','aArmor','dArmor','commander'])mods[k]=$('#'+k).checked
  const [attack,defense]=battleHits(data.dice,a,d,mods)
  const hints=[mods.alliance&&'Больший кубик у Союза',!d&&'Беззащитность +1',mods.brutal&&'Защитнику +1 ПО вручную',mods.plot&&'Заговор +1'].filter(Boolean)
  out.textContent='Удары · атака '+attack+' / защита '+defense+(hints.length?' — '+hints.join(' · '):'')
 }
 panel.oninput=update
 update()
}
