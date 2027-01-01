'use strict';
const {posix:path}=require('node:path');

// Read only pid, parent pid and executable name for this user. A CLI launched
// by the pet's data bridge (possibly via Node) must never count as a host.
function externalProcess(listing,ownPid,accept){
  const parents=new Map(),candidates=[];
  for(const line of listing.split('\n')){
    const match=/^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
    if(!match)continue;
    const pid=Number(match[1]);
    parents.set(pid,Number(match[2]));
    if(accept(match[3]))candidates.push(pid);
  }
  return candidates.some(pid=>{
    const seen=new Set();
    while(pid&&parents.has(pid)){
      if(pid===ownPid||seen.has(pid))return false;
      seen.add(pid);pid=parents.get(pid);
    }
    return pid!==ownPid;
  });
}
function macCliRunning(listing,ownPid,selected){
  // macOS comm may return the absolute executable path, including spaces.
  return externalProcess(listing,ownPid,file=>file===selected||path.basename(file)==='codex');
}
module.exports={externalProcess,macCliRunning};
