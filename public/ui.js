const el=id=>document.getElementById(id);
const deviceApp=document.documentElement.hasAttribute('data-even');
if(deviceApp)el('page-title').textContent='ClosedLoop G2';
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
  if (!deviceApp) {
    const headers={...options.headers};
    if(options.method==='POST' && snapshot?.group)headers['X-Group']=snapshot.group;
    return fetch('/api/'+path,{...options,headers});
  }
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
function micCue(row,enabled,readyLabel){
  if(!enabled)return 'MIC unavailable';
  return row?'MIC · '+readyLabel:'MIC standby';
}
function glassContent(row){
  const mic=micCue(row,snapshot?.voiceEnabled,'Hold to speak');
  return row?'#'+row.id+'  '+row.name.slice(0,22)+'\n'+row.body.slice(0,105)+'\n'+names[row.status]+' · '+mic+'\n'+(buttons[row.status]?.[1] || (row.status==='done'?'Swipe for another card':'Waiting for requester')):'ClosedLoop\nNo requests yet\n'+mic;
}
let micSession=null;
async function listMicrophones(session){
  const devices=await navigator.mediaDevices.enumerateDevices();
  if(micSession!==session)return;
  const inputs=devices.filter(d=>d.kind==='audioinput' && d.deviceId && d.deviceId!=='default' && d.deviceId!=='communications');
  const picker=el('mic-input'), selected=picker.value;
  picker.replaceChildren(new Option('System default',''),...inputs.map((d,i)=>new Option(d.label || 'Microphone '+(i+1),d.deviceId)));
  if(inputs.some(d=>d.deviceId===selected))picker.value=selected;
  el('mic-input-choice').hidden=inputs.length<2;
}
function watchInput(stream){
  const Audio=window.AudioContext || window.webkitAudioContext;
  if(!Audio)return;
  const context=new Audio();
  const source=context.createMediaStreamSource(stream), analyser=context.createAnalyser();
  analyser.fftSize=1024;
  source.connect(analyser);
  const samples=new Float32Array(analyser.fftSize), level=el('mic-meter');
  let observed=0, peak=0;
  const tick=setInterval(()=>{
    if(context.state!=='running')return;
    analyser.getFloatTimeDomainData(samples);
    let sum=0;
    for(const sample of samples)sum+=sample*sample;
    const rms=Math.sqrt(sum/samples.length);
    peak=Math.max(peak,rms);observed++;
    level.value=Math.min(1,Math.log1p(100*rms)/Math.log(16));
  },65);
  context.resume().catch(()=>{});
  el('mic-level').hidden=false;
  return {
    silent:()=>observed>=6 && peak<0.00008,
    close(){clearInterval(tick);source.disconnect();analyser.disconnect();context.close().catch(()=>{});el('mic-level').hidden=true;level.value=0;}
  };
}

function previewMic(){
  const cue=deviceApp
    ? micCue(current(),snapshot?.voiceEnabled,'Hold to speak')
    : micSession?.phase || micCue(current(),snapshot?.voiceEnabled && navigator.mediaDevices?.getUserMedia && window.MediaRecorder,'Ready');
  el('glass-mic').textContent=cue;
}
function browserControls(data,row){
  const result=el('voice-result');
  const ticketKey=JSON.stringify([data.group,row?.id,row?.status]);
  if(result.dataset.ticket!==ticketKey){
    result.textContent='';
    result.dataset.ticket=ticketKey;
  }
  const mic=el('mic'), help=el('voice-help');
  mic.hidden=!data.live;
  if(mic.hidden)return;
  const supported=!!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  mic.disabled=!!micSession && micSession.recorder?.state!=='recording' || !micSession && (!row || !supported || !data.voiceEnabled || busy);
  if(!micSession) {
    el('mic-label').textContent='Use microphone'; mic.removeAttribute('data-recording');
    help.textContent=!row?'Select a request to use voice.':!data.voiceEnabled?'Voice service is not configured.':!supported?'Open in a browser with microphone support.':row.status==='open'?'Say “I’ll handle this”.':row.status==='taken'?'Say “Mark complete”.':'Try “Next ticket” or “Ticket status”.';
  }
  el('web-groups').hidden=!data.adminId;
  if(!data.adminId)return;
  const key='closedloop-groups-'+data.adminId;
  let groups=[data.group], titles={};
  try{
    titles=JSON.parse(localStorage.getItem(key+'-titles') || '{}') || {};
    if(data.groupTitle)titles[data.group]=data.groupTitle;
    localStorage.setItem(key+'-titles',JSON.stringify(titles));
    const known=JSON.parse(localStorage.getItem(key)||'[]');
    groups=[...new Set([data.group,...known.filter(g=>typeof g==='string' && /^-\d+$/.test(g))])];
    localStorage.setItem(key,JSON.stringify(groups));
  }catch{}
  const picker=el('group-picker');
  const labels=groups.map(g=>g===data.group && data.groupTitle || titles[g] || 'Group '+g);
  const signature=JSON.stringify([groups,labels,data.group]);
  if(picker.dataset.groups!==signature){
    picker.replaceChildren(...groups.map((g,i)=>{
      const active=g===data.group;
      const b=item('button','');b.type='button';b.className='group-option';b.dataset.group=g;
      b.setAttribute('aria-pressed',String(active));
      const avatar=item('span',Array.from(labels[i].trim())[0]?.toUpperCase() || 'G');avatar.className='group-avatar';avatar.setAttribute('aria-hidden','true');
      const copy=item('span','');copy.className='group-option-copy';
      const name=item('strong',labels[i]);name.className='group-name';
      const subtitle=item('small',active?'Current workspace':'Switch workspace');subtitle.className='group-subtitle';
      copy.append(name,subtitle);
      const end=item('span',active?'Active':'›');end.className=active?'group-active':'group-arrow';end.setAttribute('aria-hidden','true');
      b.append(avatar,copy,end);
      b.onclick=()=>{if(!active)switchWorkspace(g);};
      return b;
    }));
    picker.dataset.groups=signature;
  }
  el('group-total').textContent=groups.length+' connected';
  for(const button of picker.querySelectorAll('button'))button.disabled=!!micSession || busy || switchingWorkspace;
  const people=[...new Set(data.queue.flatMap(r=>[r.name,r.claimant_name]).filter(Boolean))];
  el('group-people').textContent=people.length?people.join(', '):'No ticket participants yet.';
}
let switchingWorkspace=false;
async function switchWorkspace(group){
  if(switchingWorkspace || micSession || busy || group===snapshot?.group)return;
  const error=el('group-switch-error');error.hidden=true;error.textContent='';
  switchingWorkspace=true;
  el('group-picker').setAttribute('aria-busy','true');
  for(const button of el('group-picker').querySelectorAll('button'))button.disabled=true;
  const pending=Array.from(el('group-picker').querySelectorAll('button')).find(b=>b.dataset.group===group);
  if(pending)pending.querySelector('.group-subtitle').textContent='Connecting…';
  try{
    const res=await api('switch',{method:'POST',headers:{'Content-Type':'application/json','X-ClosedLoop':'1'},body:JSON.stringify({group})});
    if(!res.ok)throw Error('Could not switch groups. Open /inbox in that group.');
    location.reload();
  }catch(err){
    error.textContent=err.message;error.hidden=false;
    switchingWorkspace=false;el('group-picker').removeAttribute('aria-busy');
    delete el('group-picker').dataset.groups;if(snapshot)paint();
  }
}
function sameTicket(s){
  return !document.hidden && snapshot?.group===s.group && current()?.id===s.id && current()?.status===s.status;
}
el('mic').onclick=async()=>{
  if(micSession){micSession.stop?.();return;}
  const row=current();
  if(!row || !snapshot?.voiceEnabled || busy)return;
  const session={phase:'MIC · Opening…',group:snapshot.group,id:row.id,status:row.status};
  const result=el('voice-result');
  result.textContent='';
  result.removeAttribute('data-kind');
  micSession=session;paint();
  const help=el('voice-help');
  el('mic-label').textContent='Opening microphone…';
  help.textContent='Wait for “Listening” before speaking.';
  let stream,timer,tail,meter;
  const picker=el('mic-input');picker.disabled=true;
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:true,noiseSuppression:true,autoGainControl:true,...(picker.value?{deviceId:{ideal:picker.value}}:{})}});
    if(navigator.mediaDevices.enumerateDevices)listMicrophones(session).catch(()=>{});
    if(!sameTicket(session))throw Error('Ticket changed. Please try again.');
    const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
    if(!type)throw Error('Unsupported microphone format.');
    const recorder=new MediaRecorder(stream,{mimeType:type,audioBitsPerSecond:64000});
    session.recorder=recorder;
    const chunks=[];
    const audio=await new Promise((resolve,reject)=>{
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onerror=()=>reject(Error('Recording failed.'));
      recorder.onstop=()=>resolve(new Blob(chunks));
      session.stop=()=>{
        if(recorder.state!=='recording' || tail)return;
        el('mic').disabled=true;
        tail=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},200);
      };
      recorder.start();
      try{meter=watchInput(stream);}catch{/* The recorder also works without a level meter. */}
      el('mic-label').textContent='Stop and send';el('mic').dataset.recording='true';el('mic').disabled=false;
      session.phase='MIC · Listening';previewMic();
      help.textContent='Listening on '+(stream.getAudioTracks()[0]?.label || 'your microphone')+'.';
      timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},8000);
    });
    stream.getTracks().forEach(t=>t.stop());
    if(!sameTicket(session) || session.cancelled)throw Error('Recording cancelled.');
    if(meter?.silent())throw Error('No microphone signal. Check the selected input or unmute it.');
    meter?.close();meter=null;
    if(!audio.size || audio.size>520000)throw Error('Try a shorter command.');
    el('mic').removeAttribute('data-recording');
    el('mic-label').textContent='Checking…';
    session.phase='MIC · Checking…';previewMic();
    help.textContent='Checking command…';el('mic').disabled=true;
    const bytes=new Uint8Array(await audio.arrayBuffer());
    let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
    const res=await api('voice',{method:'POST',headers:{'Content-Type':'application/json','X-ClosedLoop':'1'},body:JSON.stringify({audio:btoa(binary),format:type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm'})});
    if(!res.ok)throw Error('Could not process voice command. Try again.');
    const {action,heard}=await res.json();
    if(!sameTicket(session) || session.cancelled || busy)throw Error('Ticket changed. Please try again.');
    const notice=await runVoiceCommand(row,action,heard);
    if(notice)result.textContent=notice;
  }catch(err){
    if(!sameTicket(session))return;
    result.dataset.kind='error';
    result.textContent=err.name==='NotFoundError'?'No microphone found. Use the ticket controls or open the inbox on your phone.':err.name==='NotAllowedError'?'Allow microphone access in browser settings.':err.message;}
  finally{clearTimeout(tail);clearTimeout(timer);meter?.close();picker.disabled=false;stream?.getTracks().forEach(t=>t.stop());micSession=null;if(snapshot)paint();}
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && micSession){micSession.cancelled=true;if(micSession.recorder?.state==='recording')micSession.recorder.stop();}
});
function paint(){
  const row=current(), data=snapshot;
  {
    previewMic();
    el('glass-sender').textContent=row?'#'+row.id+' · From '+row.name.slice(0,22):'ClosedLoop';
    el('glass-status').textContent=row?names[row.status]:'Standby';
    el('glass-status').dataset.status=row?.status || 'idle';
    el('voice-availability').textContent=data.voiceEnabled?'Available':'Unavailable';
    el('voice-availability').dataset.ready=String(!!data.voiceEnabled);
    el('glass-message').textContent=row?row.body.slice(0,105):'No requests yet';
    el('glass-next').textContent=row?(buttons[row.status]?.[1] || (row.status==='done'?'Swipe for another card':'Waiting for requester')):'';
    el('position').textContent=(data.queue.indexOf(row)+1)+' / '+data.queue.length;
    const panel=el('glass-preview'), key=row?row.id+'/'+row.status:'empty';
    if(panel.dataset.card!==key){
      panel.dataset.card=key;
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)el('glass-message').animate?.([{opacity:.35,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:160});
    }
    el('preview-nav').hidden=data.queue.length<2;
    const index=data.queue.indexOf(row);
    el('prev-card').disabled=index<=0;
    el('next-card').disabled=index>=data.queue.length-1;
  }
  if(!deviceApp)browserControls(data,row);
  if(deviceApp)el('voice-help').textContent=data.voiceEnabled?'Hold to speak in English. Say “Ticket status”.':'Voice unavailable. Use tap controls.';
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
    b.append(avatar,item('strong',r.body.slice(0,80)),item('span','#'+r.id+' · From '+r.name+(r.claimant_name?' · Handled by '+r.claimant_name:'')+' · '+names[r.status]));
    b.onclick=()=>{selected=r.id;el('tickets').open=false;el('activity').open=false;paint();};return b;
  }));
  if(!row) el('list').append(item('p',data.live?'Waiting for a /req request from the group.':'Add a sample request to start your queue.'));

  const action=buttons[row?.status];
  el('act').hidden=!action;el('act').disabled=busy;el('act').textContent=action?.[1] || '';
  el('confirm').hidden=data.live || row?.status!=='waiting';
  el('link').hidden=!row?.link;if(row?.link)el('link').href=row.link;
  const events=[
    ['created','Request received','Telegram request recorded'],
    ['taken','Claimed',row?.claimant_name?'By '+row.claimant_name:'By moderator'],
    ['finished','Marked complete','Confirmation requested'],
    ['confirmed','Resolved','Confirmed by requester']
  ];
  const recorded=events.filter(([key])=>row?.[key]);
  el('activity-summary').textContent=row?'Ticket #'+row.id+' · '+recorded.length+' recorded events':'';
  const timeline=recorded.map(([key,title,detail])=>{
    const li=item('li','');li.className='timeline-event';li.dataset.kind=key;
    const marker=item('span','✓');marker.className='timeline-marker';marker.setAttribute('aria-hidden','true');
    const content=item('div','');content.className='timeline-copy';
    content.append(item('strong',title),item('small',detail));
    const when=new Date(row[key]);const time=item('time','');time.className='timeline-time';
    if(!Number.isNaN(when.getTime())){
      time.dateTime=when.toISOString();
      time.textContent=when.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
      const day=item('small',when.toLocaleDateString('en-US',{month:'short',day:'numeric'}));time.append(day);
    }
    li.append(marker,content,time);return li;
  });
  if(row?.status==='waiting'){
    const li=item('li','');li.className='timeline-event timeline-pending';
    const marker=item('span','');marker.className='timeline-marker';marker.setAttribute('aria-hidden','true');
    const copy=item('div','');copy.className='timeline-copy';copy.append(item('strong','Awaiting confirmation'),item('small','Waiting for requester in Telegram'));
    li.append(marker,copy);timeline.push(li);
  }
  el('history').replaceChildren(...timeline);
  el('receive-row').hidden=el('delivery-row').hidden=!data.live;
  if(data.live){
    el('receive-state').textContent=data.health.receive==='Webhook'?'Via Telegram webhook':data.health.receive;
    el('delivery-state').textContent=data.health.send==='Processing'?'Updates pending':data.health.send==='Ready'?'No pending replies':data.health.send;
  }
  el('health').hidden=data.live;
  el('health').textContent=data.live?'':'Practice mode · You can confirm a resolution as the requester.';
  updateGlass();
}
async function refresh(expected){
  const res=deviceApp && !deviceSession ? {status:401} : await api('state');if(res.status===401){
    if (deviceApp) rememberDevice(null);
    else if(!expected && !location.hash.startsWith('#login=')){
      let group;
      try{group=localStorage.getItem('closedloop-last-group');}catch{}
      if(group && /^-[1-9]\d{0,15}$/.test(group)){
        showGroupRecovery(group);
        el('login-error').textContent='Sign in again to open your group inbox.';
      }
    }
    snapshot=null; selected=null; el('main').hidden=true; el('signin').hidden=false;
    el('mode').textContent='Moderator access'; updateGlass(); return;
  }
  if(!res.ok)throw Error('Could not load the queue');
  const next=await res.json();
  if(expected && (next.group!==expected.group || next.adminId!==expected.user))return false;
  el('main').hidden=false; el('signin').hidden=true;
  const previous=snapshot;
  snapshot=next;
  if(!deviceApp && next.adminId && next.group){
    try{localStorage.setItem('closedloop-last-group',next.group);}catch{}
  }
  snapshot.queue.sort((a,b)=>a.id-b.id);
  if (current()?.status==='done' && previous) {
    const next=snapshot.queue.find(r=>r.status==='taken' && previous.queue.some(old=>old.id===r.id && old.status==='waiting'))
      || snapshot.queue.find(r=>r.status==='open' && !previous.queue.some(old=>old.id===r.id));
    if(next && !micSession && !recording && !processingVoice)selected=next.id;
  }
  if(!current())selected=snapshot.queue.findLast(r=>r.status==='open')?.id ?? snapshot.queue.at(-1)?.id;
  paint();
  return true;
}
async function send(path,voice=false){
  if(busy)return;busy=true;el('act').disabled=true;
  try {const res=await api(path,{method:'POST',headers:{'X-ClosedLoop':'1'}});
    if(!res.ok)throw Error((await res.json()).error);
    if(path==='sample')selected=null;
    el('error').textContent='';
  }catch(e){if(voice)throw e;el('error').textContent=e.message;}
  finally{busy=false;await refresh().catch(e=>el('error').textContent=e.message);}
}
async function runVoiceCommand(row,action,heard){
  if(action==='status')return 'Ticket #'+row.id+' · '+names[row.status];
  if(action==='next' || action==='previous'){
    stepCard(action==='next'?1:-1);
    return current()?.id===row.id?(action==='next'?'Already at the newest ticket.':'Already at the oldest ticket.'):'Showing ticket #'+current().id+'.';
  }
  if(!action)throw Error(heard?'Heard “'+heard+'”. No action taken.':'Speech was unclear. Check the input level and try again.');
  if(action==='take' && row.status==='taken'){
    const handler=row.claimant_name || 'A moderator';
    return handler+' is already handling ticket #'+row.id+'. When the work is done, say “Mark complete”.';
  }
  if(buttons[row.status]?.[0]!==action)throw Error('Heard “'+(heard || action)+'”. Ticket #'+row.id+' is '+names[row.status]+'. Try “Ticket status”.');
  await send(row.id+'/'+action,true);
  return current()?.id===row.id?'Ticket #'+row.id+' · '+names[current().status]:'';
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
let glassPending=false;
async function updateGlass(){
  if(!bridge)return;
  if(updating){glassPending=true;return;}
  glassPending=false;
  const row=current(), content=voiceHint || glassContent(row);
  if(content===lastGlass)return;
  updating=true;
  try {if(!await bridge.textContainerUpgrade({containerID:1,containerName:'request',content}))throw Error();
    lastGlass=content;glassId=row?.id;glassStatus=row?.status;
  }catch{el('device').textContent='G2 update failed';}finally{updating=false;if(glassPending)updateGlass();}
}
function hint(text){
  voiceHint=text;updateGlass();
}
function startVoice(){
  const row=current();
  if(!deviceApp || !row || !snapshot.voiceEnabled || busy || recording || processingVoice || updating || glassId!==row.id || glassStatus!==row.status)return;
  const capture={id:row.id,status:row.status,session:deviceSession,chunks:[],size:0};
  recording=capture;
  hint('MIC · Opening…');
  capture.open=bridge.audioControl(true,'glasses').catch(()=>false);
  capture.timer=setTimeout(()=>stopVoice(capture),8000);
  capture.open.then(ok=>{
    if(recording!==capture)return;
    if(ok)hint('MIC · Listening\nRelease to send');else stopVoice(capture);
  });
}
async function stopVoice(capture){
  if(recording!==capture || capture.closing)return;
  capture.closing=true;processingVoice=true;clearTimeout(capture.timer);
  let notice='';
  try {
    const opened=await capture.open;
    await bridge.audioControl(false);
    recording=null;
    if(capture.cancelled)return;
    if(!opened || capture.size<6400)throw Error('No audio. Hold and speak again.');
    hint('MIC · Checking command…');
    let binary='';
    for(const chunk of capture.chunks)for(const byte of chunk)binary+=String.fromCharCode(byte);
    const res=await api('voice',{method:'POST',headers:{'Content-Type':'application/json','X-ClosedLoop':'1'},body:JSON.stringify({pcm:btoa(binary)})});
    if(!res.ok)throw Error('Voice service unavailable');
    const {action,heard}=await res.json();
    const row=current();
    if(!row || row.id!==capture.id || row.status!==capture.status || deviceSession!==capture.session || busy)throw Error('Ticket changed. Try again.');
    notice=await runVoiceCommand(row,action,heard);
  }catch(e){notice=e.message;}
  finally{
    recording=null;processingVoice=false;suppressTapUntil=Date.now()+450;hint(notice);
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
async function poll(){const warning='Could not refresh the inbox. Retrying…';try{await refresh();if(el('error').textContent===warning)el('error').textContent='';}catch{el('error').textContent=warning;}setTimeout(poll,snapshot?.live ? 10000 : 5000);}
function showGroupRecovery(group){
  el('welcome-title').textContent='Open your group inbox';
  el('welcome-setup').hidden=true;
  el('login-renew').href='https://t.me/ClosedLoopDemo_bot?start=inbox_'+group.slice(1);
  el('login-renew').hidden=false;
}
async function start(){
  const token=new URLSearchParams(location.hash.slice(1)).get('login');
  if(!token || deviceApp){poll();return;}
  const parts=/^(-[1-9]\d{0,15})\.([1-9]\d*)\.\d+\.[a-f0-9]{64}$/.exec(token);
  const expected=parts && {group:parts[1],user:parts[2]};
  const retry=el('login-retry'), renew=el('login-renew'), message=el('login-error');
  // Only this fixed Telegram destination uses the group hint. The API authenticates every request.
  el('signin').hidden=false;
  el('welcome-setup').hidden=true;
  el('welcome-title').textContent='Open your group inbox';
  el('mode').textContent='Moderator access';
  async function exchange(){
    retry.hidden=true;renew.hidden=true;
    message.textContent='Opening your inbox…';
    try{
      const res=await api('login',{method:'POST',headers:{'Content-Type':'application/json','X-ClosedLoop':'1'},body:JSON.stringify({token})});
      if(res.status>=500 || res.status===429)throw Error();
      if(res.ok || (res.status===401 && expected)){
        // A lost response or a reopened private link can arrive after the cookie was set.
        if(await refresh(expected)){
          history.replaceState(null,'',location.pathname+location.search);
          message.textContent='';el('welcome-setup').hidden=false;
          setTimeout(poll,10000);return;
        }
        if(res.ok){
          message.textContent='The browser did not retain the session. Open a new private inbox link in a browser that allows cookies.';
          if(expected)showGroupRecovery(expected.group);
          else el('welcome-setup').hidden=false;
          history.replaceState(null,'',location.pathname+location.search);return;
        }
      }
      const result=await res.json();
      message.textContent=result.error || 'Request a new link from your group.';
      if(expected)showGroupRecovery(expected.group);
      else el('welcome-setup').hidden=false;
      history.replaceState(null,'',location.pathname+location.search);
    }catch{
      message.textContent='The inbox could not be reached. Retry this link.';
      retry.hidden=false;
    }
  }
  retry.onclick=exchange;
  await exchange();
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
start();connect().catch(()=>el('device').textContent=deviceApp?'G2 unavailable':'Browser preview');

