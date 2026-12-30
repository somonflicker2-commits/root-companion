const assert=require("node:assert/strict")
const {catTurn,catPlan}=new Function(require('fs').readFileSync(__dirname+'/../mobile/dist/cats.js','utf8')+';return {catTurn,catPlan}')()
let p={},c=catTurn(p,1)
function act(i){let x=catPlan(c).at(i);assert(x.ok);Object.assign(c,x.change)}
act(0);assert.equal(c.wood,1);act(-1)
assert.deepEqual(catPlan(c).map(x=>x.title.split(' ·')[0]),['Сражение','Марш','Вербовка','Лесопилка','Мастерская','Казарма','Сверхурочные','Карта птицы','К вечеру'])
for(const left of [0,1,2,3,4]){
 const bird=catPlan({...c,left})[7]
 assert(bird.ok)
 assert.equal(bird.change.left,left+1)
 assert.equal(bird.change.hand,c.hand-1)
}
assert(!catPlan({...c,hand:0})[7].ok)
act(3);assert.equal(c.wood,0)
act(2);assert(!catPlan(c)[2].ok);assert.equal(c.army,12)
c=catTurn(p=JSON.parse(JSON.stringify(p)),1);assert.equal(c.left,1)
act(0);assert(!catPlan(c)[1].ok);act(7);act(6);act(-1);act(0)
assert.equal(c.hand,2);c=catTurn(p,2);assert.equal(c.left,3);assert(!c.hired);act(0);assert.equal(c.wood,3)
Object.assign(c,{phase:3,camp:5,hand:4});act(0);assert.equal(c.hand,5)
Object.assign(c,{phase:0,wood:7});act(0);assert.equal(c.wood,8)
console.log("Cats OK")
Object.assign(c,{phase:2,mill:1,shop:1,camp:1})
assert.deepEqual(catPlan(c).slice(3,6).map(x=>x.points),[1,2,1])
