'use strict';
const {translate}=require('../ui/locale.js');
const {fresh,remaining}=require('./model.cjs');

// Only messages created by the UI are safe to display verbatim. Native errors
// and app-server responses may include local paths, account or task details.
class UserError extends Error {}
function actionError(error,fallback='操作未完成，请从菜单运行诊断。'){
  if(error instanceof UserError)return error.message;
  if(['EACCES','EPERM','EROFS'].includes(error?.code))return '没有所需权限，请检查文件或目录的访问设置。';
  if(error?.code==='ENOSPC')return '磁盘空间不足，请释放空间后重试。';
  return fallback;
}
function bridgeError(scope,detail,code) {
  if(scope==='threads'&&code)return '任务同步受阻，请检查 Codex 后刷新';
  if(scope==='bridge'&&(code==='BRIDGE_INIT_TIMEOUT'||code==='QUOTA_TIMEOUT'))return 'Codex 数据服务未连接，正在自动重连';
  if(code==='QUOTA_TIMEOUT')return '额度查询超时，请稍后刷新';
  const reason=typeof detail==='string'?detail:'';
  if(/\b(?:EACCES|EPERM|EROFS)\b|permission denied/i.test(reason))return '无法访问 Codex 文件，请检查权限后重连';
  if(scope==='bridge'&&/\bENOENT\b|not found/i.test(reason))return '找不到 Codex CLI，请从菜单重新选择';
  if(scope==='quota'){
    if(/\b(?:401|unauthorized|authentication|login)\b|登录/i.test(reason))return '请在 Codex 重新登录后刷新额度';
    if(/\b429\b|too many requests/i.test(reason))return '额度查询过于频繁，请稍后重试';
    if(/ECONN|ENOTFOUND|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|network|proxy|connection timed? ?out|网络|代理/i.test(reason))return '请检查网络或代理后刷新';
    if(/超时|timed? ?out|timeout/i.test(reason))return '额度查询超时，请稍后刷新';
    return '未获取额度，请检查 Codex 登录后刷新';
  }
  if(scope==='activity'||scope==='threads')return '任务同步受阻，请检查 Codex 后刷新';
  return 'Codex 数据服务未连接，正在自动重连';
}
function updateError(error){
  const reason=String(error?.message||'');
  if(/暂时限制|\b(?:403|429)\b/.test(reason))return 'GitHub 暂时限制了查询，请稍后再试。';
  if(/超时|timeout/i.test(reason))return '连接 GitHub 超时，请检查网络或系统代理。';
  if(/发布列表|发布订阅/.test(reason))return '无法读取发布信息，请打开 GitHub 发布页核对。';
  if(/本地版本号/.test(reason))return '版本信息不完整，请重新解压完整源码包。';
  return '无法检查更新，请检查网络或系统代理后重试。';
}

const updateStates=new Map([
  ['checking','检查中'],['current','已是最新版'],['ahead','本地版本较新'],
  ['no-release','暂无发布包'],['update','有新版本'],['failed','检查失败，请检查网络或代理'],
  ['offline','网络离线，恢复后再检查'],['limited','访问受限，请稍后手动检查'],
  ['partial','发布列表不完整，请前往发布页核对'],['downloading','正在下载安装包'],
  ['installing','正在校验并准备重启'],['cancelled','已取消下载'],['install-failed','更新失败，请检查安装位置、签名和权限'],
]);
function versionText(value){
  return typeof value==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:beta|rc)\.[1-9]\d{0,3})?$/.test(value)?value:'未知';
}
function elapsed(seconds,now,t){
  if(!Number.isFinite(seconds)||seconds<=0)return t('未收到');
  const age=Math.floor(now/1000-seconds);
  if(age < -5)return t('请检查系统时间');
  if(age<60)return t('{n} 秒前',{n:Math.max(0,age)});
  return age<3600?t('{n} 分钟前',{n:Math.floor(age/60)}):t('超过 1 小时');
}
// Build a fixed list of labels, never stringify a snapshot, settings or errors.
function diagnosticReport({version,node,packaged,installed,follow,login,demo,appFound,cliFound,running,writable,alive,pet,quota,error,update,
  language='zh-CN',platform='darwin'},now=Date.now()){
  const t=(key,data)=>translate(language,key,data);
  const en=language==='en',linux=platform==='linux';
  const sep=en?'  ':'　';
  const field=(label,value)=>t(label)+sep+value;
  const note=value=>en?' ('+value+')':'（'+value+'）';
  const current=fresh(pet,now,alive);
  const connected=current&&pet.bridgeConnected===true;
  const sources=[];
  const threadsUnavailable=current&&(pet.threadsError===true||error?.scope==='threads');
  if(connected&&!threadsUnavailable)sources.push(t('数据服务'));
  if(current&&pet.sources?.session===true)sources.push(t('会话记录'));
  if(current&&pet.sources?.desktopLog===true)sources.push(t('桌面日志'));
  const hasQuota=remaining(quota?.primary)!=null||remaining(quota?.secondary)!=null;
  const age=now/1000-quota?.fetchedAt;
  const recent=connected&&hasQuota&&age>=-5&&age<=120&&error?.scope!=='quota';
  const hostStatus=running===true?'运行中':running===false?'未运行':'待确认';
  const missing=cliFound?'未找到，仍可使用 CLI':linux?'未找到':'未找到，请选择 CLI 或桌面应用';
  const method=linux?'下载并校验 Linux 压缩包后在新目录运行 install.sh':
    installed?'已登记安装版，可校验 DMG 并重启':packaged?'当前副本未登记，安装后可校验 DMG 并重启':'下载 macOS 源码包后重新安装依赖';
  return [
    field('燕小北版本',t(versionText(version))+note((linux?'Linux':'macOS')+' '+t(demo?'演示':packaged?'应用':'源码'))),
    field('Node.js',t(versionText(node))+note(t('Electron 内置'))),
    ...(linux||(!appFound&&cliFound)?[field('Codex CLI',t(demo?'未检测':!cliFound?'找不到 Codex CLI，请从菜单重新选择':appFound||typeof running!=='boolean'?'已找到':hostStatus))]:[]),
    field('Codex 桌面端',t(demo?'未检测':appFound?hostStatus:missing)),
    field('数据桥',t(demo?'未启动':!current?'未收到心跳，请重新连接数据桥':!connected?'服务未连接，请检查 Codex CLI':'已连接')),
    field('任务信号',demo?t('演示数据'):(sources.join(en?', ':'、')||t('尚未检测到'))+(threadsUnavailable?note(t('会话列表暂不可用')):'')),
    field('额度数据',t(demo?'演示数据':recent?'近期已收到':hasQuota?'仅有上次数据，请刷新':'尚未收到，请检查登录后刷新')),
    field('本地配置',t(writable?'目录可写':'请检查目录写入权限')),
    field('最近心跳',elapsed(pet?.fetchedAt,now,t))+sep+field('额度刷新',elapsed(quota?.fetchedAt,now,t)),
    field('跟随显示',t(follow===true?'开启':follow===false?(en?'Off':'关闭'):'未知'))+sep+
      field('登录启动',t(!installed?'不适用':login==='approval'?'等待授权':login===true?'开启':login===false?(en?'Off':'关闭'):'未确认')),
    field('更新环境',t(method)),
    field('GitHub 上次检查',t(updateStates.get(update)||'本次启动尚未检查')),
  ].join('\n');
}
module.exports={UserError,actionError,bridgeError,updateError,diagnosticReport};
