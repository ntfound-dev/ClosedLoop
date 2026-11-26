import {randomUUID} from 'node:crypto';
import {replyParams,pendingCard,syncCard,acknowledgeCard} from '../telegram.js';
import {archive} from './archive.js';
import {telegramCall} from './config.js';

export async function deliver(chat,{withArchive=archive,call=telegramCall}={}) {
  const lease=randomUUID();
  for (let i=0;i<5;i++) {
    const job=await withArchive(chat,({db})=>{
      const lock=db.prepare('SELECT expiry FROM delivery WHERE slot=1').get();
      if (lock?.expiry>Date.now()) return;
      const card=pendingCard(db);
      if (!card) return;
      db.prepare('INSERT OR REPLACE INTO delivery VALUES(1,?,?)').run(lease,Date.now()+30000);
      return card;
    });
    if (!job) return;
    let messageId;
    try {
      const {task}=job;
      const params=replyParams(task,task.status,{chat,modName:task.claimant_name || 'a group admin'},'confirm:'+chat+':');
      if(task.status==='waiting')params.reply_markup.inline_keyboard.push([{text:'Still need help',callback_data:'again:'+chat+':'+task.id}]);
      const actions={open:['I’ll handle this','take'],taken:['Ask for confirmation','finish']};
      const action=actions[task.status];
      if (action) params.reply_markup={inline_keyboard:[[{text:action[0],callback_data:action[1]+':'+chat+':'+task.id}]]};
      messageId=await syncCard(call,params,task.message_id);
    } finally {
      await withArchive(chat,({db})=>{
        const owned=db.prepare('DELETE FROM delivery WHERE slot=1 AND lease=?').run(lease).changes;
        if (owned && messageId) acknowledgeCard(db,job,messageId);
      });
    }
  }
}
