import {randomUUID} from 'node:crypto';
import {replyParams} from '../telegram.js';
import {archive} from './archive.js';
import {cfg,telegramCall} from './config.js';

export async function deliver() {
  const lease = randomUUID();
  for (let i=0;i<5;i++) {
    const job = await archive(cfg.chat, ({db})=>{
      const event = db.prepare('SELECT * FROM outbox ORDER BY id LIMIT 1').get();
      if (!event) return;
      const lock = db.prepare('SELECT expiry FROM delivery WHERE slot=1').get();
      if (lock?.expiry>Date.now()) return;
      db.prepare('INSERT OR REPLACE INTO delivery VALUES(1,?,?)').run(lease,Date.now()+30000);
      const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(event.task);
      return {id:event.id, params:replyParams(task,event.stage,cfg,'cloud:')};
    });
    if (!job) return;
    let sent=false;
    try {
      await telegramCall('sendMessage',job.params);
      sent=true;
    } finally {
      await archive(cfg.chat,({db})=>{
        if (db.prepare('DELETE FROM delivery WHERE slot=1 AND lease=?').run(lease).changes && sent)
          db.prepare('DELETE FROM outbox WHERE id=?').run(job.id);
      });
    }
  }
}
