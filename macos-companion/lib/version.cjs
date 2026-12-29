'use strict';
// Ordering and channel membership are distinct: a later beta of a new
// minor release must never pull an RC or stable installation backwards.
function parse(version) {
  const match=typeof version==='string' && /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})(?:-(beta|rc)\.([1-9]\d{0,7}))?$/.exec(version);
  return match && [+match[1],+match[2],+match[3],match[4]==='beta'?0:match[4]==='rc'?1:2,Number(match[5]||0)];
}
function compare(a,b) {
  const left=parse(a), right=parse(b);
  if(!left||!right)return null;
  for(let i=0;i<left.length;i++)if(left[i]!==right[i])return left[i]>right[i]?1:-1;
  return 0;
}
function eligible(version,local) {
  const next=parse(version), current=parse(local);
  return !!(next&&current&&next[3]>=current[3]);
}
function upgrade(local,version) {
  return eligible(version,local)&&compare(version,local)===1;
}
module.exports={parse,compare,eligible,upgrade};
