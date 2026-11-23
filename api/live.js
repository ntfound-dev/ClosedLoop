import {archive} from '../live/archive.js';
import {deliver} from '../live/delivery.js';
import {cfg,origin,equal,sign,telegramCall,ticketToken,validToken} from '../live/config.js';
import {incoming} from '../telegram.js';

export async function webhook(update, {archive,deliver,telegramCall}) {
  const msg = update?.message;
  if (msg?.chat?.type==='private' && String(msg.from?.id)===cfg.modId &&
      String(msg.chat.id)===cfg.modId && /^\/start(?: moderator)?$/.test(msg.text || '')) {
    const login = ticketToken('login',5*60_000);
    await telegramCall('sendMessage',{chat_id:cfg.modId,text:'Open your moderator inbox within five minutes. Keep this link private.',
      reply_markup:{inline_keyboard:[[{text:'Open moderator inbox',url:origin+'/#login='+login}]]}});
    return;
  }
  if (msg && String(msg.chat.id)===cfg.chat) {
    const ticket=await archive(cfg.chat,store=>{
      incoming(store,msg,cfg);
      return store.db.prepare('SELECT id,status FROM tasks WHERE source=?').get(msg.message_id);
    });
    if (ticket) console.info('Group request persisted',ticket.id,ticket.status);
  }
  const cb=update?.callback_query;
  if (cb && String(cb.message?.chat?.id)===cfg.chat) {
    const match=/^cloud:(\d+)$/.exec(cb.data || '');
    const ok=match && await archive(cfg.chat,store=>store.move(Number(match[1]),'confirm',String(cb.from.id)));
    await telegramCall('answerCallbackQuery',{callback_query_id:cb.id,text:ok?'Thank you!':'Only the requester can confirm a pending resolution.'}).catch(()=>{});
  }
  await deliver();
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const route = req.query?.route;
  const path = typeof route === 'string' ? '/api/'+route : new URL(req.url,origin).pathname;
  const json=(code,body)=>res.status(code).json(body);
  try {
    if (path==='/api/webhook' && req.method==='POST') {
      if (!equal(req.headers['x-telegram-bot-api-secret-token'],sign('telegram-webhook'))) return json(403,{error:'Forbidden'});
      await webhook(req.body,{archive,deliver,telegramCall});
      return json(200,{ok:true});
    }
    if (req.method==='POST' && (req.headers['x-closedloop']!=='1' || req.headers.origin!==origin))
      return json(403,{error:'Forbidden'});
    if (path==='/api/login' && req.method==='POST') {
      if (!validToken('login',req.body?.token)) return json(401,{error:'Request a fresh sign-in link.'});
      res.setHeader('Set-Cookie','__Host-closedloop='+ticketToken('session',8*3600_000)+'; Max-Age=28800; Path=/; HttpOnly; Secure; SameSite=Strict');
      return json(200,{ok:true});
    }
    const session=/(?:^|;\s*)__Host-closedloop=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    if (!validToken('session',session)) return json(401,{error:'Moderator sign-in required.'});
    if (path==='/api/state' && req.method==='GET') {
      const state=await archive(cfg.chat,({db})=>({
        queue:db.prepare('SELECT id,name,body,link,status,owner,created,taken,finished,confirmed FROM tasks ORDER BY id DESC').all(),
        pending:db.prepare('SELECT count(*) AS n FROM outbox').get().n
      }));
      if (state.pending) await deliver();
      return json(200,{live:true,moderator:cfg.modName,queue:state.queue,
        health:{receive:'Webhook',send:state.pending?'Processing':'Ready'}});
    }
    const action=/^\/api\/(\d+)\/(take|finish)$/.exec(path);
    if (!action || req.method!=='POST') return json(404,{error:'Action unavailable'});
    const ok=await archive(cfg.chat,store=>store.move(Number(action[1]),action[2],cfg.modId));
    if (!ok) return json(409,{error:'Status changed. Refresh the card.'});
    await deliver();
    return json(200,{ok:true});
  } catch (error) {
    console.error('ClosedLoop request failed',error.name, String(error.message).replaceAll(cfg.token || 'unused','[redacted]').slice(0,180));
    return json(503,{error:'Service temporarily unavailable. Refresh to check the ticket.'});
  }
}
