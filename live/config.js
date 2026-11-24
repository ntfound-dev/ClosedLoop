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
  if (!data.ok) throw Object.assign(Error('Telegram '+method+' returned '+data.error_code),{telegramCode:data.error_code,telegramDescription:data.description});
  return data.result;
}

export function ticketToken(kind, lifetime, {chat,user}) {
  const claims = [chat,user,Date.now()+lifetime].join('.');
  return claims+'.'+sign(kind+'/'+claims);
}
export function sessionIdentity(kind, token) {
  if (typeof token!=='string') return null;
  const parsed=/^(-[1-9]\d*)\.([1-9]\d*)\.(\d+)\.([0-9a-f]{64})$/.exec(token);
  if (parsed) {
    const [,chat,user,exp,mac]=parsed;
    return Number(exp)>Date.now() && equal(mac,sign(kind+'/'+[chat,user,exp].join('.'))) ? {chat,user} : null;
  }
  // Existing signed links and cookies expire naturally and still require current admin rights.
  const legacy=/^(\d+)\.([0-9a-f]{64})$/.exec(token);
  if (legacy && cfg.chat && cfg.modId && Number(legacy[1])>Date.now() &&
      equal(legacy[2],sign([kind,cfg.modId,cfg.chat,legacy[1]].join('/'))))
    return {chat:cfg.chat,user:cfg.modId};
  return null;
}
