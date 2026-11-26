import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../store.js';
import {cfg} from '../live/config.js';
import {webhook} from '../api/live.js';
import {replyParams} from '../telegram.js';

test('group request, repeated delivery, moderator completion and requester callback',async()=>{
  Object.assign(cfg,{chat:'-100123',modId:'7',bot:'ClosedLoopDemo_bot'});
  const store=openStore(':memory:');
  const io={archive:async(_,fn)=>fn(store),deliver:async()=>{},telegramCall:async()=>{}};
  const chat={type:'supergroup',id:-100123};
  const message={chat,message_id:123,from:{id:11,first_name:'Sam'},text:'/req@ClosedLoopDemo_bot Test link'};
  const status=()=>store.db.prepare('SELECT status FROM tasks WHERE id=1').get().status;
  const confirm=id=>webhook({callback_query:{from:{id},message:{chat},data:'cloud:1'}},io);
  try {
    await webhook({message},io);
    await webhook({message},io);
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM tasks').get().n,1);
    assert.equal(store.move(1,'take','7'),true);
    assert.equal(store.move(1,'finish','7'),true);
    const task=store.db.prepare('SELECT * FROM tasks').get();
    assert.equal(replyParams(task,'waiting',cfg,'cloud:').reply_markup.inline_keyboard[0][0].callback_data,'cloud:1');
    await confirm(7);
    assert.equal(status(),'waiting');
    await confirm(11);
    await confirm(11);
    assert.equal(status(),'done');
    assert.deepEqual(store.db.prepare('SELECT stage FROM outbox ORDER BY id').all().map(x=>x.stage),['open','taken','waiting','done']);
  } finally {store.db.close();}
});

test('independent public groups, admin handoff, revocation and scoped private login',async()=>{
  const {sessionIdentity}=await import('../live/config.js');
  Object.assign(cfg,{token:'test-only'});
  const stores=new Map(), calls=[], admins=new Set(['7','8']);
  const room=id=>({id,type:'group'});
  const person=id=>({id,first_name:'Tester'});
  const io={
    archive:async(id,fn)=>{
      if (!stores.has(id)) stores.set(id,openStore(':memory:'));
      return fn(stores.get(id));
    },
    deliver:async()=>{},
    telegramCall:async(method,params)=>{
      calls.push({method,params});
      if (method==='getChatAdministrators') return [...admins].map(id=>({status:'administrator',user:person(id)}));
    }
  };
  const msg=(id,from,text)=>webhook({message:{chat:room(id),message_id:10,from:person(from),text}},io);
  const click=(id,from,data)=>webhook({callback_query:{id:'click',from:person(from),message:{chat:room(id)},data}},io);
  const status=id=>stores.get(String(id)).db.prepare('SELECT status FROM tasks WHERE id=1').get().status;
  try {
    await msg(-101,7,'/start@ClosedLoopDemo_bot setup');
    assert.match(calls.at(-1).params.reply_markup.inline_keyboard[0][0].url,/inbox_101$/);
    for (const id of [-101,-102]) await msg(id,3,'/minta Help');
    await click(-101,3,'take:-101:1');
    await click(-102,7,'take:-101:1');
    assert.equal(status(-101),'open');
    assert.equal(status(-102),'open');
    await click(-101,7,'take:-101:1');
    assert.equal(status(-101),'taken');
    admins.delete('7');
    await click(-101,7,'finish:-101:1');
    assert.equal(status(-101),'taken');
    await click(-101,8,'finish:-101:1');
    await click(-101,8,'confirm:-101:1');
    assert.equal(status(-101),'waiting');
    await click(-101,3,'confirm:-101:1');
    assert.equal(status(-101),'done');
    assert.equal(status(-102),'open');
    const start=from=>webhook({message:{chat:{id:from,type:'private'},from:person(from),text:'/start inbox_101'}},io);
    await start(7);
    assert.doesNotMatch(calls.at(-1).params.reply_markup.inline_keyboard[0][0].url,/#login/);
    await start(8);
    const token=calls.at(-1).params.reply_markup.inline_keyboard[0][0].url.split('#login=')[1];
    assert.deepEqual(sessionIdentity('login',token),{chat:'-101',user:'8'});
    assert.equal(sessionIdentity('login',token.replace('-101','-102')),null);
    assert.equal(sessionIdentity('session',token),null);
  } finally {for (const s of stores.values()) s.db.close();}
});

test('anonymous request receives instructions in its original group',async()=>{
  const calls=[];
  const chat={type:'supergroup',id:-105};
  await webhook({message:{chat,sender_chat:chat,message_id:43,text:'/minta Broken link'}},{
    telegramCall:async(method,params)=>calls.push({method,params})
  });
  assert.equal(calls.length,1);
  assert.equal(calls[0].method,'sendMessage');
  assert.equal(calls[0].params.chat_id,'-105');
  assert.equal(calls[0].params.reply_parameters.message_id,43);
  assert.match(calls[0].params.text,/personal account/);
});

test('private list is scoped to its requester and still need help keeps the same paid request',async()=>{
  cfg.token='test-token';
  const s=openStore(':memory:'), calls=[];
  const chat={type:'group',id:-101};
  const io={archive:async(room,work)=>{assert.equal(room,'-101');return work(s);},deliver:async()=>{},telegramCall:async(m,p)=>{calls.push(p);}};
  const message=(room,user,text)=>webhook({message:{chat:room,from:{id:user},text}},io);
  const again=user=>webhook({callback_query:{id:'a',message:{chat},from:{id:user},data:'again:-101:1'}},io);
  try{
    s.add({source:3,requester:'11',name:'Wina',body:'Wristbands'},true);
    s.add({source:4,requester:'12',name:'Sam',body:'Other request'},true);
    s.move(1,'take','7','Alex');s.move(1,'finish','7');
    await again(12);
    assert.equal(s.db.prepare('SELECT status FROM tasks WHERE id=1').get().status,'waiting');
    await again(11);await again(11);
    assert.equal(s.db.prepare('SELECT status FROM tasks WHERE id=1').get().status,'taken');
    assert.equal(s.balance(),48);
    await message(chat,11,'/help');assert.match(calls.at(-1).text,/\/mine/);
    await message(chat,11,'/mine');
    const start='/start '+calls.at(-1).reply_markup.inline_keyboard[0][0].url.split('start=')[1];
    await message({id:12,type:'private'},12,start);assert.doesNotMatch(calls.at(-1).text,/Wristbands/);
    await message({id:11,type:'private'},11,start);
    assert.match(calls.at(-1).text,/In progress · Alex/);assert.doesNotMatch(calls.at(-1).text,/Other request/);
  }finally{s.db.close();}
});
