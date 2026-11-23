import {cfg,origin,sign,telegramCall} from '../live/config.js';
if (process.env.VERCEL_ENV === 'production') {
  if (!cfg.chat || !cfg.modId || !cfg.token || !process.env.BLOB_READ_WRITE_TOKEN)
    throw Error('Missing production configuration');
  const bot=await telegramCall('getMe');
  if (bot.username.toLowerCase()!==cfg.bot.toLowerCase()) throw Error('Unexpected bot identity');
  const url=origin+'/api/webhook';
  await telegramCall('setWebhook',{url,secret_token:sign('telegram-webhook'),allowed_updates:['message','callback_query'],drop_pending_updates:false});
  if ((await telegramCall('getWebhookInfo')).url!==url) throw Error('Webhook registration failed');
  console.log('Production webhook registered and verified.');
}
