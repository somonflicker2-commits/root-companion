const vm=require('node:vm'),assert=require('node:assert/strict')
const code=require('fs').readFileSync('mobile/dist/app.js','utf8')
const localStorage={rootTable:JSON.stringify({players:[],events:['old']})}
const sessionStorage={}
function open(){
 const nodes={}
 function el(){return {set textContent(v){this.text=v;this.children=[]},get textContent(){return this.text},style:{setProperty(){}},classList:{toggle(){}},children:[],append(x){this.children.push(x)},firstChild:{},prepend(){},setAttribute(){},showModal(){this.open=true},close(){this.open=false},click(){this.onclick()},querySelector:el,querySelectorAll:()=>[],value:'Я'}}
 const q=k=>nodes[k]??=el()
 const dlcs=['Речное братство','Подземный мир','Мародёры','Бродяги'].map(value=>({...el(),value}))
 const panels=[el(),el(),el()]
 const document={body:el(),querySelector:q,createElementNS:el,createElement:el,querySelectorAll:k=>k==='#dlc input'?dlcs:k==='#dlc input:checked'?dlcs.filter(x=>x.checked):k==='nav button'?[q(k)]:k==='#game>div'?panels:[]}
 const location={hash:'',pathname:'/',search:''},stack=[]
 let pop
 const history={replaceState(state,t,url){location.hash=url.includes("#")?url.slice(url.indexOf("#")):"";this.state=state},pushState(state,t,url){stack.push(location.hash);location.hash=url;this.state=state},back(){location.hash=stack.pop();pop()}}
 vm.runInNewContext(code+';'+require('fs').readFileSync('mobile/dist/guide.js','utf8'),{setTimeout,clearTimeout,window:{matchMedia:()=>({matches:false})},setInterval(){},document,location,history,localStorage,sessionStorage,addEventListener(k,f){if(k==='popstate')pop=f},confirm:msg=>{assert(!msg.includes('Заменить текущую партию'));return true}})
 return q
}
let q=open()
q('#back').click();q('#create').click()
assert(q('#turnBody').hidden)
assert.equal(q('#count').textContent,4)
q('#less').click()
assert.equal(q('#count').textContent,3)
q('#minutes').value='5'
q('#start').click()
q('#choices').children[0].click()
assert(q('#savedMatch').hidden)
q('#play').click()
assert(!q('#turnBody').hidden)
for(let i=0;i<20;i++)q('#advance').click()
q=open()
assert(!q('#game').hidden);assert(q('#home').hidden)
assert.equal(q('#turn').textContent,'Твой ход · 21')
assert.equal(JSON.parse(localStorage.rootSolo).players.length,1)
q('#back').click();q('#table').click()
assert.equal(JSON.parse(localStorage.rootTable).events[0],'old')
q('#back').click();q('#resume').click()
assert.equal(q('#turn').textContent,'Твой ход · 21')
q('#reset').click()
assert(q('#turnBody').hidden)
console.log('Solo checks OK')


q('#profile').click()
assert(q('#shell').hidden)
assert(!q('#overview').hidden)
q('#return').click()
assert(!q('#shell').hidden)
q=open()
q('#profile').click()
console.log('Profile OK')

q('#return').click()
q('#create').click()
q('#seats').children[1].click()
q('#friend').value='Ира'
q('#addGuest').click()
q('#minutes').value='3'
q('#deck').value='Новая'
q('#diceMode').value='Физические'
q('#start').click()
q('#choices').children[0].click()
q('#choices').children[1].click()
q('#play').click()
q('#advance').click()
assert.equal(q('#turn').textContent,'Ход 2 · Ира')
assert.equal(q('#clock').textContent,'3:00')
assert.equal(JSON.parse(localStorage.rootSolo).options.deck,'Новая')
assert(q('#roll').disabled)
q('#physical').children.at(-2).children[0].click()
q('#physical').children.at(-1).children[3].click()
q('#roll').click()
assert.deepEqual(JSON.parse(localStorage.rootSolo).dice,[0,3])
console.log('Lobby OK')

q('#back').click()
q('#create').click()
for(let i=4;i>1;i--)q('#less').click()
assert(q('#lineups').hidden)
for(let i=2;i<=6;i++){
 q('#more').click()
 assert(q('#best').children.length)
 for(const node of [...q('#best').children,...q('#others').children])assert.equal(node.children.length,i)
 if(q('#others').children.length){
 q('#expand').click()
 for(const b of q('#others').children){b.click();assert(q('#risk').textContent.includes('перевес'));assert(!q('#risk').textContent.includes('undefined'))}
 }
}
q('#less').click();q('#less').click()
q('#best').children.at(-1).click()
q('#board').click()
const maps=q('#mapRows')
assert.equal(maps.children.length,4)
function torches(){return maps.children.filter(row=>row.children[0].children[0].children.length).length}
assert.equal(torches(),1)
maps.children[3].click()
assert.equal(q('#boardName').textContent,'Горы')
q('#less').click();q('#less').click()
q('#best').children[0].click()
assert.equal(q('#boardName').textContent,'Горы')
q('#board').click()
assert.equal(torches(),1)
q('#autoMap').click()
assert.equal(q('#boardName').textContent,'Осень · авто')
assert.equal(q('#count').textContent,2)
const before=q('#choices').children.length
q('#start').click()
assert.equal(q('#choices').children.length,2)
q('#choices').children.at(-1).click()
assert(!q('#savedMatch').hidden)
q('#play').click()
assert.equal(JSON.parse(localStorage.rootSolo).players[0].faction,'Крылатые династии')
assert.equal(JSON.parse(localStorage.rootSolo).options.map,'Осень')
assert.equal(q('#emblem').children[0].src,'smooth-E.png')
assert.equal(q('#solo small').textContent,'Крылатые династии')
console.log('Faction checks OK')



q('#back').click()
q('#create').click()
assert.deepEqual([0,1,2,3,4].map(i=>q('#own'+i).checked),[true,true,false,true,true])
assert(q('#best').children.length>1)
for(const i of [0,1,3,4]){q('#own'+i).checked=false;q('#own'+i).onchange()}
assert.equal(q('#best').children.length,1)
q=open()
assert(!q('#own4').checked)
q('#create').click()
assert.equal(q('#best').children.length,1)
q('#board').click();assert.equal(q('#mapRows').children.length,2);q('#closeMap').click();console.log('Collection and maps OK')

const target=q('#best').children[0]
target.onpointerdown({isPrimary:true,button:0,clientX:0,clientY:0})
target.onpointermove({clientX:20,clientY:0})
setTimeout(()=>{
 assert(!q('#lineupInfo').open)
 target.onpointerdown({isPrimary:true,button:0,clientX:0,clientY:0})
 setTimeout(()=>{
 assert(q('#lineupInfo').open)
 target.onclick({detail:1})
 assert(q('#custom').hidden)
 q('#infoSelect').click()
 assert(!q('#custom').hidden)
 console.log('Card checks OK')
 },510)
},510)
q('#shimmer').checked=false
q('#shimmer').onchange()
assert.equal(open()('#shimmer').checked,false)
console.log('Background OK')

const tabs=open()
tabs('#rulesTab').click()
assert(!tabs('#rules').hidden)
for(const [btn,id] of [['basicLink','basics'],['assistantLink','expert']]){
 tabs('#'+btn).click()
 assert(!tabs('#'+id).hidden)
 tabs('#return').click()
 assert(!tabs('#rules').hidden)
}
tabs('#userTab').click()
assert(!tabs('#overview').hidden)
tabs('#mainTab').click()
assert(!tabs('#shell').hidden)
console.log('Navigation OK')

tabs('#searchRules').oninput({target:{value:'засада'}})
assert.equal(tabs('#answers').children.filter(x=>!x.hidden).length,1)
assert.equal(tabs('#factionList').children.length,11)
tabs('#ask').value='Кто правит поляной?'
tabs('#ask').oninput()
assert(!tabs('#copyAsk').disabled)
console.log('Rules OK')

const fresh={}
vm.runInNewContext("const maps=[];const owned=[true,true,true,true];"+code.slice(code.indexOf('function recommendation('),code.indexOf('function boardIndex('))+";this.pick=recommendation",fresh)
assert.equal(fresh.pick('CEO')[0],0)
assert.equal(fresh.pick('CEA')[0],2)
assert.equal(fresh.pick('EL')[0],1)
assert.equal(fresh.pick('EH')[0],3)
console.log('Recommendation checks OK')
