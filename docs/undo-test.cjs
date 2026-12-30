const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const code=fs.readFileSync('mobile/dist/app.js','utf8')
const undo={},ctx={solo:true,data:{players:[{score:3,cats:{wood:2,phase:2}}],turn:2,started:120,events:['a']},$:()=>undo,save(){},picked:[]}
vm.runInNewContext(code.slice(code.indexOf('function remember'),code.indexOf('function save(')),ctx)
ctx.remember('build')
ctx.data.players[0].score+=2
ctx.data.players[0].cats.wood=0
ctx.data.events.unshift('b')
ctx.remember('end')
ctx.data.turn++
ctx.data.players[0].cats.phase=0
ctx.data.events.unshift('c')
ctx.data=JSON.parse(JSON.stringify(ctx.data))
undo.onclick()
assert.equal(ctx.data.turn,2)
assert.equal(ctx.data.players[0].cats.phase,2)
assert.equal(ctx.data.players[0].score,5)
undo.onclick()
assert.equal(ctx.data.players[0].score,3)
assert.equal(ctx.data.players[0].cats.wood,2)
assert.deepEqual(ctx.data.events,['a'])
console.log('Undo OK')
