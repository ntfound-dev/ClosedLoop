import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../store.js';
import {cfg,ticketToken} from '../live/config.js';
import {serve} from '../api/live.js';

test('G2 pairing is single-use, cookie-independent, group-bound and revocable',async()=>{
  cfg.token='test-token';
  const identity={user:'4',chat:'-123'};
  const store=openStore(':memory:');
  let admin=true;
  const io={archive:(chat,fn)=>{assert.equal(chat,identity.chat);return fn(store);},deliver:async()=>{},
    telegramCall:async()=>admin?[{status:'creator',user:{id:4,first_name:'Admin'}}]:[]};
  async function request(route,method,body,headers={}) {
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(value){this.value=value;},end(){}};
    await serve({url:'/api/'+route,method,body,headers:{origin:'null','x-closedloop':'1',...headers}},res,io);
    return res;
  }
  try {
    const code=ticketToken('g2-pair',300000,identity);
    const paired=await request('g2/pair','POST',{code});
    assert.equal(paired.code,200);
    assert.equal((await request('g2/pair','POST',{code})).code,401);
    const auth={authorization:'Bearer '+paired.value.token};
    const cookie={cookie:'__Host-closedloop='+ticketToken('session',300000,identity)};
    assert.equal((await request('g2/state','GET',null,cookie)).code,401);
    store.add({source:5,name:'User',requester:'12',body:'Check link'});
    assert.equal((await request('g2/state','GET',null,auth)).value.queue.length,1);
    for(const action of ['take','finish']) assert.equal((await request('g2/1/'+action,'POST',null,auth)).code,200);
    assert.equal((await request('g2/state','GET',null,auth)).value.queue[0].status,'waiting');
    admin=false;
    assert.equal((await request('g2/state','GET',null,auth)).code,401);
  } finally {store.db.close();}
});
