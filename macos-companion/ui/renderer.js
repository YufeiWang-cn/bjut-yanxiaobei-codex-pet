'use strict';
const $=id=>document.getElementById(id);
const durations={};const warmedFrames=[];let displayed='idle',frame=0,timer,lastPacket=null,taskKey='',foldedScroll=0,dragging=false,pendingDrag=null,dragFrame=0;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const colors={running:'#5ed1e6',waiting:'#f5cf78',failed:'#fa898f',review:'#b5a4ff',idle:'#8ce4be'};
function paintFrame(){
  clearTimeout(timer);const times=durations[displayed]||[420];
  $('sprite').src=`assets/frames/${displayed}/${String(frame%times.length).padStart(2,'0')}.png`;
  if(!reduceMotion.matches)timer=setTimeout(()=>{frame=(frame+1)%times.length;paintFrame();},times[frame%times.length]);
}
function animate(name){if(!durations[name])name='idle';if(displayed===name&&(timer||reduceMotion.matches))return;displayed=name;frame=0;paintFrame();}
function warmFrames(){for(const [name,times] of Object.entries(durations))for(let index=0;index<times.length;index++){
 const image=new Image();image.decoding='async';image.src=`assets/frames/${name}/${String(index).padStart(2,'0')}.png`;warmedFrames.push(image);
}}
reduceMotion.addEventListener('change',()=>{frame=0;paintFrame();});
function t(source,values){return petLocale.translate(lastPacket?.preferences?.language,source,values);}
let renderedLanguage='zh-CN',staticLabels;
function setLanguage(language){
 if(!staticLabels){
   staticLabels=[];
   for(const node of document.querySelectorAll('title,[data-copy],header strong,#pro-weekly-note strong,#pro-weekly-note span')){
     staticLabels.push([node,null,node.textContent]);
   }
   for(const attr of ['aria-label','title','alt']){
     for(const node of document.querySelectorAll('['+attr+']')){
       if(attr==='title'&&(!node.id||['summary','task-count','quota-status'].includes(node.id)))continue;
       staticLabels.push([node,attr,node.getAttribute(attr)]);
     }
   }
 }
 document.documentElement.lang=language;
 for(const [node,attr,source] of staticLabels){
   if(attr)node.setAttribute(attr,t(source));
   else node.textContent=t(source);
 }
}
function remaining(value){return Number.isFinite(value)?Math.round(Math.max(0,Math.min(100,100-value))):null;}
function countdown(seconds){
 if(!Number.isFinite(seconds))return t('时间未知');
 const left=Math.max(0,seconds-Date.now()/1000);
 if(!left)return t('待刷新');
 const minutes=Math.ceil(left/60);
 return minutes>=1440?t('{d}天{h}小时',{d:Math.floor(minutes/1440),h:Math.floor(minutes%1440/60)}):
   t('{h}小时{m}分',{h:Math.floor(minutes/60),m:minutes%60});
}
function setValue(id,property,value){
 const element=$(id);
 if(element[property]!==value)element[property]=value;
}
function quota(){
 if(!lastPacket||lastPacket.preferences?.quotaVisible===false)return;
 const q=lastPacket?.quota;
 const weeklyOnly=q?.proWeeklyOnly===true&&q.primary==null;
 setValue('five-meter','hidden',weeklyOnly);
 setValue('pro-weekly-note','hidden',!weeklyOnly);
 for(const [name,key] of [['five','primary'],['week','secondary']]){
  const percent=remaining(q?.[key]?.usedPercent);
  setValue(name+'-value','textContent',percent==null?t('-- 剩余'):t('{p}% 剩余',{p:percent}));
  setValue(name+'-bar','value',percent??0);
  setValue(name+'-time','textContent',countdown(q?.[key]?.resetsAt));
 }
 const credits=q?.resetCredits?.availableCount;
 setValue('reset','textContent',Number.isInteger(credits)&&credits>=0?t('重置 ×{n}',{n:credits}):t('重置 --'));
 const age=q?Math.max(0,Math.floor((Date.now()/1000-q.fetchedAt)/60)):null;
 const plan=lastPacket?.demo?t('演示'):(q?.planLabel||(q?.planType?String(q.planType).toUpperCase():t('额度')));
 const status=q?`${plan} · ${age<1?t('刚刚更新'):t('{m}分钟前',{m:age})}`:t('等待额度数据');
 const error=lastPacket.error?.scope==='threads'?null:lastPacket.error?.message;
 setValue('quota-status','textContent',error||status);
 setValue('quota-status','title',error?(q?t('{error}（上次数据 · {status}）',{error,status}):error):t('仅显示订阅额度，不会兑换重置'));
}
function renderTasks(tasks,known){const key=JSON.stringify([lastPacket.preferences.language,known,tasks.map(t=>[t.id,t.title,t.state,t.label,t.kindLabel])]);if(key===taskKey)return;taskKey=key;
 const list=$('task-list');const scroll=list.scrollTop;list.replaceChildren();
 for(const task of tasks){const row=document.createElement('button');row.className='task';row.dataset.state=task.state;row.title=task.title+' · '+t(task.label);
  const dot=document.createElement('span');dot.className='indicator';const copy=document.createElement('span');copy.className='copy';
  const kind=task.kindLabel||'Codex';const title=document.createElement('strong');title.textContent=task.title;const label=document.createElement('small');label.textContent=kind+' · '+t(task.label);
  const arrow=document.createElement('span');arrow.className='chevron';arrow.textContent='›';copy.append(title,label);row.append(dot,copy,arrow);
  row.addEventListener('click',()=>window.pet.openTask(task.id));list.append(row);
 }list.scrollTop=scroll;$('empty').hidden=tasks.length>0;}
function update(packet){
 const wasOpen=lastPacket?.preferences.tasksVisible;
 lastPacket=packet;const pet=packet.pet,p=packet.preferences;
 const language=p.language||'zh-CN';
 if(language!==renderedLanguage){setLanguage(language);renderedLanguage=language;}
 if(wasOpen&&!p.tasksVisible)foldedScroll=$('task-list').scrollTop;
 if(!pet.tasks?.length)foldedScroll=0;
 $('quota').hidden=!p.quotaVisible;$('tasks').hidden=!p.tasksVisible;$('panels').hidden=!p.quotaVisible&&!p.tasksVisible;
 $('shell').classList.toggle('scale-small',p.scale===80);
 $('shell').classList.toggle('scale-large',p.scale===120);
 $('shell').classList.toggle('pet-only',!p.quotaVisible&&!p.tasksVisible);$('arrow').textContent=p.tasksVisible?'▴':'▾';
 $('caption').textContent=t(pet.label);$('state-label').textContent=t(pet.label);$('dot').style.backgroundColor=colors[pet.petState]||colors.idle;
 for(const [id,key] of [['total','total'],['running','running'],['waiting','waiting'],['ready','ready']]){const v=pet.counts?.[key];$(id).textContent=Number.isFinite(v)?(v>99?'99+':String(v)):'--';}
 $('summary').title=pet.counts?t('任务 {total} · 进行 {running} · 等待 {waiting} · 完成 {ready} · 出错 {failed}',pet.counts):t('状态暂不可用');
 const count=pet.tasks?.length||0;
 $('task-count').textContent=pet.counts?(count===1?t('1 项'):t('{n} 项',{n:count})):t('-- 项');
 const taskHint=pet.threadsError?t('会话列表暂不可用，正在重试'):'';
 setValue('task-count','title',taskHint);
 setValue('empty','textContent',pet.counts?(taskHint||t('暂时没有活动任务')):t('状态暂不可用，连接后更新'));
 renderTasks(p.tasksVisible?pet.tasks||[]:[],!!pet.counts);quota();
 if(!wasOpen&&p.tasksVisible)$('task-list').scrollTop=foldedScroll;
 if(!dragging||Object.hasOwn(packet,'dragState'))animate(packet.dragState||pet.petState);
 $('toast').hidden=!packet.toast;$('toast').textContent=packet.toast?.text||'';
}
for(const [id,action] of [['refresh','refresh'],['close-quota','toggle-quota'],['summary','toggle-tasks'],['collapse','toggle-tasks'],['clear','clear-ready']])$(id).addEventListener('click',()=>window.pet.action(action));
$('pet-body').addEventListener('dblclick',()=>{if(!dragging)window.pet.action('open');});
document.addEventListener('contextmenu',event=>{event.preventDefault();window.pet.action('menu');});
for(const element of document.querySelectorAll('[data-drag]')){
 element.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('button'))return;pendingDrag={x:event.screenX,y:event.screenY,id:event.pointerId,element};element.setPointerCapture(event.pointerId);window.pet.drag('start');});
 element.addEventListener('pointermove',event=>{if(!pendingDrag)return;if(Math.hypot(event.screenX-pendingDrag.x,event.screenY-pendingDrag.y)>4)dragging=true;if(dragging&&!dragFrame)dragFrame=requestAnimationFrame(()=>{dragFrame=0;window.pet.drag('move');});});
 const end=()=>{if(!pendingDrag)return;pendingDrag=null;cancelAnimationFrame(dragFrame);dragFrame=0;dragging=false;window.pet.drag('end');if(lastPacket)animate(lastPacket.pet.petState);};
 element.addEventListener('pointerup',end);element.addEventListener('pointercancel',end);element.addEventListener('lostpointercapture',end);
}
fetch('assets/animation-timing.json').then(r=>r.json()).then(profile=>{
 Object.assign(durations,profile.companion);warmFrames();paintFrame();window.pet.onState(update);return window.pet.getState();
}).then(initial=>{if(!lastPacket)update(initial);document.documentElement.dataset.ready='true';}).catch(async()=>{
 // A damaged animation manifest can fail before the first state arrives.
 try{lastPacket??=await window.pet.getState();setLanguage(lastPacket.preferences.language||'zh-CN');}catch{}
 $('caption').textContent=t('资源加载失败');$('state-label').textContent=t('请完整解压');
});
setInterval(quota,1000);
