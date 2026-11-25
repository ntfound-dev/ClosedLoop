const el=id=>document.getElementById(id);
const deviceApp=document.documentElement.hasAttribute('data-even');
const preview=!deviceApp && new URLSearchParams(location.search).get('view')==='g2';
el('view-switch').hidden=deviceApp;
if(preview){
  el('page-title').textContent='G2 browser preview';
  el('view-switch').textContent='Back to inbox';
  el('view-switch').href=location.pathname;
  el('ticket-detail').hidden=true;
  el('glass-preview').hidden=false;
}
const deviceOrigin='https://closedloop-two.vercel.app';
const sessionKey='closedloop-g2';
let deviceSession=null;
if(deviceApp){
  try {
    deviceSession=localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey);
    if(deviceSession) localStorage.setItem(sessionKey,deviceSession);
    sessionStorage.removeItem(sessionKey);
  } catch { /* Keep the in-memory session when storage is unavailable. */ }
}
function rememberDevice(token){
  deviceSession=token;
  try {
    if(token) localStorage.setItem(sessionKey,token);
    else localStorage.removeItem(sessionKey);
    sessionStorage.removeItem(sessionKey);
  } catch { /* Pairing still works for this open page. */ }
}
function api(path,options={}) {
  if (!deviceApp) return fetch('/api/'+path,options);
  const headers={...options.headers};
  if (deviceSession) headers.Authorization='Bearer '+deviceSession;
  return fetch(deviceOrigin+'/api/g2/'+path,{...options,headers,credentials:'omit'});
}
const names={open:'Unassigned',taken:'Help is on the way',waiting:'Awaiting confirmation',done:'Resolved'};
const buttons={open:['take','I’ll handle this'],taken:['finish','Ask for confirmation']};
let voiceHint='', recording=null, processingVoice=false, suppressTapUntil=0;
let snapshot, selected, busy=false, bridge, lastGlass='', glassId, glassStatus, updating=false;
function current(){return snapshot?.queue.find(row=>row.id===selected);}
function item(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
function glassContent(row){
  return row?'#'+row.id+'  '+row.name.slice(0,22)+'\n'+row.body.slice(0,105)+'\n'+names[row.status]+'\n'+(buttons[row.status]?.[1] || (row.status==='done'?'Swipe for another card':'Waiting for requester')):'ClosedLoop\nNo requests yet';
}
function paint(){
  const row=current(), data=snapshot;
  if(preview){
    el('glass-preview').textContent=glassContent(row);
    el('preview-nav').hidden=data.queue.length<2;
    const index=data.queue.indexOf(row);
    el('prev-card').disabled=index<=0;
    el('next-card').disabled=index>=data.queue.length-1;
  }
  if(deviceApp)el('voice-help').textContent=data.voiceEnabled?'Hold the touchpad to speak: “Saya tangani” or “Minta konfirmasi”.':'Voice unavailable. Use tap controls.';
  el('mode').textContent=data.live?'Admin · '+data.moderator:'Practice mode';
  el('sample').hidden=data.live;
  el('add-group').hidden=!data.live;
  el('change-group').hidden=!deviceApp;
  el('count').textContent=data.queue.length;
  el('tickets').hidden=data.queue.length<2;
  el('activity').hidden=!row;
  el('list').replaceChildren(...data.queue.map(r=>{
    const b=item('button','');b.className='item';b.setAttribute('aria-current',r.id===selected);
    const avatar=item('i',r.name.slice(0,1).toUpperCase());
    avatar.setAttribute('aria-hidden','true');
    b.dataset.status=r.status;
    b.append(avatar,item('strong',r.body.slice(0,80)),item('span','#'+r.id+' · '+r.name+' · '+names[r.status]));
    b.onclick=()=>{selected=r.id;el('tickets').open=false;el('activity').open=false;paint();};return b;
  }));
  if(!row) el('list').append(item('p',data.live?'Waiting for a /minta request from the group.':'Add a sample request to start your queue.'));
  el('meta').textContent=row?'#'+row.id+'  /  '+row.name:'';
  el('body').textContent=row?.body || 'No requests yet';
  const statusText={open:'Who can help? Take this request to let the group know.',taken:row?.claimant_name?'In progress · '+row.claimant_name:'In progress',waiting:'Waiting for the requester to confirm in Telegram.',done:'Resolved · '+(row?.name || 'The requester')+' confirmed they got help.'};
  el('state').textContent=row ? statusText[row.status] : data.live ? 'Requests from your Telegram group will appear here.' : 'Add a sample request to begin.';
  const action=buttons[row?.status];
  el('act').hidden=!action;el('act').disabled=busy;el('act').textContent=action?.[1] || '';
  el('confirm').hidden=data.live || row?.status!=='waiting';
  el('link').hidden=!row?.link;if(row?.link)el('link').href=row.link;
  const events=[['created','Received'],['taken',row?.claimant_name?'Claimed by '+row.claimant_name:'Claimed by moderator'],['finished','Marked complete'],['confirmed','Confirmed by requester']];
  el('history').replaceChildren(...events.filter(([k])=>row?.[k]).map(([k,label])=>item('li',new Date(row[k]).toLocaleTimeString('en-US')+' · '+label)));
  el('health').textContent=data.live?(data.group?'Group '+data.group+' · ':'')+'Incoming messages: '+data.health.receive+' · Delivery: '+data.health.send:'In practice mode, you can confirm a resolution as the requester.';
  updateGlass();
}
async function refresh(){
  const res=deviceApp && !deviceSession ? {status:401} : await api('state');if(res.status===401){
    if (deviceApp) rememberDevice(null);
    snapshot=null; selected=null; el('main').hidden=true; el('signin').hidden=false;
    el('mode').textContent='Moderator access'; updateGlass(); return;
  }
  if(!res.ok)throw Error('Could not load the queue');
  el('main').hidden=false; el('signin').hidden=true;
  const previous=snapshot;
  snapshot=await res.json();
  if (current()?.status==='done' && previous) {
    const next=snapshot.queue.find(r=>r.status==='open' && !previous.queue.some(old=>old.id===r.id));
    if(next)selected=next.id;
  }
  if(!current())selected=snapshot.queue.findLast(r=>r.status==='open')?.id ?? snapshot.queue[0]?.id;
  paint();
}
async function send(path){
  if(busy)return;busy=true;el('act').disabled=true;
  try {const res=await api(path,{method:'POST',headers:{'X-ClosedLoop':'1'}});
    if(!res.ok)throw Error((await res.json()).error);
    if(path==='sample')selected=null;
    el('error').textContent='';
  }catch(e){el('error').textContent=e.message;}
  finally{busy=false;await refresh().catch(e=>el('error').textContent=e.message);}
}
function stepCard(direction){
  const rows=snapshot.queue, index=rows.findIndex(r=>r.id===selected);
  selected=rows[Math.max(0,Math.min(rows.length-1,index+direction))]?.id;paint();
}
el('prev-card').onclick=()=>stepCard(-1);
el('next-card').onclick=()=>stepCard(1);
el('act').onclick=()=>{const row=current();if(buttons[row?.status])send(row.id+'/'+buttons[row.status][0]);};
el('confirm').onclick=()=>send(selected+'/confirm');
el('change-group').onclick=()=>{
  rememberDevice(null);
  location.reload();
};
el('sample').onclick=()=>send('sample');
async function updateGlass(){
  if(!bridge || updating)return;
  const row=current(), content=voiceHint || glassContent(row);
  if(content===lastGlass)return;
  updating=true;
  try {if(!await bridge.textContainerUpgrade({containerID:1,containerName:'request',content}))throw Error();
    lastGlass=content;glassId=row?.id;glassStatus=row?.status;
  }catch{el('device').textContent='G2 update failed';}finally{updating=false;}
}
function hint(text){
  voiceHint=text;updateGlass();
}
function startVoice(){
  const row=current();
  if(!deviceApp || !row || !buttons[row.status] || !snapshot.voiceEnabled || busy || recording || processingVoice || updating || glassId!==row.id || glassStatus!==row.status)return;
  const capture={id:row.id,status:row.status,session:deviceSession,chunks:[],size:0};
  recording=capture;
  hint('Listening… Release to send');
  capture.open=bridge.audioControl(true).catch(()=>false);
  capture.timer=setTimeout(()=>stopVoice(capture),8000);
  capture.open.then(ok=>{if(!ok && recording===capture)stopVoice(capture);});
}
async function stopVoice(capture){
  if(recording!==capture)return;
  recording=null;processingVoice=true;clearTimeout(capture.timer);
  let notice='';
  try {
    const opened=await capture.open;
    await bridge.audioControl(false);
    if(capture.cancelled)return;
    if(!opened || capture.size<6400)throw Error('No audio. Hold and speak again.');
    hint('Checking command…');
    let binary='';
    for(const chunk of capture.chunks)for(const byte of chunk)binary+=String.fromCharCode(byte);
    const res=await api('voice',{method:'POST',headers:{'Content-Type':'application/json','X-ClosedLoop':'1'},body:JSON.stringify({pcm:btoa(binary)})});
    if(!res.ok)throw Error('Voice service unavailable');
    const {action}=await res.json();
    const row=current();
    if(!row || row.id!==capture.id || row.status!==capture.status || deviceSession!==capture.session || busy)throw Error('Ticket changed. Try again.');
    if(!action || buttons[row.status]?.[0]!==action)throw Error('Command did not match this ticket');
    await send(row.id+'/'+action);
  }catch(e){notice=e.message;}
  finally{
    processingVoice=false;suppressTapUntil=Date.now()+450;hint(notice);
    if(notice)setTimeout(()=>{if(voiceHint===notice)hint('');},1800);
  }
}
async function connect(){
  const {waitForEvenAppBridge,OsEventTypeList:E}=await import('./vendor/even.js');
  const b=await waitForEvenAppBridge();
  const result=await b.createStartUpPageContainer({containerTotalNum:1,textObject:[{containerID:1,containerName:'request',xPosition:8,yPosition:8,width:560,height:266,isEventCapture:1,content:'ClosedLoop'}]});
  if(result!==0)throw Error();
  bridge=b;el('device').textContent='G2 connected';updateGlass();
  let lastTap=0;
  b.onEvenHubEvent(event=>{
    if(event.audioEvent){
      const chunk=event.audioEvent.audioPcm;
      if(recording && chunk?.length && recording.size+chunk.length<=256000){
        recording.chunks.push(Uint8Array.from(chunk)); recording.size+=chunk.length;
      }
      return;
    }
    const input=event.textEvent || event.sysEvent;if(!input || !snapshot)return;
    const type=input.eventType ?? E.CLICK_EVENT;
    if(type===E.FOREGROUND_EXIT_EVENT || type===E.SYSTEM_EXIT_EVENT){
      if(recording){recording.cancelled=true;stopVoice(recording);}
      return;
    }
    if(type===E.LONG_PRESS_EVENT){
      startVoice();return;
    }
    if(type===E.LONG_PRESS_RELEASE_EVENT){
      if(recording) stopVoice(recording);return;
    }
    if(recording || processingVoice || Date.now()<suppressTapUntil)return;
    if(type===E.SCROLL_BOTTOM_EVENT || type===E.SCROLL_TOP_EVENT){
      stepCard(type===E.SCROLL_BOTTOM_EVENT?1:-1);
    }else if(type===E.CLICK_EVENT && Date.now()-lastTap>800 && !updating && glassId===selected && glassStatus===current()?.status){
      lastTap=Date.now();el('act').onclick();
    }
  });
}
async function poll(){try{await refresh();}catch{el('error').textContent='Server is offline.';}setTimeout(poll,snapshot?.live ? 10000 : 5000);}
async function start(){
  const token=new URLSearchParams(location.hash.slice(1)).get('login');
  if(token && !deviceApp){
    history.replaceState(null,'',location.pathname+location.search);
    try {
      const res=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json','X-ClosedLoop':'1'},body:JSON.stringify({token})});
      if(!res.ok)throw Error();
    }catch{el('login-error').textContent='Sign-in failed. Open the bot for a fresh link.';}
  }
  poll();
}
if(deviceApp) el('pair-form').onsubmit=async event=>{
  event.preventDefault();
  const input=el('pair-code');
  try {
    const response=await api('pair',{method:'POST',headers:{'Content-Type':'application/json','X-ClosedLoop':'1'},body:JSON.stringify({code:input.value.trim()})});
    const result=await response.json();
    if(!response.ok) throw Error(result.error || 'Pairing failed.');
    rememberDevice(result.token);
    input.value='';el('login-error').textContent='';await refresh();
  } catch(error){el('login-error').textContent=error.message;}
};
start();connect().catch(()=>el('device').textContent='G2 preview');

