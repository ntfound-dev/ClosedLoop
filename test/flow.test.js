import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../store.js';
import {incoming} from '../telegram.js';
const cfg={chat:'-10077',bot:'LoopBot',modId:'90'};
const message={chat:{type:'supergroup',id:-10077},message_id:17,from:{id:20,first_name:'Nadia'},text:'/minta@LoopBot Link rusak?'};
test('Satu pesan, satu pemilik, hanya peminta dapat menuntaskan',()=>{
  const s=openStore(':memory:');
  incoming(s,message,cfg);incoming(s,message,cfg);
  assert.equal(s.db.prepare('SELECT count(*) n FROM tasks').get().n,1);
  assert.equal(s.db.prepare('SELECT link FROM tasks').get().link,'https://t.me/c/77/17');
  assert.equal(s.move(1,'confirm','20'),false);
  assert.equal(s.move(1,'take','90'),true);
  assert.equal(s.move(1,'take','91'),false);
  assert.equal(s.move(1,'finish','91'),false);
  assert.equal(s.move(1,'finish','90'),true);
  assert.equal(s.move(1,'confirm','90'),false);
  assert.equal(s.move(1,'confirm','20'),true);
  assert.equal(s.move(1,'confirm','20'),false);
  assert.deepEqual(s.db.prepare('SELECT stage FROM outbox ORDER BY id').all().map(r=>r.stage),['open','taken','waiting','done']);
});
test('Grup lain, perintah bot lain dan penandaan tanpa izin diabaikan',()=>{
 const s=openStore(':memory:');
 for(const overrides of [{chat:{id:-123,type:'group'}},{text:'/minta@AnotherBot Hai'},{text:'/tag',from:{id:30},reply_to_message:message}])incoming(s,{...message,...overrides},cfg);
 assert.equal(s.db.prepare('SELECT count(*) n FROM tasks').get().n,0);
 incoming(s,{...message,text:'/tandai',from:{id:90},reply_to_message:{...message,text:'Link acara?'}},cfg);
 assert.equal(s.db.prepare('SELECT requester FROM tasks').get().requester,'20');
});

test('members can tag their own text with either command',()=>{
  const s=openStore(':memory:');
  try{
    for(const text of ['/tag','/tandai'])incoming(s,{...message,text,reply_to_message:{...message,text:'Need wristbands'}},cfg);
    assert.deepEqual({...s.db.prepare('SELECT count(*) AS n,requester,body FROM tasks').get()},{n:1,requester:'20',body:'Need wristbands'});
  }finally{s.db.close();}
});
