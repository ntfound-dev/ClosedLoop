import {openStore} from './logic.js';
const SQL=await globalThis.initSqlJs();
const key='session-demo-v1';
const snapshot=sessionStorage.getItem(key);
const sql=new SQL.Database(snapshot?Uint8Array.from(atob(snapshot),c=>c.charCodeAt(0)):undefined);
function query(text,args){
 const s=sql.prepare(text);try{s.bind(args);const rows=[];while(s.step())rows.push(s.getAsObject());return rows;}finally{s.free();}
}
const db={exec:text=>sql.exec(text),prepare:text=>({
 all:(...args)=>query(text,args),get:(...args)=>query(text,args)[0],
 run:(...args)=>{sql.run(text,args);return {changes:sql.getRowsModified(),lastInsertRowid:sql.exec('SELECT last_insert_rowid()')[0].values[0][0]};}
})};
const store=openStore(db);
if (!snapshot) {
 const examples = [
  ['Theo', 'Could someone pin the workshop notes in the group?'],
  ['June', 'My RSVP still shows pending. Can you check the guest list?'],
  ['Nadia', 'The registration link has expired. Could you share a new one?']
 ];
 for (const [name, body] of examples) store.add({source:null, requester:'demo-user', name, body});
 store.move(1, 'take', 'demo-mod');
 store.move(1, 'finish', 'demo-mod');
 store.move(2, 'take', 'demo-mod');
}
async function dispatch(path){
 if(path==='state')return {live:false,health:null,moderator:'Moderator',queue:db.prepare('SELECT * FROM tasks ORDER BY id DESC').all()};
 if(path==='sample')store.add({source:null,requester:'demo-user',name:'Nadia',body:'The registration link has expired. Could you share a new one?'});
 else {const [id,action]=path.split('/');if(!store.move(Number(id),action,action==='confirm'?'demo-user':'demo-mod'))throw Error('Status changed');}
 db.exec('DELETE FROM outbox');return {ok:true};
}
const network=globalThis.fetch.bind(globalThis);
globalThis.fetch=async(url,options={})=>{
 if(typeof url!=='string'||!url.startsWith('/api/'))return network(url,options);
 try{
 const result=await dispatch(url.slice(5),JSON.parse(options.body||'{}'));
 if(options.method==='POST'){const bytes=sql.export();let data='';for(const byte of bytes)data+=String.fromCharCode(byte);sessionStorage.setItem(key,btoa(data));}
 return Response.json(result);
 }catch(e){return Response.json({error:e.message},{status:400});}
};
