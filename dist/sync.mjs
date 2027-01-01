const warning=document.querySelector('#warning');
const endpoint='/api/state';
let ready=false;
let revision, saved, snapshot, busy=false, dirty=false, blocked=false;
let status='Connecting';
// Each page owns its pending snapshot. A Web Lock keeps another live tab
// from replaying it while the original page retries.
const prefix='secplus.pending.';
const key=prefix+crypto.randomUUID();
let durable=false;
navigator.locks?.request(key,()=>new Promise(resolve=>{
  addEventListener('pagehide',resolve,{once:true});
}));
function stage(){
  try{
    localStorage.setItem(key,JSON.stringify({revision,body:JSON.stringify(snapshot())}));
    durable=true;
  }catch{durable=false;}
}
function clearDraft(){
  try{localStorage.removeItem(key);}catch{}
}
async function recover(data){
  let keys;
  try{keys=Object.keys(localStorage).filter(k=>k.startsWith(prefix));}catch{return data;}
  for(const id of keys){
    const replay=async()=>{
      const raw=localStorage.getItem(id);
      if(!raw)return;
      let draft;
      try{
        draft=JSON.parse(raw);
        if(typeof draft.body!=='string')throw Error();
        if(JSON.stringify(data)!==draft.body){
          if(draft.revision!==revision)throw Error();
          await post(endpoint,draft.body,'application/json',false);
          data=JSON.parse(draft.body);
        }
      }catch{
        const button=document.createElement('button');
        button.textContent='Export unsynced draft';
        button.onclick=()=>{
          download(draft?.body??raw);
          if(confirm('After verifying your download, remove this local draft? Server progress will stay unchanged.')){
            if(localStorage.getItem(id)===raw)localStorage.removeItem(id);
            button.remove();
          }
        };
        document.querySelector('.syncTools').append(button);
        return;
      }
      if(localStorage.getItem(id)===raw)localStorage.removeItem(id);
    };
    if(navigator.locks)await navigator.locks.request(id,{ifAvailable:true},lock=>lock&&replay());
    else await replay();
  }
  return data;
}
function display(label, message=''){
  status=label;
  paintStatus();
  warning.hidden=!message;
  warning.textContent=message;
}
export function paintStatus(){
  const el=document.querySelector('#saveStatus');
  if(el) el.textContent=status;
  document.querySelector('#lastSave').textContent=saved?'Last save '+new Date(saved).toLocaleString():'No saves yet';
}
function accept(response){
  revision=response.headers.get('X-Revision');
  saved=Number(response.headers.get('X-Saved'));
  if(!revision)throw Error('Missing revision');
}
export async function connect(read){
  snapshot=read;
  try{
    const response=await fetch(endpoint,{signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Load failed');
    accept(response);
    const data=await recover(await response.json());
    ready=true;
    display('Synced');
    return data;
  }catch(error){
    display('Unavailable','Cannot load private progress. Check your connection and reload.');
    throw error;
  }
}
function download(body=JSON.stringify(snapshot())){
  const url=URL.createObjectURL(new Blob([body],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='security-plus-'+Date.now()+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function reload(){
  dirty=false;
  history.replaceState(null,"",location.pathname+location.search);
  location.reload();
}
function conflict(){
  blocked=true;
  if(document.querySelector('#modal').open)document.querySelector('#modal').close();
  display('Conflict','Another device saved first. Local changes are paused. ');
  document.querySelector('#screen').inert=true;
  document.querySelector('#header').inert=true;
  for(const [label,action] of [['Export local copy',()=>download()],['Load server copy',reload]]){
    const b=document.createElement('button');
    b.className='secondary';
    b.textContent=label;
    b.onclick=action;
    warning.append(b);
  }
}
async function post(path,body,mime,interactive=true){
  const r=await fetch(path,{method:'POST',body,headers:{'X-Lab':'1','If-Match':revision,'Content-Type':mime},
    keepalive:typeof body==='string'&&body.length<15000,signal:AbortSignal.timeout(60000)});
  if(r.status===409){
    // A dropped acknowledgement can leave a fully committed snapshot queued.
    if(path===endpoint){
      const latest=await fetch(endpoint,{signal:AbortSignal.timeout(6000)});
      if(latest.ok&&JSON.stringify(await latest.json())===body){
        accept(latest);
        return;
      }
    }
    if(interactive)conflict();
  }
  if(!r.ok)throw Error(String(r.status));
  accept(r);
}
async function flush(){
  if(busy||blocked||!dirty)return;
  busy=true;
  try{
    while(dirty){
      display('Saving…');
      const body=JSON.stringify(snapshot());
      dirty=false;
      await post(endpoint,body,'application/json');
      if(dirty)stage();else clearDraft();
    }
    display('Synced');
  }catch(error){
    dirty=true;
    if(!blocked)display('Unsaved',error.message==='400'?'Save rejected. Export your progress before reloading.':durable?'Saved locally. Retrying when connected.':'Local storage unavailable. Keep this tab open or export now.');
  }finally{busy=false;}
}
export function save(){
  if(blocked)return;
  stage();
  dirty=true;
  void flush();
}
export async function upload(blob){
  if(busy||blocked||dirty)throw Error('Busy');
  busy=true;
  display('Uploading…');
  try{
    await post('/api/book',blob,'application/pdf');
    if(dirty)stage();
    display('Synced');
  }catch(error){
    if(!blocked)display('Upload failed','PDF not saved. Retry the import.');
    throw error;
  }finally{busy=false;void flush();}
}
async function poll(){
  if(!ready||blocked||document.hidden||busy)return;
  if(dirty)return flush();
  const before=revision;
  try{
    const r=await fetch(endpoint,{headers:{'If-None-Match':before},signal:AbortSignal.timeout(6000)});
    if(busy||dirty||blocked||revision!==before)return;
    if(r.status===304)display('Synced');
    else if(r.ok)reload();
    else throw Error();
  }catch{
    if(!busy&&!dirty&&!blocked)display('Offline','Cannot check for updates. Retrying…');
  }
}
document.querySelector('#export').onclick=()=>download();
document.querySelector('#restore').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  if(file.size>16*1024**2)return alert('Export exceeds 16 MiB.');
  const body=await file.text();
  if(!ready||busy||dirty||blocked)return alert('Wait for sync before restoring.');
  if(!confirm('Replace progress on every device with this export? The PDF will stay unchanged.'))return;
  busy=true;
  document.body.inert=true;
  try{
    await post(endpoint,body,'application/json');
    reload();
  }catch{
    document.body.inert=false;
    busy=false;
    if(!blocked)alert('Restore failed. Check the export and connection.');
  }
};
addEventListener('beforeunload',e=>{
  if(dirty||busy){e.preventDefault();e.returnValue=true;}
});
addEventListener('online',poll);
document.addEventListener('visibilitychange',poll);
setInterval(poll,5000);
