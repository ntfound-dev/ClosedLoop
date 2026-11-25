import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {mkdirSync} from 'node:fs';
import {openStore} from './store.js';
import {telegram} from './telegram.js';
const env=process.env;
const cfg={chat:env.TELEGRAM_CHAT_ID,token:env.TELEGRAM_BOT_TOKEN,modId:env.MODERATOR_ID,modName:env.MODERATOR_NAME || 'Moderator'};
const live=[cfg.chat,cfg.token,cfg.modId].some(Boolean);
if(live && ![cfg.chat,cfg.token,cfg.modId].every(Boolean)) throw Error('Lengkapi konfigurasi Telegram di .env');
const data=env.DATA_DIR || 'data';
mkdirSync(data,{recursive:true,mode:0o700});
const store=openStore(data+'/'+(live?'telegram-'+cfg.chat:'practice')+'.sqlite');
const {db}=store;
const health=live?telegram(store,cfg):null;
const port=Number(env.PORT || 4173);
const assets=new Map([['/','index.html'],['/closedloop-logo.png','closedloop-logo.png'],['/ui.js','ui.js'],['/style.css','style.css'],['/vendor/even.js','vendor/even.js']]);
http.createServer(async(req,res)=>{
  function json(status,value){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));}
  try {
    const host=req.headers.host;
    if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)) return json(403,{error:'Unknown host'});
    const path=new URL(req.url,'http://'+host).pathname;
    if(req.method==='GET' && assets.has(path)){
      const file=assets.get(path);
      res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':'text/html; charset=utf-8');
      res.end(await readFile(new URL('./public/'+file,import.meta.url))); return;
    }
    if(req.method==='GET' && path==='/api/state'){
      return json(200,{live,moderator:cfg.modName,health,queue:db.prepare('SELECT id,name,body,link,status,created,taken,finished,confirmed,owner,claimant_name FROM tasks LEFT JOIN ticket_cards ON ticket_cards.task=tasks.id ORDER BY id DESC').all()});
    }
    if(req.method!=='POST' || req.headers['x-closedloop']!=='1' || (req.headers.origin && req.headers.origin!=='http://'+host)) return json(403,{error:'Access denied'});
    if(path==='/api/sample' && !live){
      store.add({source:null,requester:'demo-user',name:'Nadia',body:'The event registration link has expired. Could you share a new one?'});
    } else {
      const m=/^\/api\/(\d+)\/(take|finish|confirm)$/.exec(path);
      if(!m || (live && m[2]==='confirm')) return json(403,{error:'Action unavailable'});
      if(!store.move(Number(m[1]),m[2],m[2]==='confirm'?'demo-user':cfg.modId || 'demo-mod',cfg.modName)) return json(409,{error:'Status changed. Refresh the card.'});
    }
    if(!live) db.exec('DELETE FROM outbox');
    json(200,{ok:true});
  } catch(e) {console.error(e.message);json(500,{error:'Unable to process this request'});}
}).listen(port,'127.0.0.1',()=>console.log('ClosedLoop · http://127.0.0.1:'+port+' · '+(live?'Telegram':'Latihan')));
