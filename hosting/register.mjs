import {cfg,origin,sign,telegramCall} from '../live/config.js';
import {archive} from '../live/archive.js';
import {randomUUID} from 'node:crypto';
import {del} from '@vercel/blob';

if (process.env.VERCEL_ENV === 'production') {
  if (!cfg.token || !process.env.BLOB_READ_WRITE_TOKEN)
    throw Error('Missing production configuration');
  const bot=await telegramCall('getMe');
  if (bot.username.toLowerCase()!==cfg.bot.toLowerCase()) throw Error('Unexpected bot identity');
  if (!bot.can_join_groups) throw Error('Enable group joining for this bot in BotFather');
  if (cfg.chat) {
    const oldTicket=await archive(cfg.chat,({db})=>db.prepare('SELECT status FROM tasks WHERE id=1').get());
    if (oldTicket) console.log('Original group ticket #1 readable:',oldTicket.status);
  }
  const probe = 'build-check-'+randomUUID();
  try {
    await archive(probe,store=>store.add({source:1,requester:'test',name:'Test',body:'Storage check'}));
    for (const [action,actor] of [['take','moderator'],['finish','moderator'],['confirm','test']]) {
      if (!await archive(probe,store=>store.move(1,action,actor))) throw Error('Lost storage transition: '+action);
    }
    const status=await archive(probe,({db})=>db.prepare('SELECT status FROM tasks WHERE id=1').get()?.status);
    if (status!=='done') throw Error('Storage readback failed');
    console.log('Private storage verified through all ticket transitions.');
  } finally {
    await del('groups/'+probe+'/tickets.sqlite');
  }
  const url=origin+'/api/webhook';
  await telegramCall('setWebhook',{url,secret_token:sign('telegram-webhook'),allowed_updates:['message','callback_query','pre_checkout_query'],drop_pending_updates:false});
  if ((await telegramCall('getWebhookInfo')).url!==url) throw Error('Webhook registration failed');
  console.log('Production webhook registered and verified.');
}
