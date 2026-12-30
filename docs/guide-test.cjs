const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('fs')
let src=fs.readFileSync('docs/solo-test.cjs','utf8').split('let q=open()')[0]
src=src.replace("require('fs').readFileSync('mobile/dist/guide.js','utf8')","require('fs').readFileSync('mobile/dist/tools.js','utf8').split('let shownHand')[0]+';'+require('fs').readFileSync('mobile/dist/fieldbook.js','utf8')+';'+require('fs').readFileSync('mobile/dist/guide.js','utf8').replace('window.showGuideContext()\\n})()', 'window.showGuideContext()\\n})()')")
const q=new Function('require',src+'; return open()')(require)
function ask(s){
 q('#ask').value=s;q('#copyAsk').click()
 const b=q('#dialogue').children.at(-1)
 return [b.children[0].textContent,...b.children[1].children.map(x=>x.children.at(-1).textContent)].join(' ')
}
for(const [query,re] of [['кто контролирует поляну при ничьей',/Сложи|сложи/],['как провести бой',/противника/],['Сколько очков если сломал дом?',/1 ПО/],['атака 2, защита 3, выпало 3 и 1',/наносит 2 .*наносит 1/],['атака 2 защита 3 выпало 3 и 1 защита Союза',/наносит 1 .*наносит 3/],['как играть за котов',/лесопилк/],['А вечером?',/казарм/],['А утром?',/лесопилк/],['Сколько воинов у кротов?',/20/],['А днём?',/Парламент/],['Как получают очки вороны?',/раскрытии/],['Сколько жетонов у котов?',/жетонов — 9/],['Сколько зданий у кротов надо сломать?',/1 здание/],['Цена неудачи',/дважды/],['зззз',/деталей/]])assert.match(ask(query),re,query)
console.log('Guide OK')
