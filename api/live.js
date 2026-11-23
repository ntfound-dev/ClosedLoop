import {archive} from '../live/archive.js';
import {deliver} from '../live/delivery.js';
import {cfg,origin,equal,sign,telegramCall,ticketToken,sessionIdentity} from '../live/config.js';
import {groupAdmin,adminMove,webhook} from '../live/groups.js';
export {webhook};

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
      const identity=sessionIdentity('login',req.body?.token);
      if (!identity || !await groupAdmin(identity,telegramCall)) return json(401,{error:'Request a fresh sign-in link.'});
      res.setHeader('Set-Cookie','__Host-closedloop='+ticketToken('session',8*3600_000,identity)+'; Max-Age=28800; Path=/; HttpOnly; Secure; SameSite=Strict');
      return json(200,{ok:true});
    }
    const session=/(?:^|;\s*)__Host-closedloop=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    const identity=sessionIdentity('session',session);
    const admin=identity && await groupAdmin(identity,telegramCall);
    if (!admin) return json(401,{error:'Moderator sign-in required.'});
    if (path==='/api/state' && req.method==='GET') {
      const state=await archive(identity.chat,({db})=>({
        queue:db.prepare('SELECT id,name,body,link,status,owner,created,taken,finished,confirmed FROM tasks ORDER BY id DESC').all(),
        pending:db.prepare('SELECT count(*) AS n FROM outbox').get().n
      }));
      if (state.pending) await deliver(identity.chat);
      return json(200,{live:true,moderator:admin.first_name,group:identity.chat,queue:state.queue,
        health:{receive:'Webhook',send:state.pending?'Processing':'Ready'}});
    }
    const action=/^\/api\/(\d+)\/(take|finish)$/.exec(path);
    if (!action || req.method!=='POST') return json(404,{error:'Action unavailable'});
    const ok=await archive(identity.chat,store=>adminMove(store,Number(action[1]),action[2],identity.user));
    if (!ok) return json(409,{error:'Status changed. Refresh the card.'});
    await deliver(identity.chat);
    return json(200,{ok:true});
  } catch (error) {
    console.error('ClosedLoop request failed',error.name, String(error.message).replaceAll(cfg.token || 'unused','[redacted]').slice(0,180));
    return json(503,{error:'Service temporarily unavailable. Refresh to check the ticket.'});
  }
}
