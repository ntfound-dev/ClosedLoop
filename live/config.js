import { createHmac, timingSafeEqual } from 'node:crypto';
export const origin = 'https://closedloop-two.vercel.app';
export const cfg = {
  token:process.env.TELEGRAM_BOT_TOKEN?.trim(), chat:process.env.TELEGRAM_CHAT_ID?.trim(),
  modId:process.env.MODERATOR_ID?.trim(), modName:process.env.MODERATOR_NAME?.trim() || 'Moderator',
  bot:'ClosedLoopDemo_bot'
};
export function sign(value) {
  return createHmac('sha256', cfg.token).update(value).digest('hex');
}
export function equal(a,b) {
  const x = Buffer.from(a || ''), y = Buffer.from(b || '');
  return x.length === y.length && timingSafeEqual(x,y);
}
export async function telegramCall(method, params = {}) {
  const response = await fetch('https://api.telegram.org/bot'+cfg.token+'/'+method,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),
    signal:AbortSignal.timeout(8000)
  });
  const data = await response.json();
  if (!data.ok) throw Error('Telegram '+method+' returned '+data.error_code);
  return data.result;
}
export function ticketToken(kind, lifetime) {
  const exp = Date.now()+lifetime;
  return exp+'.'+sign([kind,cfg.modId,cfg.chat,exp].join('/'));
}
export function validToken(kind, token) {
  const [exp, mac, extra] = (token || '').split('.');
  return !extra && Number(exp)>Date.now() && equal(mac,sign([kind,cfg.modId,cfg.chat,exp].join('/')));
}
