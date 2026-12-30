let picked=[null,null]
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)]
let data,solo=false,promptEvent
function loadGame(){
 data={players:[],events:[]}
 try{data=JSON.parse(localStorage[solo?'rootSolo':'rootTable'])||data}catch{}
}
try{solo=localStorage.rootMode==='solo'}catch{}
loadGame()

function remember(label){
 if(!solo||!data.turn)return
 const {players,turn,started,dice,events}=data
 const stack=data.steps??=[]
 stack.push({label,pack:data.pack?JSON.parse(JSON.stringify(data.pack)):undefined,players:JSON.parse(JSON.stringify(players)),turn,started,dice,count:events.length})
 if(stack.length>12)stack.shift()
}
$('#lastMove button').onclick=()=>{
 if(!solo||!data.steps?.length)return
 const {players,turn,started,dice,count,pack}=data.steps.pop()
 data.events.splice(0,data.events.length-count)
 Object.assign(data,{players,turn,started,dice,pack})
 picked=[null,null]
 save()
}
function save(message){
 if(message)data.events.unshift(new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})+' · '+message)
 try{localStorage[solo?'rootSolo':'rootTable']=JSON.stringify(data);localStorage.rootMode=solo?'solo':'table'}catch{$('#status').textContent='Не удалось сохранить данные. Не закрывайте страницу.'}
 render()
}
function standings(players){
 const sorted=players.map((p,i)=>({...p,i})).sort((a,b)=>b.score-a.score)
 let rank=0
 return sorted.map((p,n)=>{
  if(!n||p.score!==sorted[n-1].score)rank=n+1
  return {...p,rank}
 })
}
function raceScores(show){
 const strip=$('#race')
 if(!strip)return
 strip.hidden=!show
 if(!show){strip.textContent='';return}
 const order=standings(data.players)
 const n=order.length
 const roster=JSON.stringify(data.players.map(p=>[p.name,p.faction]))
 const fresh=strip.roster!==roster||strip.children.length!==n*2
 strip.roster=roster
 if(fresh){
  strip.textContent=''
  for(let i=0;i<n;i++){
   const label=document.createElement('span')
   label.style.left=(100*i/n)+'%'
   strip.append(label)
  }
  for(const player of data.players){
   const chip=document.createElement('div')
   const key=factionKey(player.faction)
   if(key)chip.append(crest(key))
   else chip.textContent=player.name.slice(0,1)
   chip.append(document.createElement('strong'))
   strip.append(chip)
  }
 }
 strip.style.setProperty('--seats',n)
 const motion=!fresh&&$('#motion').checked&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches
 order.forEach(({i,rank,score,name,faction},pos)=>{
  const chip=strip.children[n+i]
  strip.children[pos].textContent=rank
  const old=chip.slotIndex
  chip.slotIndex=pos
  chip.style.transition=motion?'left 780ms cubic-bezier(.22,.7,.21,1)':'none'
  chip.style.left=(100*pos/n)+'%'
  chip.style.zIndex=n-pos
  chip.children[chip.children.length-1].textContent=score
  chip.setAttribute('aria-label',rank+' место · '+(faction||name)+' · '+score+' ПО')
  if(motion&&pos!==old){
   const lift=pos<old?-10:8
   chip.animate([{transform:'none'},{transform:'translateY('+lift+'px) scale('+(pos<old?1.12:.9)+')',offset:.32},{transform:'none'}],{duration:780,easing:'ease-in-out'})
  }
 })
}
function render(){
 gameOptions()
 const last=solo&&data.steps?.at(-1)
 $('#lastMove').hidden=!last
 $('#lastMove span').textContent=last?.label||''
 const player=solo&&data.turn?current():null
 const id=factionKey(player?.faction)
 $('#game').style.setProperty('--player',id?factions[id][2]:'#fff')
 $('#emblem').textContent=''
 if(id)$('#emblem').append(crest(id))
 $('#solo small').textContent=player?.faction||(data.players.length>1?'За одним столом':'Одиночная партия')
 const waiting=solo&&!data.turn
 raceScores(!!player)
 $('#adjustScores').hidden=solo&&!scoreOpen
 $('#turnBody').hidden=!player
 if(!player){$('#battleNow').hidden=$('#handNow').hidden=true}
 $('#solo').hidden=!solo
 $('#solo label').hidden=!waiting
 $('#turn').textContent=waiting?'Играть одному':'Твой ход · '+data.turn
 $('#advance').textContent=waiting?'Начать партию':'Завершить ход'

 if(solo&&data.turn&&data.players.length>1)$('#turn').textContent='Ход '+data.turn+' · '+current().name
 $('form').hidden=solo
 $('#reset').textContent=solo?'Сбросить':'Начать заново'
 if(typeof renderCats==='function')renderCats(id==='C'?player:null)
 if(typeof drawTools==="function")drawTools(player,id)
 window.renderPlay?.(player,id)

 $('#game main').textContent=''
 if(!data.players.length)$('#game main').innerHTML='<aside><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13 3 3l6 4q3-1 6 0l6-4v10c0 11-18 11-18 0Z M8 12v1m8-1v1m-5 3h2l-1 1z M2 15l4 1m12 0 4-1"/></svg><b>Кто играет?</b>Введите имя первого игрока. Затем добавьте остальных.</aside>'
 standings(data.players).forEach(({name,score,faction,i,rank})=>{
 const row=document.createElement('section')
 const key=factionKey(faction)
 row.style.setProperty('--c',key?factions[key][2]:'#a8a8af')
 row.classList.toggle('activePlayer',!!solo&&!!data.turn&&(data.turn-1)%data.players.length===i)
 row.setAttribute('data-seat',i)
 row.innerHTML='<div class="place"><em></em><div class="portrait"></div></div><span></span><div class="tally"><b></b> ПО</div><div class="adjust"><button>−</button><button>+</button></div>'
 row.querySelector('em').textContent=rank+' место'
 if(key)row.querySelector('.portrait').append(crest(key))
 row.querySelector('span').textContent=faction||name
 const sub=document.createElement('small')
 sub.textContent=(faction?name:'')+(solo&&data.turn&&current()===data.players[i]?' · ходит':'')
 row.querySelector('span').append(sub)
 row.querySelector('b').textContent=score
 row.querySelectorAll('button').forEach((btn,j)=>{
 btn.disabled=!j&&!score
 btn.setAttribute('aria-label',(j?'Добавить очко ':'Снять очко ')+name+(faction?' · '+faction:''))
 btn.onclick=()=>{remember(name+(j?" +1 ПО":" −1 ПО"));data.players[i].score+=j?1:-1;save(name+' '+(j?'+1':'−1')+' → '+data.players[i].score+' ПО');if($('#motion').checked&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)$('#game main [data-seat="'+i+'"] b').animate([{color:'#ffffff',transform:'scale(1.35)'},{}],300)}
 })
 $('#game main').append(row)
 })
 $('#log').textContent=data.events.length?'':'Здесь появятся броски и изменения счёта.'
 for(const event of data.events){const p=document.createElement('p');p.textContent=event;$('#log').append(p)}
 all('.dice b').forEach((b,i)=>b.textContent=data.dice?.[i]??'–')
}
$('form').onsubmit=e=>{
 e.preventDefault()
 if(solo)return
 const name=$('form input').value.trim()
 if(!name||data.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))return alert('Введите уникальное имя')
 data.players.push({name,score:0});$('form input').value='';save('В игре · '+name)
}
$('#reset').onclick=()=>{if(confirm('Очистить счёт, список игроков и журнал этой партии?')){data={players:[],events:[]};save();if(solo)setup()}}
$('#roll').onclick=()=>{
 if(manual()){
 if(!picked.every(Number.isInteger))return
 remember('Бросок')
 data.dice=picked.slice()
 picked=[null,null]
 }else{
 remember("Бросок")
 data.dice=Array.from(crypto.getRandomValues(new Uint8Array(2)),n=>n%4)
 }
 save('Бросок · '+data.dice.join(' и '))
 if($('#motion').checked&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)all('.dice b').forEach((b,i)=>b.animate([{transform:'translateY(6px) scale(.85)'},{transform:'translateY(-18px) rotate('+((i?1:-1)*19)+'deg)',offset:.42},{transform:'translateY(2px) scale(1.05,.94)',offset:.78},{transform:'none'}],{duration:380+i*45,easing:'ease-out'}))
}
let scoreOpen=false
function closeExtras(){
 scoreOpen=false
 $('#battleNow').hidden=$('#handNow').hidden=true
 $('#adjustScores').hidden=solo
 if(typeof shownHand!=='undefined')shownHand=null
}
function showExtra(key){
 const target=$('#'+key),opening=target.hidden
 closeExtras()
 if(!opening)return
 scoreOpen=key==='adjustScores'
 target.hidden=false
 if(key==='handNow')drawTools(current(),factionKey(current()?.faction))
 if(key!=='adjustScores')target.scrollIntoView?.({block:'nearest'})
}
$('#race').setAttribute('role','button')
$('#race').setAttribute('tabindex','0')
$('#race').onclick=()=>showExtra('adjustScores')
$('#race').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('#race').click()}}
$('#diceNow').onclick=()=>showExtra('battleNow')
$('#finishBattle').onclick=closeExtras
$('#deckNow').onclick=()=>showExtra('handNow')
function activeScreen(value){
 try{sessionStorage.rootScreen=value}catch{}
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e})
$('#install').onclick=async()=>{if(promptEvent){await promptEvent.prompt();promptEvent=null}else $('dialog').showModal()}
$('dialog button').onclick=()=>$('dialog').close()

$('#advance').onclick=()=>{
 if(!solo)return
 if(!data.turn){
 const name=$('#nickname').value.trim()||'Я'
 data.players=[{name,score:0}]
 data.turn=1
  }else {remember("Завершение хода");data.turn++}
 data.started=Date.now()
 closeExtras()
 save('Ход '+data.turn+' · '+current().name)
}

let nickname='Я'
try{nickname=localStorage.rootNickname||'Я'}catch{}
function home(){
 activeScreen('home')
 closeExtras()
 $('#home').hidden=$('#tools').hidden=false
 $('#game').hidden=true;$('#lobby').hidden=true
 let game
 try{game=JSON.parse(localStorage.rootSolo||'{}')}catch{}
 const player=game?.players?.[(game.turn-1)%game.players.length]
 $('#resume').hidden=!player
 if(player){
  const key=factionKey(player.faction)
  const head=$('#saveHead')
  head.textContent=''
  if(key)head.append(crest(key))
  $('#saveInfo').textContent='Ход '+game.turn+' · '+player.score+' ПО'
 }

}
function enter(single){
 solo=single
 loadGame()
 $('#nickname').value=nickname
 $('#home').hidden=$('#tools').hidden=true
 $('#game').hidden=false
 closeExtras()
 activeScreen(single?'game':'table')
 render()
}
$('#resume').onclick=()=>enter(true)
$('#create').onclick=()=>{enter(true);setup()}
$('#table').onclick=()=>enter(false)
$('#back').onclick=home

function route(){
 const code=location.hash.match(/^#faction-([CEAVOLMRHKFBS])$/)?.[1]
 const page=code?'factionDoc':location.hash==='#factionGuide'?'rules':['#settings','#details','#collection'].includes(location.hash)?'overview':location.hash.slice(1)
 const titles={factionDoc:'Правила фракции',rules:'Правила',basics:'Основные правила',expert:'ИИ-помощник',overview:'Профиль',}
 const inside=Object.hasOwn(titles,page)
 $('#shell').hidden=inside
 $('#account').hidden=!inside
 const tab=!inside?'mainTab':['rules','basics','factionGuide','factionDoc','expert'].includes(page)?'rulesTab':'userTab'
 for(const id of ['mainTab','rulesTab','userTab'])$('#'+id).setAttribute('aria-current',tab===id?'page':'false')
 $('#return').hidden=!$('#home').hidden&&['overview','rules'].includes(page)

 if(!inside)return
 if(page==='expert')window.showGuideContext?.()
 $('#heading').textContent=titles[page]
 for(const key of Object.keys(titles))$('#'+key).hidden=key!==page
 if(code)window.openManual?.(code)
 $('#nick').textContent=nickname
 $('#avatar').textContent=Array.from(nickname)[0].toUpperCase()
 $('#name').value=nickname
}
function go(page){
 history.pushState({fromProfile:true},'','#'+page)
 route()
}
function back(){
 if(history.state?.fromProfile)return history.back()
 const dest=location.hash.startsWith('#faction-')?'#rules':['#basics','#factionGuide','#expert'].includes(location.hash)?'#rules':['#overview','#rules'].includes(location.hash)?location.pathname:'#overview'
 history.replaceState(null,'',dest)
 route()
}
$('#return').onclick=back
$('#profile').onclick=()=>go('overview')
for(const key of ['large','motion','shimmer','glow','buzz']){
 const input=$('#'+key)
 input.checked=key!=='large'
 try{if(localStorage[key]!=null)input.checked=localStorage[key]==='true'}catch{}
 const apply=()=>document.body.classList.toggle(key,input.checked)
 input.onchange=()=>{
 apply()
 try{localStorage[key]=String(input.checked)}catch{alert('Настройки действуют до закрытия страницы')}
 }
 apply()
}
addEventListener('popstate',route)
route()
let names=[],seat=0
function setup(){
 activeScreen('home')
 manualBoard=null;chosen=[]
 preset=null
 $('#game').hidden=true
 $('#lobby').hidden=false
 names=[nickname,null,null,null];updateFormat()
 slots()
}
function slots(){
 $('#count').textContent=names.length
 $('#less').disabled=names.length===1
 $('#more').disabled=names.length>=6
 $('#seats').textContent=''
 names.forEach((name,i)=>{
 const b=document.createElement('button')
 const circle=document.createElement('span')
 circle.textContent=name?Array.from(name)[0].toUpperCase():'+'
 const caption=document.createElement('small')
 caption.textContent=name?(i?name:'Вы'):'Место '+(i+1)
 b.append(circle,caption)
 b.title=name||'Пригласить друга'
 b.className=name?'taken':'free'
 b.setAttribute('aria-label',name||'Пригласить друга на место '+(i+1))
 b.onclick=()=>{
 seat=i
 $('#friend').value=name||''
 $('#invite').hidden=!i
 $('#guest small').hidden=!i
 $('#removeGuest').hidden=!i||!name
 $('#addGuest').textContent=name?'Сохранить':'Добавить за стол'
 $('#guest label').firstChild.textContent=i?'Имя друга':'Ваше имя'
 $('#guest').showModal()
 $('#friend').focus?.()
 }
 $('#seats').append(b)
 })
}
$('#less').onclick=()=>{if(names.length>1&&(!names.at(-1)||confirm('Убрать игрока с последнего места?'))){names.pop();preset=null;updateFormat();slots()}}
$('#more').onclick=()=>{if(names.length<6){names.push(null);preset=null;updateFormat();slots()}}
$('#closeGuest').onclick=()=>$('#guest').close()
$('#removeGuest').onclick=()=>{if(seat)names[seat]=null;slots();$('#guest').close()}
$('#addGuest').onclick=()=>{
 const n=$('#friend').value.trim()
 if(!n||names.some((v,i)=>i!==seat&&v?.toLowerCase()===n.toLowerCase()))return alert('Введите уникальное имя')
 names[seat]=n;slots();$('#guest').close()
}
function options(){
 return {minutes:Number($('#minutes').value),dice:$('#diceMode').value,deck:$('#deck').value,map:boardValue(),packs:enabledPacks()}
}
function describe(o){
 return [...(o.map?['Карта «'+o.map+'»']:[]),o.minutes?o.minutes+' мин на ход':'Без таймера',o.dice+' кубики',o.deck+' колода',...o.packs,...(o.variant?[o.variant]:[])].join(' · ')
}
$('#invite').onclick=async()=>{
 const text=names[0]+' приглашает сыграть в Root за столом! Мест: '+names.length+'. '+describe(options())+'. Играем на одном телефоне.'
 try{
 if(navigator.share)return await navigator.share({text})
 await navigator.clipboard.writeText(text)
 alert('Текст приглашения скопирован')
 }catch(e){if(e.name!=='AbortError')prompt('Скопируйте приглашение',text)}
}
$('#leave').onclick=home
$('#keepMatch').onclick=()=>{
 $('#choose').hidden=$('#lobby').hidden=true
 enter(true)
 window.scrollTo?.(0,0)
}
$('#play').onclick=()=>{
 if(chosen.length!==participants.length)return
 data={players:names.filter(Boolean).map((name,i)=>({name,score:0,faction:chosen[i]})),events:[],turn:1,started:Date.now(),options:{...options(),variant:preset?.title}}
 picked=[null,null]
 $('#choose').hidden=true
 $('#lobby').hidden=true
 $('#game').hidden=false
 closeExtras()
 activeScreen('game')
 if(typeof dealCards==='function')dealCards(data)

 save('Ход 1 · '+names[0]+' · '+describe(data.options))
}
function current(){return data.players[(data.turn-1)%data.players.length]}
function manual(){return solo&&data.options?.dice==='Физические'}
function tick(){
 const secs=Math.max(0,Math.ceil((data.started+data.options?.minutes*60000-Date.now())/1000))
 $('#clock').textContent=solo&&data.options?.minutes?(secs?Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'):'Время вышло'):''
}
function gameOptions(){
 tick()
 $('#config').hidden=!solo||!data.options
 if(solo&&data.options)$('#config p').textContent=describe(data.options)
 $('#physical').hidden=!manual()
 $('#roll').textContent=manual()?'Записать бросок':'Бросить кубики'
 $('#roll').disabled=false
 if(manual())drawDice()
}
function drawDice(){
 $('#physical').textContent=''
 $('#roll').disabled=!picked.every(Number.isInteger)
 for(let i=0;i<2;i++){
 const row=document.createElement('div')
 row.className='row'
 row.textContent='Кубик '+(i+1)
 for(let n=0;n<4;n++){
 const b=document.createElement('button')
 b.textContent=n
 b.className=picked[i]===n?'on':''
 b.onclick=()=>{picked[i]=n;drawDice()}
 row.append(b)
 }
 $('#physical').append(row)
 }
}
setInterval(tick,1000)
const factions={
 C:['Маркиза де Коте',0,'#ff914c'],E:['Крылатые династии',0,'#6eaaff'],A:['Лесной союз',0,'#71d590'],V:['Бродяга',0,'#c9c4bb'],
 O:['Речное братство',1,'#73cdc9'],L:['Культ ящериц',1,'#efcf56'],W:['Второй бродяга',1,'#baa897'],
 M:['Подземное герцогство',2,'#dc9c83'],R:['Вороний заговор',2,'#bf91db'],
 H:['Повелитель сотен',3,'#f57874'],K:['Хранители в железе',3,'#c7cddd']
}
const dlcs=['Речное братство','Подземное царство','Мародёры','Бродяги']
const maps=[
 ['Осень','Постоянные масти полян и обычные тропы.'],
 ['Зима','Река разделяет леса. Масти полян меняются при подготовке.'],
 ['Озеро','Паром соединяет берега. Для речных перемещений прибрежные поляны связаны друг с другом.'],
 ['Горы','Шесть троп изначально закрыты. За контроль перевала можно получать очки.']
]
let manualBoard=null
function composition(){
 if(!$('#choose').hidden&&chosen.length===participants.length&&chosen.length)return chosen.map(factionKey).join('')
 return preset?.ids||''
}
function recommendation(ids){
 if(!ids)return [null,'Выберите состав в лобби или назначьте фракции перед стартом, чтобы увидеть рекомендацию.']
 if(ids.length===1)return [0,'Для одиночной проверки подойдёт Осень. Баланс между игроками здесь оценить нельзя.']
 if(ids.includes('O'))return [0,'Осень: обычная река ограничивает мобильность выдр по сравнению с сетью прибрежных полян Озера.']
 if(ids.includes('M')&&ids.includes('C'))return [0,'Осень: нет закрытых троп, которые мешают доставке древесины Маркизы, пока кроты используют туннели.']
 if(owned[1]&&ids.includes('C')&&ids.includes('E')&&ids.length>=3)return [2,'Озеро: паром даёт дополнительный маршрут в обход полян, занятых армиями Маркизы и Династий.']
 if(owned[1]&&ids.includes('R')&&ids.includes('M'))return [2,'Озеро: паром даёт соперникам кротов дополнительный маршрут между берегами без туннелей.']
 if(owned[1]&&ids.includes('E')&&ids.includes('H')&&!ids.includes('M'))return [3,'Горы: закрытые тропы замедляют расширение обеих армий, а перевал создаёт общую цель для борьбы.']
 if(ids.includes('L')&&!/[VW]/.test(ids))return [1,'Зима: меняющаяся раскладка мастей позволяет избежать постоянной привязки садов Культа к одним и тем же путям. Проверьте раскладку перед стартом.']
 return [0,'Осень: фиксированные масти и открытые тропы не дают дополнительного преимущества за счёт парома или перевала.']
}
function boardIndex(){return manualBoard??recommendation(composition())[0]??0}
function boardValue(){return maps[boardIndex()][0]}
function enabledPacks(){
 const ids=composition()
 const active=required({ids})
 if(boardIndex()>1&&!active.includes(dlcs[1]))active.push(dlcs[1])
 if(owned[3]&&/[VW]/.test(ids))active.push(dlcs[3])
 return active
}
function refreshBoard(){
 const text=boardValue()+(manualBoard===null?' · авто':'')
 $('#boardName').textContent=text
 $('#reviewName').textContent=text
}
function openMaps(){
 const [best,why]=recommendation(composition())
 $('#mapAdvice').textContent=why
 const list=$('#mapRows')
 list.textContent=''
 maps.forEach(([name,desc],i)=>{
 if(i>1&&!owned[1])return
 const b=document.createElement('button')
 const body=document.createElement('div')
 const title=document.createElement('b')
 title.textContent=name
 if(i===best){
 const torch=document.createElement('img')
 torch.src='smooth-T.png';torch.alt='Рекомендуется';title.append(torch)
 }
 const detail=document.createElement('small')
 detail.textContent=desc
 body.append(title,detail);b.append(body)
 b.setAttribute('aria-pressed',String(i===boardIndex()))
 b.onclick=()=>{manualBoard=i;refreshBoard();$('#boards').close()}
 list.append(b)
 })
 $('#autoMap').hidden=manualBoard===null
 $('#boards').showModal()
}
$('#board').onclick=$('#reviewBoard').onclick=openMaps
$('#autoMap').onclick=()=>{manualBoard=null;refreshBoard();$('#boards').close()}
$('#closeMap').onclick=()=>$('#boards').close()
let preset=null,chosen=[],participants=[]
const titles=ids=>Array.from(ids,k=>factions[k][0]).join(' · ')
function required(p){
 return dlcs.filter((_,i)=>p.ids.split('').some(k=>factions[k][1]===i+1))
}

const mixes=[]
function crest(id){
 const img=document.createElement('img')
 const key=id==='W'?'V':id
 img.className='crest'
 img.src=['H','K'].includes(key)?key+'.svg':'smooth-'+key+'.png'
 img.alt=''
 return img
}
const risks={
 CA:['C','A','Если Маркиза удерживает крупные гарнизоны, Союзу дороже распространять сочувствие. Без второго противника некому отвлечь её воинов.'],
 EA:['E','A','Если птицы быстро расставят гнёзда, Союзу трудно оспорить сразу несколько полян. Но частые перемещения птиц могут пополнить запас сторонников.'],
 EV:['E','V','Бродяга не правит полянами. Пока он собирает предметы, Династии могут расширять сеть гнёзд почти без борьбы за контроль.'],
 EAV:['E','A','Пока Бродяга занят руинами, птицы могут закрепиться гарнизонами. Союзу понадобится больше сторонников для таких полян.'],
 CLA:['C','L','Если Маркиза первой займёт места под здания, Культу будет труднее разбить сады нужной масти.'],
 CLV:['C','L','Бродяга не оспаривает контроль полян. Маркиза может занять свободные места под постройки раньше Культа.'],
 CAO:['C','O','Если Маркиза обойдётся без покупок, у выдр останется мало клиентов. Союз в начале редко может тратить воинов на услуги.'],
 ELO:['E','O','Если птицы выполняют указы без покупок, а Культ бережёт воинов для садов, выдрам трудно нарастить доход от услуг.'],
 ELA:['E','L','При быстром расширении птицы занимают места под гнёзда. Культу может не хватить свободных мест для садов нужной масти.'],
 ELV:['E','L','Если Бродяга не атакует гнёзда, птицы могут занять ключевые поляны до того, как Культ подготовит карты нужных мастей.'],
 CVW:['C','V','Оба Бродяги не правят полянами и конкурируют за предметы из руин. Маркизе проще сохранить сеть построек.'],
 CEAO:['C','O','Если соперники отказываются от услуг, выдрам сложнее получать средства. Маркиза тем временем может развивать собственное производство.'],
 CH:['H','C','Если Сотни рано перережут пути между лесопилками и стройками, Маркиза не сможет использовать отрезанную древесину.'],
 EK:['E','K','При равенстве сил птицы получают контроль. Хранителям может не хватить подконтрольных полян для безопасной работы с реликвиями.'],
 HK:['H','K','Если Сотни заняли подходы к лесам, Хранителям придётся тратить действия на бои вместо поиска реликвий.'],
 CHE:['H','C','Если птицы и Сотни одновременно давят на сеть Маркизы, ей трудно сохранять пути доставки древесины. Сотни могут закрепиться на пустеющих полянах.'],
 CKHA:['H','K','Если Сотни давят на пути к реликвиям, а Союз распространяет там сочувствие, Хранителям приходится платить картами за перемещения.']
}
function explain(p){
 const [a,b,why]=risks[p.ids]
 return 'Возможный перевес — '+factions[a][0]+'. В сложном положении — '+factions[b][0]+'. '+why
}
let alternatives=[],pendingMix=null
function updateFormat(){
 refreshBoard()
 $('#lineups').hidden=names.length===1
 const list=mixes.filter(p=>p.ids.length===names.length&&required(p).every(name=>owned[dlcs.indexOf(name)]))
 $('#holdHint').hidden=!list.length
 $('#noMix').hidden=list.some(p=>p.hot)
 alternatives=list.filter(p=>!p.hot)
 const count=alternatives.length
 $('#best').textContent=''
 $('#others').textContent=''
 for(const p of list){
 const b=document.createElement('button')
 b.setAttribute('aria-pressed',String(p===preset))
 b.setAttribute('aria-label',titles(p.ids));b.title=titles(p.ids)
 for(const id of p.ids){
 const tag=document.createElement('span')
 tag.title=factions[id][0];tag.append(crest(id))
 tag.style.setProperty('--color',factions[id][2]);tag.style.setProperty('--delay',b.children.length*45+'ms')
 b.append(tag)
 }
 styleCard(b,p.ids,p.hot)
 if(p.hot)bindCard(b,p)
 else b.onclick=()=>previewMix(p)
 $(p.hot?'#best':'#others').append(b)
 }
 $('#expand').hidden=!count
 $('#expand').textContent=preset&&!preset.hot?'Другой состав · изменить ›':'Ещё варианты ('+count+')  ⌄'
 $('#custom').hidden=!preset
 $('#start').textContent='Выбрать фракции'
}
function selectMix(p){
 preset=p
 updateFormat()
}
function previewMix(p){
 pendingMix=p
 Array.from($('#others').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(alternatives[i]===p)))
 $('#risk').textContent=titles(p.ids)+'\n'+explain(p)
}
$('#expand').onclick=()=>{
 if(!alternatives.length)return
 previewMix(alternatives.includes(preset)?preset:alternatives[0])
 $('#extra').showModal()
}
$('#closeExtra').onclick=()=>$('#extra').close()
$('#applyMix').onclick=()=>{
 if(!alternatives.includes(pendingMix))return
 $('#extra').close()
 selectMix(pendingMix)
}
$('#custom').onclick=()=>selectMix(null)
const recommended=new Set(['CE','CEV','CEA','CEAV','CM','CMR','MEC','CEMR','MERV','MEOL','MEALV','CMEARV','CEO','CEL','CLO','ELOVW','CELOVW'])
function group(title,sets){

 for(const ids of sets){
 const hot=recommended.has(ids)
 mixes.push({ids,hot,title:title+' · '+titles(ids)})
 }
}
group('Базовая игра',['CE','CA','EA','EV','CEV','CEA','EAV','CEAV'])
group('Подземное царство',['CM','CMR','MEC','CEMR','MERV','MEOL','MEALV','CMEARV'])
const river=['CEO','CEL','CLO','CLA','CLV','CAO','ELO','ELA','ELV','CVW','CEAO','ELOVW','CELOVW']
group('Речное братство',river)

function available(){
 if(preset)return preset.ids
 return Object.keys(factions).filter(k=>!factions[k][1]||owned[factions[k][1]-1]).join('')
}
$('#start').onclick=()=>{
 participants=names.filter(Boolean)
 chosen=[]
 if(participants.length>available().length)return alert('Для всех игроков не хватает фракций. Добавьте дополнение или уменьшите число участников.')
 $('#lobby').hidden=true
 $('#choose').hidden=false
 showChoices()
}
$('#undoPick').onclick=()=>{
 if(chosen.length){chosen.pop();showChoices();return}
 $('#choose').hidden=true
 $('#lobby').hidden=false;refreshBoard()
}
function showChoices(){
 const i=chosen.length,ready=i===participants.length
 $('#progress').textContent='Выбрано '+i+' из '+participants.length
 $('#who').textContent=ready?'Состав партии':participants[i]+' · выбор фракции'
 $('#hint').textContent=ready?'Проверьте выбор перед началом игры.':'Выберите одну свободную фракцию.'
 $('#reviewBoard').hidden=!ready;refreshBoard()
 $('#play').hidden=!ready
 const replacing=ready&&!!data.turn
 $('#savedMatch').hidden=!replacing
 $('#play').textContent=replacing?'Начать новую игру':'Начать игру'
 if(replacing)$('#savedTurn').textContent='Ход '+data.turn+' · '+current().score+' ПО'
 const list=$('#choices')
 list.textContent=''
 for(const k of available()){
 const [name,pack,color]=factions[k]
 const owner=chosen.findIndex(v=>v===name||v.startsWith(name+' • '))
 if(ready&&owner<0)continue
 const b=document.createElement('button')
 b.textContent=owner>=0?chosen[owner]:name
 const sub=document.createElement('small')
 sub.textContent=owner>=0?participants[owner]:pack?dlcs[pack-1]:'Базовая игра'
 b.prepend(crest(k))
 b.append(sub)
 b.style.setProperty('--stripe',color)
 b.disabled=owner>=0
 b.onclick=()=>{
 if((k==='V'||k==='W')&&owned[3]){
 const picker=$('#characters')
 picker.textContent=''
 for(const hero of ['Обычный выбор за столом','Ронин','Искатель приключений','Разбойник']){
 const option=document.createElement('button')
 option.textContent=hero
 option.disabled=chosen.some(v=>v.endsWith(' • '+hero))
 option.onclick=()=>{chosen.push(hero.startsWith('Обычный')?name:name+' • '+hero);picker.close();showChoices()}
 picker.append(option)
 }
 const cancel=document.createElement('button')
 cancel.textContent='Назад';cancel.onclick=()=>picker.close();picker.append(cancel)
 picker.showModal()
 }else{chosen.push(name);showChoices()}
}
 list.append(b)
 }
 if(!ready&&available().includes('V')){
 if(owned[0]||owned[3])$('#hint').textContent+=' Доступны дополнительные персонажи Бродяги.'
 }
}

let owned=[true,true,false,true,true]
try{
 const stored=JSON.parse(localStorage.rootCollection)
 if(Array.isArray(stored)&&stored.length===5&&stored.every(v=>typeof v==='boolean'))owned=stored
}catch{}
function syncCollection(){
 if(!owned[1]&&manualBoard>1)manualBoard=null
 const deck=$('#deck')
 if(deck.options){
   deck.options[1].disabled=!owned[4]
   if(!owned[4])deck.selectedIndex=0
 }
 if(preset&&!required(preset).every(name=>owned[dlcs.indexOf(name)]))preset=null
 if(names.length)updateFormat()
 if(!$('#choose').hidden){$('#choose').hidden=true;$('#lobby').hidden=false}
}
owned.forEach((v,i)=>{
 const toggle=$('#own'+i)
 toggle.checked=v
 toggle.onchange=()=>{
   owned[i]=toggle.checked
   try{localStorage.rootCollection=JSON.stringify(owned)}catch{alert('Выбор сохранится до закрытия страницы')}
   syncCollection()
 }
})
syncCollection()


const roles={
 C:'Строит здания и защищает пути доставки древесины.',
 E:'Расширяет сеть гнёзд и каждый ход выполняет указы.',
 A:'Распространяет сочувствие и готовит восстания.',
 V:'Исследует руины, помогает фракциям и выполняет задания.',
 W:'Делит с первым Бродягой запас предметов и задания.',
 M:'Выходит из Норы через туннели и привлекает министров.',
 R:'Размещает скрытые заговоры и раскрывает их на полянах.',
 L:'Разбивает сады и проводит ритуалы с помощью карт.',
 O:'Продаёт карты, речные перевозки и услуги наёмников.'
}
function styleCard(b,ids,hot){
 b.classList.toggle('hasTorch',hot)

}
function showLineup(p){
 const dlg=$('#lineupInfo')
 $('#infoTitle').textContent=p.hot?'Рекомендуемый состав':'Другой состав'
 $('#infoPacks').textContent=p.ids.length+' игр. · '+(required(p).join(' · ')||'Базовая игра')
 const rows=$('#infoRows')
 rows.textContent=''
 for(const id of p.ids){
  const item=document.createElement('div')
  const description=document.createElement('div')
  const label=document.createElement('b')
  const detail=document.createElement('small')
  label.textContent=factions[id][0]
  detail.textContent=roles[id]
  description.append(label,detail)
  item.append(crest(id),description)
  rows.append(item)
 }
 $('#infoRisk').hidden=p.hot
 $('#infoRisk').textContent=p.hot?'':explain(p)
 $('#infoSelect').onclick=()=>{dlg.close();selectMix(p)}
 $('#infoClose').onclick=()=>dlg.close()
 dlg.showModal()
}
function bindCard(b,p){
 let timer,origin,held=false
 function cancel(){clearTimeout(timer);origin=null}
 function openDetails(){
  cancel()
  held=true
  if(!$('#lineupInfo').open)showLineup(p)
 }
 b.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  cancel()
  held=false
  origin=[e.clientX,e.clientY]
  timer=setTimeout(openDetails,480)
 }
 b.onpointermove=e=>{
  if(origin&&Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>9)cancel()
 }
 b.onpointerup=b.onpointercancel=b.onpointerleave=cancel
 b.oncontextmenu=e=>{e.preventDefault();openDetails()}
 b.onkeydown=e=>{
  if(e.key==='?'||e.key==='F2'){e.preventDefault();openDetails()}
 }
 b.setAttribute('aria-keyshortcuts','F2')
 b.setAttribute('aria-describedby','holdHint')
 b.onclick=e=>{
  cancel()
  if(held&&e?.detail){held=false;return}
  selectMix(p)
 }
}

function factionKey(name){
 return name&&Object.keys(factions).find(k=>factions[k][0]===name.split(' • ')[0])
}
let restoreScreen
try{restoreScreen=sessionStorage.rootScreen}catch{}
home()
if(restoreScreen==='game'&&$('#resume').hidden===false)enter(true)
else if(restoreScreen==='table')enter(false)
else render()

for(const [id,page] of Object.entries({mainTab:'',userTab:'overview',rulesTab:'rules'})){
 $('#'+id).onclick=()=>{
 history.replaceState(null,'',location.pathname+location.search+(page?'#'+page:''))
 route()
 }
}
$('#basicLink').onclick=()=>go('basics')

$('#assistantLink').onclick=()=>go('expert')
