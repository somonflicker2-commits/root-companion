const fs=require('fs'),assert=require('node:assert/strict')
const code=fs.readFileSync('mobile/dist/app.js','utf8')
const standings=new Function(code.slice(code.indexOf('function standings'),code.indexOf('function render()'))+';return standings')()
const players=[8,18,8,2].map(score=>({score}))
assert.deepEqual(standings(players).map(p=>p.rank),[1,2,2,4])
assert.deepEqual(standings(players).map(p=>p.i),[1,0,2,3])
assert.deepEqual(players.map(p=>p.score),[8,18,8,2])
assert.equal(standings(players.slice(0,1))[0].rank,1)
players[3].score=20
assert.equal(standings(players)[0].i,3)
console.log('Standings OK')
const strip={children:[],style:{setProperty(){}},append(x){this.children.push(x)}}
let moves=0
function createElement(){return {children:[],style:{},append:strip.append,setAttribute(){},animate(){moves++}}}
const race=new Function('document','$','window','data','crest','factionKey',code.slice(code.indexOf('function standings'),code.indexOf('function render()'))+';return raceScores')({createElement},k=>k==='#race'?strip:{checked:true},{matchMedia:()=>({matches:false})},{players},createElement,x=>x)
players.forEach((p,i)=>p.faction=String(i))
race(true)
const head=strip.children[4]
players[0].score=21
race(true)
assert.equal(head.style.left,'0%')
assert.equal(head.children[1].textContent,21)
assert.equal(moves,3)
race(true)
assert.equal(moves,3)
console.log('Overtake OK')
