(()=>{
const make=(parent,tag,text,cls='')=>{
 const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n
}
const keys=['morning','day','evening']
function phases(p,id){
 const box=$('#phaseNow'),book=window.fieldBook.book[id]
 box.replaceChildren()
 box.hidden=!book||id==='C'
 if(box.hidden)return
 const phase=p.phaseTurn===data.turn?p.stage:0,key=keys[phase],lines=book[key]
 const title=make(box,'div','','phaseStrip '+key)
 make(title,'span',window.fieldBook.labels[key])
 make(box,'h3',lines[0])
 lines.slice(1).forEach((line,i)=>{
  const d=make(box,'details','')
  const cut=line.indexOf('. ')
  const summary=make(d,'summary',cut>0&&cut<34?line.slice(0,cut):'Шаг '+(i+1)+' · '+line.split('. ')[0])
  const glyph=/сраж|бой|битв/i.test(line)?'battle':/перемещ|марш/i.test(line)?'move':/вербов|пополн/i.test(line)?'recruit':/мастер|ремесл/i.test(line)?'craft':/карт/i.test(line)?'cards':'next'
  summary.insertAdjacentHTML('afterbegin',actionIcon(glyph))
  make(d,'p',cut>0&&cut<34?line.slice(cut+2):line)
 })
 const next=make(box,'button',phase===2?'Завершить ход':'Перейти · '+window.fieldBook.labels[keys[phase+1]])
 next.insertAdjacentHTML('afterbegin',actionIcon(phase===2?'check':'next'))
 next.onclick=()=>{
  if(phase===2)return $('#advance').click()
  remember('Смена фазы');p.stage=phase+1;p.phaseTurn=data.turn;save()
 }
}
function tracks(c){
 const b=$('#catStats')
 b.replaceChildren()
 make(b,'span','В запасе · '+(25-c.army)+' воинов    /    На поле · '+c.wood+' дерева')
 for(const [key,name,vp] of [['mill','Лесопилки',[0,1,2,3,4,5]],['shop','Мастерские',[0,2,2,3,4,5]],['camp','Казармы',[0,1,2,3,3,4]]]){
  const row=make(b,'span','','track')
  make(row,'strong',name)
  vp.forEach((v,i)=>make(row,'i',i<c[key]?'✓':'+'+v,i<c[key]?'placed':i===c[key]?'next':''))
 }
 make(b,'span','Награда за постройку в ПО · изменить запасы')
}
function cardFace(el,card){
 el.style.setProperty('--ink',['#ba6347','#bc8b2f','#a33d4b','#416e99'][card.suit])
 make(el,'small',suits[card.suit])
 make(el,'b',card.name)
 if(!card.suit)return
 const sym=make(el,'img','')
 sym.src='fieldbook/'+['mouse','rabbit','fox','bird'][card.suit]+'.svg'
 sym.alt=''
 if(!card.suit)sym.remove()
}
function hand(p,id){
 const fan=$('#fan')
 fan.replaceChildren()
 fan.hidden=!p?.cards?.length||data.players.length!==1
 if(fan.hidden)return
 const n=p.cards.length
 fan.classList.toggle('many',n>7)
 p.cards.forEach((card,i)=>{
  const b=make(fan,'button','','paper')
  const z=(i-(n-1)/2)/Math.max(1,(n-1)/2)
  b.style.setProperty('--dx',(z*Math.min(34,(n-1)*11))+'%')
  b.style.setProperty('--tilt',z*12+'deg')
  b.style.setProperty('--dy',z*z*14+'px')
  cardFace(b,card)
  b.onclick=()=>{
   const dlg=$('#inspectCard')
   dlg.replaceChildren()
   const face=make(dlg,'div','','paper')
   cardFace(face,card)
   const points=({Сапоги:1,Сумка:1,Арбалет:1,Монеты:3,Чай:2,Меч:2,Молот:2})[card.name]
   const en=document.documentElement.lang==='en'
   const hint=points?(en?'Item · '+points+' VP before faction effects':'Предмет · '+points+' ПО до поправок фракции'):card.name==='Засада'?(en?'Before rolling, deal 2 hits as defender in a matching clearing. A matching counter-ambush cancels this.':'Защищаясь на подходящей поляне, нанеси 2 удара до броска. Встречная засада отменяет эффект.'):card.name==='Доминирование'?(en?'With 10+ VP, activate during Daylight to change your victory condition.':'При 10 ПО или больше можно активировать днём и сменить условие победы.'):(en?'Check the printed card for its cost and effect.':'Стоимость и эффект проверь на карте из своей колоды.')
   make(face,'span',hint)

   const action=(label,fn)=>make(dlg,'button',label).onclick=()=>{dlg.close();fn()}
   const c=id==='C'?p.cats:null
   if(c?.phase===1&&!['Засада','Доминирование'].includes(card.name)&&c.shop){
    make(dlg,'small','Проверь стоимость и масти мастерских на столе.')
    action('Смастерить',()=>{remember('Ремесло');p.score+=useCard(data.pack,p,i,true);save('Ремесло · '+card.name)})
   }
   if(c?.phase===2&&card.suit===3)action('+1 действие',()=>{remember('Карта птицы');useCard(data.pack,p,i,false);c.left++;save('Дополнительное действие')})
   if(c?.phase===2&&c.left&&c.mill&&c.wood<8)action('Сверхурочные · +1 дерево',()=>{remember('Сверхурочные');useCard(data.pack,p,i,false);c.left--;c.wood++;save('Сверхурочные')})
   if(!c&&!['Засада','Доминирование'].includes(card.name))action('На стол',()=>{remember('Карта на стол');p.built.push(...p.cards.splice(i,1));save('На столе · '+card.name)})
   action('Сбросить карту',()=>{remember('Сброс карты');useCard(data.pack,p,i,false);save('Сброс · '+card.name)})
   action('В руку',()=>{})
   dlg.showModal()
  }
 })
}
window.renderPlay=(p,id)=>{
 const live=!!p&&!!id
 $('#game').classList.toggle('playing',live)
 $('#manualNow').hidden=$('#askNow').hidden=!live
 $('#roundNow').textContent=live?'Ход '+data.turn:''
 $('#back').textContent=live?'Выйти':'В меню'
 $('#fan').hidden=$('#phaseNow').hidden=true
 $('#deckNow').textContent='Колода · '+(data.pack?.draw.length??0)
 if(!live)return
 $('#deckNow').insertAdjacentHTML('afterbegin',actionIcon('cards'))
 $('#diceNow').innerHTML=actionIcon('dice')+'<span>Бросить кубики</span>'
 if(id==='W')id='V'
 $('#manualNow').onclick=()=>{go('faction-'+id);window.scrollTo(0,0)}
 $('#askNow').onclick=()=>{go('expert');window.scrollTo(0,0)}
 phases(p,id)
 if(id==='C')tracks(p.cats)
 else $('#advance').hidden=!!window.fieldBook.book[id]
 hand(p,id)
}
if(!$('#game').hidden&&solo&&data.turn)render()
})()
