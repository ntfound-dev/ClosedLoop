import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../store.js';
import {webhook} from '../live/groups.js';
import {deliver} from '../live/delivery.js';
import {syncCard} from '../telegram.js';

test('two accounts share one Telegram status message through all four stages',async()=>{
  const store=openStore(':memory:');
  const chat={id:-101,type:'supergroup'};
  const admin={id:7,first_name:'Alex'}, requester={id:11,first_name:'Wina'};
  const messages=[];
  const withArchive=async(_,work)=>work(store);
  const call=async(method,params)=>{
    if (method==='getChatAdministrators') return [{status:'administrator',user:admin}];
    if (method==='answerCallbackQuery') return true;
    messages.push({method,...params});
    return {message_id:88};
  };
  const io={archive:withArchive,telegramCall:call,deliver:id=>deliver(id,{withArchive,call})};
  const click=(from,action)=>webhook({callback_query:{id:'q',from,message:{chat,message_id:88},data:action+':-101:1'}},io);
  try {
    store.db.exec('CREATE TABLE delivery(slot INTEGER PRIMARY KEY,lease TEXT,expiry INTEGER)');
    await webhook({message:{chat,message_id:13,from:requester,text:'/req Wristbands at desk B'}},io);
    await click(requester,'take');
    await click(admin,'take');
    await click(admin,'take');
    await click(admin,'finish');
    await click(admin,'confirm');
    await click(requester,'confirm');
    assert.deepEqual(messages.map(m=>m.method),['sendMessage','editMessageText','editMessageText','editMessageText']);
    assert.deepEqual(messages.slice(1).map(m=>m.message_id),[88,88,88]);
    assert.deepEqual(messages.map(m=>m.reply_markup.inline_keyboard.flat().map(b=>b.text)),
      [['I’ll handle this'],['Ask for confirmation'],['Yes, I got help','Still need help'],[]]);
    assert.match(messages[1].text,/Alex is handling this request/);
    assert.match(messages[3].text,/Wina confirmed they got help/);
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM outbox').get().n,0);
  } finally {store.db.close();}
});

test('repeat edits acknowledge identical content and only a missing message is replaced',async()=>{
  const params={chat_id:'-101',text:'Resolved'};
  for (const [description,expected] of [['message is not modified',22],['message to edit not found',33],['chat not found',null]]) {
    const calls=[];
    const call=async(method)=>{
      calls.push(method);
      if (method==='editMessageText') throw Object.assign(Error('Bad Request'),{telegramCode:400,telegramDescription:description});
      return {message_id:33};
    };
    if (expected===null) await assert.rejects(syncCard(call,params,22));
    else assert.equal(await syncCard(call,params,22),expected);
    assert.equal(calls.includes('sendMessage'),expected===33);
  }
});
