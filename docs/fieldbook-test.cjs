const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
function el(tag){ return {tag,style:{},children:[],set textContent(v){this.text=v;this.children=[]},append(n){this.children.push(n)},setAttribute(k,v){this[k]=v},click(){this.onclick()},scrollIntoView(){}} }
const ctx={navigator:{},Image:function(){return {...el('img'),addEventListener(){}}},window:{},document:{createElement:el},setTimeout(){},clearTimeout(){}}
vm.runInNewContext(fs.readFileSync('mobile/dist/fieldbook.js','utf8'),ctx)
const {book,draw,labels}=ctx.window.fieldBook
const all=e=>[e,...e.children.flatMap(all)]
assert.equal(Object.keys(book).length,13)
let calls=0,parts=0
for(const id in book){
 ctx.factions={[id]:[id]};const root=el('details')
 draw(root,id,'test')
 const [nav,...chapters]=root.children[0].children
 const notes=all(root).filter(n=>n.className==='ruleNote')
 assert(notes.length>0,id)
 if(id==='C'){
  assert(all(chapters[3]).some(n=>n.className==='ruleNote'&&n.text.includes('перед первым действием')))
  assert(all(chapters[5]).some(n=>n.className==='ruleNote'&&n.text.includes('снятых одновременно с одной поляны')))
 }
 if(id==='M'){
  assert(notes.length>=8)
  assert(notes.some(n=>n.text.includes('Тоннель — жетон')))
 }
 assert.equal(nav.children.length,7)
 assert.equal(chapters.length,7)
 for(const [index,btn] of nav.children.entries()){
  const body=chapters[index]
  assert.equal(btn['aria-controls'],body.id)
  assert(body.children.length>1)
  if([2,3,4].includes(index))assert(body.children[0].className.includes('phaseStrip'))
  calls++
  assert(!all(body).some(n=>n.text==='undefined'))
  if(btn.text==='Состав'&&!ctx.window.fieldBook.homeland[id]){
   const icons=all(body).filter(n=>n.tag==='img')
   assert(icons.length>1)
   for(const icon of icons)assert(icon.src.startsWith('https://www.therootdatabase.com/'))
   parts+=icons.length
  }
  for(const sample of all(body).filter(n=>n.className==='hdRef')){
   sample.open=true;sample.ontoggle()
   assert(all(sample).some(n=>n.tag==='img'&&n.src.endsWith('.webp')))
  }
  const details=all(body).find(n=>n.className==='referenceBoard')
  if(details){details.open=true;details.ontoggle();assert(all(details).some(n=>n.tag==='img'&&n.src.includes('therootdatabase.com')))}
  for(const n of all(body).filter(n=>n.tag==='img'&&n.src.startsWith('fieldbook/')))assert(fs.existsSync('mobile/dist/'+n.src))
  assert(!all(body).some(n=>/pic-|sampleCard|plotDemo/.test(n.className||'')))
 }
}
console.log(calls,'chapters OK',parts,'references');assert.equal(parts,49)
