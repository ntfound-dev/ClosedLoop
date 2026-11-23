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
  const message={chat,message_id:123,from:{id:11,first_name:'Sam'},text:'/minta@ClosedLoopDemo_bot Test link'};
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
