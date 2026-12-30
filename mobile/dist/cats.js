function catTurn(p,t){
 const c=p.cats??={wood:0,army:11,hand:3,mill:1,shop:1,camp:1}
 if(c.turn!==t)Object.assign(c,{turn:t,phase:0,left:3,hired:false,drawn:false})
 return c
}
function catPlan(c){
 const wood=Math.min(c.mill,8-c.wood), army=Math.min(c.camp,25-c.army)
 const draw=1+Number(c.camp>=3)+Number(c.camp>=5)
 const next={phase:c.phase+1}, spend={left:c.left-1}
 const actions=[]
 function add(title,note,change,ok=true,kind=''){
  actions.push({title,note,change,ok,kind})
 }
 if(!c.phase)add('Собрать древесину · +'+wood,'Положи по жетону на каждую лесопилку. Если запаса не хватает, выбери, где разместить доступные жетоны.',{...next,wood:c.wood+wood})
 if(c.phase===1){
  add('Смастерить карту','Сверь масти и стоимость карты. Каждую мастерскую можно использовать один раз за ход. Укажи полученные очки.',{hand:c.hand-1},c.shop>0&&c.hand>0,'points')
  add('К действиям','Закончи мастерить карты. Выполни до трёх действий в любом порядке. Между действиями, перед первым или после третьего можно тратить птиц на дополнительные действия.',next)
 }
 if(c.phase===2){
  add('Сражение','Выбери противника на поляне со своими воинами. Проверь засаду перед броском. Потери отметь на шкалах запасов.',spend,c.left>0,'dice')
  add('Марш','Выполни до двух перемещений. Для каждого нужно контролировать начальную или конечную поляну.',spend,c.left>0)
  add(c.hired?'Вербовка выполнена':'Вербовка · +'+army,'Поставь по одному воину на каждой казарме в пределах запаса.',{...spend,hired:true,army:c.army+army},!!c.left&&!c.hired&&army>0)
  for(const [k,name] of [['mill','Лесопилка'],['shop','Мастерская'],['camp','Казарма']]){
   const cost=[0,1,2,3,3,4][c[k]]
   const points={mill:[0,1,2,3,4,5],shop:[0,2,2,3,4,5],camp:[0,1,2,3,3,4]}[k][c[k]]
   add(name+' · '+(cost??'макс.'),'Выбери свободное место на своей поляне. Потрать древесину ('+cost+') с неё или по цепочке своих полян. Укажи очки с открытой ячейки планшета.',{...spend,[k]:c[k]+1,wood:c.wood-cost},!!c.left&&c.wood>=cost,'build')
   actions.at(-1).points=points
  }
  add('Сверхурочные','Потрать карту масти поляны с лесопилкой или птицу. Положи там одну древесину.',{...spend,wood:c.wood+1,hand:c.hand-1},!!(c.left&&c.hand&&c.mill&&c.wood<8))
  add('Карта птицы · +1 действие','Потрать одну карту птицы с руки.',{hand:c.hand-1,left:c.left+1},c.hand>0)
  add('К вечеру',c.left?'Неиспользованные действия сгорят.':'Действия закончились.',next)
 }
 if(c.phase===3&&c.drawn)add('Завершить ход',c.hand>5?'Сбрось лишние карты из руки.':'Карты получены.',{},c.hand<=5,'end')
 else if(c.phase===3)add('Завершить ход','Возьми карт — '+draw+'. '+(c.hand+draw>5?'Сбрось лишние карты — '+(c.hand+draw-5)+'.':'Сбрасывать ничего не нужно.'),{hand:Math.min(5,c.hand+draw)},true,'end')
 return actions
}
function actionIcon(kind){
 if(kind==='bird')return '<span class="birdCard" aria-hidden="true"><img src="fieldbook/bird.svg" alt=""></span>'
 const paths={
 wood:'M3 9 14 4q6-1 7 5v4l-11 7M3 9c-5 5 4 15 8 9s-4-12-8-9Zm3 4 1 2m4-4 7-3',
 craft:'M3 19 14 8l3 3L6 22zM10 5l4-3 8 8-3 4z',
 battle:'M3 3l4 1 12 13-2 2L4 7zM14 20l6-6m-2 4 4 4M14 8l4-4 3-1-1 4-4 4M9 14l-7 8m2-8 6 6',
 move:'M2 12h19m-6-6 6 6-6 6M3 7l5 5-5 5',
 recruit:'M10 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM1 20v-2q0-5 5-5t6 5v2m6-13v10m-5-5h10',
 mill:'M4 20h16l-2-9H6zM12 11V2m-8 8h16M6 4l12 12M18 4 6 16',
 shop:'M3 10l9-7 9 7M5 10v11h14V10M10 21v-7h4v7',
 camp:'M4 21V4h4v4h2V4h4v4h2V4h4v17zM10 21v-6h4v6',
 time:'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 8v5l3 2M9 1h6',
 next:'M4 12h16m-7-7 7 7-7 7',
 cards:'M8 3h12v17H8zM5 6 2 7l3 15 10-1',
 check:'m4 13 5 5L20 6',
 dice:'M3 3h18v18H3zM7 7h.3M12 12h.3M17 17h.3'
 }
 return '<svg class="actIcon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[kind]+'"/></svg>'
}
function renderCats(p){
 const box=$('#cats')
 box.hidden=!p
 $('#advance').hidden=!!p
 if(!p)return
 const c=catTurn(p,data.turn)
 if(p.cards)c.hand=p.cards.length
 const a=catPlan(c)
 if(p.cards&&c.phase===2)a[7].ok=a[7].ok&&p.cards.some(card=>card.suit===3)
 const stats=[['wood','Древесина',8],['army','Воины',25],['hand','Карты',60],['mill','Лесопилки',6],['shop','Мастерские',6],['camp','Казармы',6]]
 $('#turn').textContent='Ход '+data.turn+' · '+p.score+' ПО'
 const icons=[['wood'],['craft','next'],['battle','move','recruit','mill','shop','camp','time','bird','next'],['check']][c.phase]
 const button=(x,i)=>'<button data-act="'+i+'" '+(x.ok?'':'disabled')+'>'+actionIcon(icons[i])+'<span>'+x.title+(x.points?' · +'+x.points+' ПО':'')+'</span></button>'
 const now=[0,1,1,2][c.phase]
 const phaseTitle=['Утро','День','Вечер'][now]
 box.innerHTML='<div class="phaseStrip '+['morning','day','evening'][now]+'"><span>'+phaseTitle+'</span></div>'+
 '<button id="catStats"><span>На столе · изменить</span>'+stats.map(([k,n])=>'<span><b>'+c[k]+'</b>'+n+'</span>').join('')+'</button>'+
 '<div class="catStep"><h3>'+['Производство','Ремесло','Осталось действий · '+c.left,'Добор карт'][c.phase]+'</h3>'+
 (c.phase===2?'<div class="catGrid">'+a.slice(0,3).map(button).join('')+'</div><h4>Строительство · цена в древесине</h4><div class="catGrid">'+a.slice(3,6).map((x,i)=>button(x,i+3)).join('')+'</div>'+button(a[6],6)+button(a[7],7):
 '<p>'+[a[0].note,'Сначала используй доступные мастерские или сразу переходи к действиям.','',a[0].note][c.phase]+'</p>'+(c.phase===1?button(a[0],0):''))+
 button(a.at(-1),a.length-1)+'</div>'
 const statsBtn=$('#catStats')
 statsBtn.onclick=()=>{
  const existing=box.querySelector('.quickStats')
  if(existing){existing.remove();return}
  const panel=document.createElement('div')
  panel.className='quickStats'
  panel.innerHTML=stats.map(([k,n,max])=>'<label>'+n+'<input type="number" inputmode="numeric" min="0" max="'+max+'" required '+(p.cards&&k==='hand'?'disabled':'')+' value="'+c[k]+'"></label>').join('')+'<button>Готово</button>'
  statsBtn.after(panel)
  panel.querySelector('button').onclick=()=>{
   const inputs=[...panel.querySelectorAll('input')]
   if(!inputs.every(el=>el.reportValidity()))return
   if(inputs.every((el,i)=>+el.value===c[stats[i][0]])){panel.remove();return}
   remember('Правка ресурсов')
   stats.forEach(([k],i)=>c[k]=+inputs[i].value)
   save('Маркиза · данные сверены с полем')
  }
 }
 box.querySelectorAll('[data-act]').forEach(btn=>btn.onclick=()=>{
  const x=a[btn.dataset.act]
  if(!x.ok)return
  function commit(points=0,index){
   remember(x.title)
   if(index!==undefined)points=useCard(data.pack,p,index,x.kind==='points')
   const label=x.title+(points?' · +'+points+' ПО':'')
   Object.assign(c,x.change)
   if(p.cards)c.hand=p.cards.length
   p.score+=points
   if(x.kind==='end'){
    if(p.cards&&!c.drawn){
     takeCards(data.pack,p,1+Number(c.camp>=3)+Number(c.camp>=5))
     c.drawn=true
    }
    if(p.cards?.length>5){
     save('Вечер · оставь пять карт')
     if($('#handNow').hidden)showExtra('handNow')
     return
    }
    data.turn++
    data.started=Date.now()
    closeExtras()
    save('Ход '+data.turn+' · '+current().name)
    return
   }
   save('Маркиза · '+label)
   if(x.kind==='dice'){
    data.dice=null;picked=[null,null];save()
    if($('#battleNow').hidden)showExtra('battleNow')
    $('#battleNow').scrollIntoView({block:'start'})
   }
  }
  if(p.cards&&x.kind!=='end'&&x.change.hand<c.hand){
   cardChoice(box.querySelector('.catStep'),p,x.kind==='points',x.title.startsWith('Карта птицы'),i=>commit(0,i))
   return
  }
  if(x.kind!=='points')return commit(x.points)
  const open=box.querySelector('.craftPoints')
  if(open){open.remove();return}
  const panel=document.createElement('div')
  panel.className='craftPoints'
  panel.innerHTML='<span>Очки за карту</span>'+[0,1,2,3].map(n=>'<button>+'+n+'</button>').join('')
  panel.querySelectorAll('button').forEach((el,n)=>el.onclick=()=>commit(n))
  btn.after(panel)
 })
}
