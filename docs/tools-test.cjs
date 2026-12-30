const fs=require('fs'),assert=require('node:assert/strict')
const {manifest,dealCards,battleHits,takeCards,useCard}=new Function(fs.readFileSync('mobile/dist/tools.js','utf8')+';return {manifest,dealCards,battleHits,takeCards,useCard}')()
for(const modern of [false,true]){
 const deck=manifest(modern)
 assert.equal(deck.length,54)
 assert.deepEqual([0,1,2,3].map(i=>deck.filter(c=>c.suit===i).length),[13,13,14,14])
 assert.equal(deck.filter(c=>c.name==='Засада').length,5)
 for(const n of [1,2,4,6]){
  const game={players:Array.from({length:n},()=>({})),options:{deck:modern?'Новая':'Старая'}}
  dealCards(game)
  const {players,pack}=game
  assert(players.every(p=>p.cards.length===3))
  const size=n===2?50:54
  assert.equal(pack.draw.length,size-n*3)
  useCard(pack,players[0],0,false)
  takeCards(pack,players[0],60)
  assert.equal(players[0].cards.length,size-3*(n-1))
 }
}
assert.deepEqual(battleHits([1,3],2,3,{}),[2,1])
assert.deepEqual(battleHits([1,3],2,3,{alliance:true}),[1,3])
assert.deepEqual(battleHits([3,3],1,0,{}),[2,0])
assert.deepEqual(battleHits([1,3],2,2,{aArmor:true,sappers:true,brutal:true}),[3,1])
console.log('Cards and battle OK')
