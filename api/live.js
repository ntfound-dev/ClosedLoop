import {recognizeCommand,wavFromPCM} from '../live/voice.js';
import {archive} from '../live/archive.js';
import {deliver} from '../live/delivery.js';
import {cfg,origin,equal,sign,telegramCall,ticketToken,sessionIdentity} from '../live/config.js';
import {groupAdmin,adminMove,webhook} from '../live/groups.js';
export {webhook};
const titles=new Map();
async function groupTitle(chat,call){
  const saved=titles.get(chat);
  if(saved && saved.expires>Date.now())return saved.title;
  let title=saved?.title || '';
  try {title=(await call('getChat',{chat_id:chat}))?.title || title;} catch { /* keep the inbox available during metadata failures */ }
  if(titles.size>=256)titles.delete(titles.keys().next().value);
  titles.set(chat,{title,expires:Date.now()+(title?300000:30000)});
  return title;
}

// Reuse the G2 redemption ledger so previously spent codes stay spent.
async function consumeGrant(archive,chat,token){
  const expiry=Number(token.split('.').at(-2));
  return archive(chat,({db})=>{
    db.exec('CREATE TABLE IF NOT EXISTS pairings(digest TEXT PRIMARY KEY, expiry INTEGER)');
    db.prepare('DELETE FROM pairings WHERE expiry<=?').run(Date.now());
    if(expiry<=Date.now())return false;
    return db.prepare('INSERT OR IGNORE INTO pairings VALUES(?,?)').run(sign(token),expiry).changes===1;
  });
}

export default function handler(req,res) {
  return serve(req,res,{archive,deliver,telegramCall});
}
export async function serve(req,res,{archive,deliver,telegramCall}) {
  res.setHeader('Cache-Control','private, no-store');
  const route = req.query?.route;
  let path = typeof route === 'string' ? '/api/'+route : new URL(req.url,origin).pathname;
  const device=path.startsWith('/api/g2/');
  if (device) {
    path=path.replace('/api/g2/','/api/');
    res.setHeader('Access-Control-Allow-Origin','*');
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, X-ClosedLoop');
    res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
    if (req.method==='OPTIONS') return res.status(204).end();
  }
  const json=(code,body)=>res.status(code).json(body);
  try {
    if (!device && path==='/api/webhook' && req.method==='POST') {
      if (!equal(req.headers['x-telegram-bot-api-secret-token'],sign('telegram-webhook'))) return json(403,{error:'Forbidden'});
      await webhook(req.body,{archive,deliver,telegramCall});
      return json(200,{ok:true});
    }
    if (req.method==='POST' && (req.headers['x-closedloop']!=='1' || (!device && req.headers.origin!==origin)))
      return json(403,{error:'Forbidden'});
    if (device && path==='/api/pair' && req.method==='POST') {
      const code=req.body?.code;
      const identity=sessionIdentity('g2-pair',code);
      if (!identity || !await groupAdmin(identity,telegramCall)) return json(401,{error:'Request a fresh pairing code.'});
      const used=await consumeGrant(archive,identity.chat,code);
      if (!used) return json(401,{error:'Pairing code already used.'});
      return json(200,{token:ticketToken('g2-session',8*3600_000,identity)});
    }
    if (!device && path==='/api/login' && req.method==='POST') {
      const identity=sessionIdentity('login',req.body?.token);
      if (!identity || !await groupAdmin(identity,telegramCall)) return json(401,{error:'Request a fresh sign-in link.'});
      if (!await consumeGrant(archive,identity.chat,req.body.token)) return json(401,{error:'Request a fresh sign-in link.'});
      res.setHeader('Set-Cookie','__Host-closedloop='+ticketToken('session',8*3600_000,identity)+'; Max-Age=28800; Path=/; HttpOnly; Secure; SameSite=Strict');
      return json(200,{ok:true});
    }
    const session=/(?:^|;\s*)__Host-closedloop=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    const identity=device ? sessionIdentity('g2-session',/^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1]) : sessionIdentity('session',session);
    const admin=identity && await groupAdmin(identity,telegramCall);
    if (!admin) return json(401,{error:'Moderator sign-in required.'});
    if (!device && req.method==='POST' && req.headers['x-group'] && req.headers['x-group']!==identity.chat)
      return json(409,{error:'Active group changed. Reload this page.'});
    if (!device && path==='/api/switch' && req.method==='POST') {
      const target={chat:req.body?.group,user:identity.user};
      if (typeof target.chat!=='string' || !/^-[1-9]\d{0,15}$/.test(target.chat) || !await groupAdmin(target,telegramCall))
        return json(403,{error:'Current admin access is required in that group.'});
      const expiry=Number(session.split('.').length===4?session.split('.')[2]:session.split('.')[0]);
      const remaining=expiry-Date.now();
      if (!(remaining>0)) return json(401,{error:'Sign in again.'});
      res.setHeader('Set-Cookie','__Host-closedloop='+ticketToken('session',remaining,target)+'; Max-Age='+Math.floor(remaining/1000)+'; Path=/; HttpOnly; Secure; SameSite=Strict');
      return json(200,{ok:true});
    }
    if (path==='/api/state' && req.method==='GET') {
      const state=await archive(identity.chat,({db})=>({
        queue:db.prepare('SELECT id,name,body,link,status,owner,created,taken,finished,confirmed,claimant_name FROM tasks LEFT JOIN ticket_cards ON ticket_cards.task=tasks.id ORDER BY id DESC').all(),
        pending:db.prepare('SELECT count(*) AS n FROM outbox').get().n
      }));
      if (state.pending) await deliver(identity.chat);
      return json(200,{live:true,voiceEnabled:!!process.env.GROQ_API_KEY,moderator:admin.first_name,adminId:identity.user,group:identity.chat,groupTitle:await groupTitle(identity.chat,telegramCall),queue:state.queue,
        health:{receive:'Webhook',send:state.pending?'Processing':'Ready'}});
    }
    if (!device && path==='/api/voice' && req.method==='POST') {
      const {audio,format,language}=req.body || {};
      if(language!=null && !['','en','id'].includes(language))return json(400,{error:'Unsupported spoken language.'});
      if (!['webm','m4a','ogg'].includes(format) || typeof audio!=='string' || !audio.length || audio.length>700000)
        return json(400,{error:'Invalid microphone recording.'});
      return json(200,await recognizeCommand(Buffer.from(audio,'base64'),'command.'+format,undefined,undefined,language));
    }
    if (device && path==='/api/voice' && req.method==='POST') {
      const encoded=req.body?.pcm;
      if (typeof encoded!=='string' || encoded.length>341336) return json(400,{error:'Invalid recording.'});
      const wav=wavFromPCM(Buffer.from(encoded,'base64'));
      if (!wav) return json(400,{error:'Hold to speak for up to eight seconds.'});
      return json(200,await recognizeCommand(wav,'command.wav'));
    }
    const action=/^\/api\/(\d+)\/(take|finish)$/.exec(path);
    if (!action || req.method!=='POST') return json(404,{error:'Action unavailable'});
    const ok=await archive(identity.chat,store=>adminMove(store,Number(action[1]),action[2],identity.user,admin.first_name));
    if (!ok) return json(409,{error:'Status changed. Refresh the card.'});
    await deliver(identity.chat);
    return json(200,{ok:true});
  } catch (error) {
    console.error('ClosedLoop request failed',error.name, String(error.message).replaceAll(cfg.token || 'unused','[redacted]').slice(0,180));
    return json(503,{error:'Service temporarily unavailable. Refresh to check the ticket.'});
  }
}
