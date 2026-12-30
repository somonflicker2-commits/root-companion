'use strict';
(()=>{
 const find=q=>document.querySelector(q)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const enabled=()=>find('#motion').checked&&!reduced.matches
 const run=(node,frames,duration=250)=>enabled()&&node?.animate(frames,{duration,easing:'cubic-bezier(.2,.8,.25,1)'})
 const vibration=typeof navigator.vibrate==='function'
 find('#buzzRow').hidden=!vibration
 const pulse=()=>{if(vibration&&find('#buzz').checked)navigator.vibrate(12)}
 const panel=document.createElement('dialog')
 panel.id='picker'
 panel.setAttribute('aria-labelledby','pickerTitle')
 panel.innerHTML='<h2 id="pickerTitle"></h2><div class="menu"></div>'
 document.body.append(panel)
 document.querySelectorAll('.options select').forEach(select=>{
   const label=select.parentNode
   const title=label.firstChild.textContent.trim()
   const row=document.createElement('button')
   row.className='setting'
   row.setAttribute('aria-haspopup','dialog')
   const key=document.createElement('span'),value=document.createElement('span')
   key.textContent=title
   row.append(key,value)
   label.hidden=true
   label.after(row)
   const sync=()=>value.textContent=select.selectedOptions[0].textContent
   if(select.id==="deck")document.querySelector("#own4").addEventListener("change",sync)
   sync()
   row.onclick=()=>{
     find('#pickerTitle').textContent=title
     const list=panel.querySelector('.menu')
     list.replaceChildren()
     for(const option of select.options){
       if(option.disabled)continue
       const btn=document.createElement('button')
       btn.textContent=option.textContent
       btn.setAttribute('aria-pressed',String(option.selected))
       btn.onclick=()=>{
         select.value=option.value
         sync()
         panel.close()
         run(value,[{opacity:.3,transform:'translateY(5px)'},{opacity:1,transform:'none'}])
       }
       list.append(btn)
     }
     panel.showModal()
     panel.querySelector('[aria-pressed=true]').focus()
   }
 })
 for(const dlg of document.querySelectorAll('dialog')){
   const grip=document.createElement('div')
   grip.className='grip'
   grip.setAttribute('aria-hidden','true')
   new MutationObserver(()=>{
     if(dlg.open){
       dlg.prepend(grip)
       dlg.scrollTop=0
     }
   }).observe(dlg,{attributes:true,attributeFilter:['open']})
   dlg.addEventListener('click',e=>{
     if(e.target!==dlg)return
     const box=dlg.getBoundingClientRect()
     if(e.clientY<box.top||e.clientX<box.left||e.clientX>box.right||e.clientY>box.bottom)dlg.close()
   })
   let y
   grip.onpointerdown=e=>{y=e.clientY;grip.setPointerCapture(e.pointerId)}
   grip.onpointermove=e=>{
     if(y!=null&&enabled())dlg.style.translate='0 '+Math.max(0,e.clientY-y)+'px'
   }
   grip.onpointerup=grip.onpointercancel=e=>{
     if(y==null)return
     const dist=e.clientY-y
     y=null
     dlg.style.translate=''
     if(dist>60&&e.type==='pointerup')dlg.close()
     else run(dlg,[{translate:'0 '+Math.max(0,dist)+'px'},{translate:'0 0'}],160)
   }
 }
 document.addEventListener('pointerdown',e=>{
   const b=e.target.closest('button:not(:disabled)')
   if(!b||!enabled()||e.button!==0)return
   const rect=b.getBoundingClientRect()
   b.style.setProperty('--x',(e.clientX-rect.left)+'px')
   b.style.setProperty('--y',(e.clientY-rect.top)+'px')
   b.getAnimations().filter(a=>a.id==='touch').forEach(a=>a.cancel())
   const touch=b.animate([{scale:'1'},{scale:'.957',offset:.27,filter:'brightness(1.23)'},{scale:'1.012',offset:.75},{scale:'1'}],{duration:280,easing:'ease-out'})
   touch.id='touch'
 },{passive:true})
 const screens='#home,#lobby,#game,#choose,#account,#overview,#settings,#details,#collection,#rules,#basics,#factionGuide,#expert'
 const observer=new MutationObserver(records=>{
   const shown=new Set(records.map(r=>r.target).filter(n=>!n.hidden&&n.getClientRects().length))
   for(const n of shown){
     if(n.matches(screens)){
       window.scrollTo({top:0,behavior:'instant'})
       if(n.id!=='account')run(n,[{opacity:.25,transform:'translateY(14px)'},{opacity:1,transform:'none'}],260)
     }
   }
 })
 document.querySelectorAll(screens).forEach(n=>observer.observe(n,{attributes:true,attributeFilter:['hidden']}))
 document.addEventListener('click',e=>{
   const b=e.target.closest('button:not(:disabled)')
   if(!b)return
   if(b.matches('#more,#less')){
     const seats=find('#seats'),before=seats.children.length
     const top=find('.options').getBoundingClientRect().top
     const list=find('#lineups').getBoundingClientRect().top
     queueMicrotask(()=>{
       if(before===seats.children.length)return
       const slide=(n,y)=>run(n,[{transform:'translateY('+(y-n.getBoundingClientRect().top)+'px)'},{transform:'none'}])
       slide(find('.options'),top)
       if(before>1)slide(find('#lineups'),list)
       run(find('#count'),[{transform:'scale(1.35)'},{transform:'scale(1)'}])
       if(b.id==='more')run(seats.lastElementChild,[{opacity:0,transform:'scale(.82)'},{opacity:1,transform:'scale(1.03)',offset:.74},{opacity:1,transform:'none'}])
     })
   }
   if(b.matches('#advance,#play')){
     queueMicrotask(()=>{
       if(find('#game').hidden)return
       pulse()
       run(find('#turn'),[{opacity:0,transform:'translateX(-10px)'},{opacity:1,transform:'none'}])
       run(find('#emblem'),[{transform:'scale(.65) rotate(-8deg)',opacity:0},{transform:'scale(1.1)',opacity:1,offset:.7},{transform:'none',opacity:1}],330)
     })
   }
   if(b.matches('#done,#infoSelect,#roll,#choices button,#lineups .sets button')&&e.isTrusted)pulse()
   if(b.closest('#choices'))run(find('#choices'),[{opacity:.4,transform:'translateX(12px)'},{opacity:1,transform:'none'}])
 },true)
})()
