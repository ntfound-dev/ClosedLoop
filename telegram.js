export function replyParams(task,stage,config,prefix='ok:') {
    const text = {open:task.name+' needs help. Group admins: who can take this?',taken:config.modName+' is handling this request.',waiting:task.name+', did you get the help you needed?',done:'Resolved · '+task.name+' confirmed they got help.'}[stage];
    const params = {chat_id:config.chat,reply_parameters:{message_id:task.source,allow_sending_without_reply:true},text:'#'+task.id+' · '+text};
    if (stage === 'waiting') params.reply_markup={inline_keyboard:[[{text:'Yes, I got help',callback_data:prefix+task.id}]]};
    return params;
}

// Keep the Telegram message reference and the outbox acknowledgement in the same archive write.
export function pendingCard(db) {
  const event=db.prepare('SELECT task FROM outbox ORDER BY id LIMIT 1').get();
  if (!event) return;
  const task=db.prepare('SELECT tasks.*,card.message_id,card.claimant_name FROM tasks LEFT JOIN ticket_cards AS card ON card.task=tasks.id WHERE tasks.id=?').get(event.task);
  const through=db.prepare('SELECT max(id) AS id FROM outbox WHERE task=?').get(event.task).id;
  return {task,through};
}

export function acknowledgeCard(db,{task,through},messageId) {
  db.prepare('INSERT INTO ticket_cards(task,message_id) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET message_id=excluded.message_id').run(task.id,messageId);
  db.prepare('DELETE FROM outbox WHERE task=? AND id<=?').run(task.id,through);
}

export async function syncCard(call,params,messageId) {
  if (messageId) {
    try {
      await call('editMessageText',{chat_id:params.chat_id,message_id:messageId,text:params.text,
        reply_markup:params.reply_markup || {inline_keyboard:[]}});
      return messageId;
    } catch (error) {
      if (error.telegramCode!==400) throw error;
      const description=error.telegramDescription || '';
      if (/message is not modified/i.test(description)) return messageId;
      if (!/message to edit not found/i.test(description)) throw error;
    }
  }
  const message=await call('sendMessage',params);
  if (!Number.isSafeInteger(message?.message_id) || message.message_id<=0) throw Error('Missing Telegram message ID');
  return message.message_id;
}

export function incoming(store, message, config) {
  if (String(message?.chat?.id) !== config.chat || !['group','supergroup'].includes(message.chat.type)) return;
  const command = (message.text || '').match(/^\/(req|minta|tag|tandai)(?:@(\w+))?(?:\s+([\s\S]+))?$/i);
  if (command?.[2] && command[2].toLowerCase() !== config.bot.toLowerCase()) return;
  let original = message;
  let body = command?.[3]?.trim();
  if (['tag','tandai'].includes(command?.[1].toLowerCase())) {
    original = message.reply_to_message;
    if (!message.from?.id || message.sender_chat || (message.from.id !== original?.from?.id && String(message.from.id) !== config.modId)) return;
    body = original?.text;
  } else if (!command) {
    if (message.reply_to_message?.from?.username !== config.bot || !message.text?.trim().endsWith('?')) return;
    body = message.text;
  }
  if (!body || !original?.from || original.from.is_bot || original.sender_chat) return;
  const source = original.message_id;
  const slug = message.chat.username || (config.chat.startsWith('-100') ? 'c/'+config.chat.slice(4) : '');
  return store.add({source,requester:String(original.from.id),name:original.from.first_name,body,
    link:slug ? 'https://t.me/'+slug+'/'+source : null},config.metered);
}

export function telegram(store, config) {
  const {db} = store;
  async function call(method, params) {
    const res = await fetch('https://api.telegram.org/bot'+config.token+'/'+method,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(32000)});
    const data = await res.json();
    if (!data.ok) throw Object.assign(Error(method+' '+data.error_code+' '+data.description),{telegramCode:data.error_code,telegramDescription:data.description});
    return data.result;
  }
  async function drain() {
    const job = pendingCard(db);
    if (!job) return false;
    const params = replyParams(job.task,job.task.status,config);
    const messageId = await syncCard(call,params,job.task.message_id);
    db.exec('BEGIN IMMEDIATE');
    try {
      acknowledgeCard(db,job,messageId);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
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

