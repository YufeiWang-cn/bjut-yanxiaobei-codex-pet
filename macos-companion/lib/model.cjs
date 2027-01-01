'use strict';
const {translate}=require('../ui/locale.js');
const STATES = new Set(['idle','running','waiting','failed','review','running-left','running-right','waving','jumping']);
const DEFAULTS = {language:'zh-CN',quotaVisible:true,tasksVisible:false,followCodex:true,launchAtLogin:true,notify:false,hideTaskTitles:false,scale:100,codexApp:'',codexExecutable:'',codexHome:'',logRoot:'',x:null,y:null};
function preferences(input={}) {
  const result={...DEFAULTS};
  if(input.language==='en')result.language='en';
  if([80,100,120].includes(input.scale))result.scale=input.scale;
  for(const key of ['quotaVisible','tasksVisible','followCodex','launchAtLogin','notify','hideTaskTitles']) if(typeof input[key]==='boolean') result[key]=input[key];
  for(const key of ['codexApp','codexExecutable','codexHome','logRoot']) if(typeof input[key]==='string' && input[key].length<2048 && !input[key].includes('\0')) result[key]=input[key];
  for(const key of ['x','y']) if(Number.isFinite(input[key])) result[key]=Math.round(input[key]);
  return result;
}
// The full queue takes 192px, in addition to the 178px quota panel, 8px gap and 4px outer padding.
function sizeFor(prefs) {
  const {width,height}=prefs.quotaVisible||prefs.tasksVisible?
    {width:410,height:prefs.tasksVisible?(prefs.quotaVisible?382:256):190}:{width:132,height:182};
  const scale=prefs.scale===80||prefs.scale===120?prefs.scale:100;
  return {width:Math.ceil(width*scale/100),height:Math.ceil(height*scale/100)};
}
function clampBounds(bounds, area) {
  const width=Math.min(bounds.width,area.width),height=Math.min(bounds.height,area.height);
  return {width,height,x:Math.round(Math.min(Math.max(Number.isFinite(bounds.x)?bounds.x:area.x,area.x),area.x+area.width-width)),
    y:Math.round(Math.min(Math.max(Number.isFinite(bounds.y)?bounds.y:area.y,area.y),area.y+area.height-height))};
}
function threadURI(id) { if(typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid task ID'); return 'codex://threads/'+id; }
function fresh(pet, now=Date.now(), alive=true) { const age=now/1000-Number(pet?.fetchedAt); return !!pet && alive && Number.isFinite(age) && age>=-5 && age<=15; }
function remaining(window) { return Number.isFinite(window?.usedPercent) ? Math.round(Math.max(0,Math.min(100,100-window.usedPercent))) : null; }
function dragState(dx,dy) { return Math.abs(dx)>4 && Math.abs(dx)>Math.abs(dy)*1.15 ? (dx>0?'running-right':'running-left') : null; }
function safeSnapshot(pet, now, alive) { if(!fresh(pet,now,alive)) return {petState:'idle',label:'状态离线',counts:null,tasks:[]}; return {...pet,petState:STATES.has(pet.petState)?pet.petState:'idle'}; }
// Compare the visible fields only. A different task ID matters even if it
// replaces an identically titled row and the totals stay the same.
function samePetView(a,b) {
  if(a.petState!==b.petState||a.label!==b.label||!!a.counts!==!!b.counts||!!a.threadsError!==!!b.threadsError)return false;
  for(const key of ['total','active','running','waiting','ready','failed'])if(a.counts?.[key]!==b.counts?.[key])return false;
  if(a.tasks===b.tasks)return true;
  const rows=a.tasks||[],next=b.tasks||[];
  return rows.length===next.length&&rows.every((row,i)=>{
    const other=next[i];
    return row.id===other.id&&row.title===other.title&&row.state===other.state&&row.label===other.label&&row.kindLabel===other.kindLabel;
  });
}
function quotaTooltip(quota,language='zh-CN') {
  const five=remaining(quota?.primary), week=remaining(quota?.secondary);
  const short=quota?.proWeeklyOnly===true&&quota.primary==null?' · '+translate(language,'无 5H 限制'):
    five==null?'':' · '+translate(language,'5H 剩余 {n}%',{n:five});
  return short+(week==null?'':' · '+translate(language,'7D 剩余 {n}%',{n:week}));
}
module.exports={preferences,sizeFor,clampBounds,threadURI,fresh,remaining,quotaTooltip,dragState,safeSnapshot,samePetView};
