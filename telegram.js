export function replyParams(task,stage,config,prefix='ok:') {
    const text = {open:'Request recorded.',taken:'Claimed by '+config.modName+'.',waiting:'Work marked complete. '+task.name+', has this been resolved?',done:'Resolution confirmed by '+task.name+'.'}[stage];
    const params = {chat_id:config.chat,reply_parameters:{message_id:task.source,allow_sending_without_reply:true},text:'#'+task.id+' · '+text};
    if (stage === 'waiting') params.reply_markup={inline_keyboard:[[{text:'Confirm resolution',callback_data:prefix+task.id}]]};
    return params;
}

export function incoming(store, message, config) {
  if (String(message?.chat?.id) !== config.chat || !['group','supergroup'].includes(message.chat.type)) return;
  const command = (message.text || '').match(/^\/(minta|tandai)(?:@(\w+))?(?:\s+([\s\S]+))?$/i);
  if (command?.[2] && command[2].toLowerCase() !== config.bot.toLowerCase()) return;
  let original = message;
  let body = command?.[3]?.trim();
  if (command?.[1].toLowerCase() === 'tandai') {
    if (String(message.from?.id) !== config.modId) return;
    original = message.reply_to_message;
    body = original?.text;
  } else if (!command) {
    if (message.reply_to_message?.from?.username !== config.bot || !message.text?.trim().endsWith('?')) return;
    body = message.text;
  }
  if (!body || !original?.from || original.from.is_bot || original.sender_chat) return;
  const source = original.message_id;
  const slug = message.chat.username || (config.chat.startsWith('-100') ? 'c/'+config.chat.slice(4) : '');
  store.add({source,requester:String(original.from.id),name:original.from.first_name,body,
    link:slug ? 'https://t.me/'+slug+'/'+source : null});
}

export function telegram(store, config) {
  const {db} = store;
  async function call(method, params) {
    const res = await fetch('https://api.telegram.org/bot'+config.token+'/'+method,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(32000)});
    const data = await res.json();
    if (!data.ok) throw Error(method+' '+data.error_code+' '+data.description);
    return data.result;
  }
  async function drain() {
    const event = db.prepare('SELECT * FROM outbox ORDER BY id LIMIT 1').get();
    if (!event) return false;
    const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(event.task);
    const params = replyParams(task,event.stage,config);
    await call('sendMessage',params);
    db.prepare('DELETE FROM outbox WHERE id=?').run(event.id);
    return true;
  }
  async function listen() {
    config.bot = (await call('getMe',{})).username;
    const offset = db.prepare('SELECT value FROM cursor').get().value;
    const updates = await call('getUpdates',{offset,timeout:8,allowed_updates:['message','callback_query']});
    for (const update of updates) {
      if (update.message) incoming(store,update.message,config);
      const cb = update.callback_query;
      if (cb && String(cb.message?.chat.id) === config.chat) {
        const match = /^ok:(\d+)$/.exec(cb.data || '');
        const ok = match && store.move(Number(match[1]),'confirm',String(cb.from.id));
        await call('answerCallbackQuery',{callback_query_id:cb.id,text:ok?'Thank you!':'Only the requester can confirm an active request.'}).catch(()=>{});
      }
      db.prepare('UPDATE cursor SET value=?').run(update.update_id+1);
    }
  }
  const health = {receive:'Connecting',send:'Ready'};
  async function loop(key,fn,delay) {
    for (;;) {
      try {const busy=await fn(); health[key]='Connected'; if(busy) continue;}
      catch(e) {health[key]='Failed · '+e.message.replaceAll(config.token,'[token]');}
      await new Promise(r=>setTimeout(r,delay));
    }
  }
  loop('receive',listen,1200); loop('send',drain,1800);
  return health;
}

