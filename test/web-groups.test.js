import test from 'node:test';
import assert from 'node:assert/strict';
import {cfg,origin,ticketToken,sessionIdentity} from '../live/config.js';
import {openStore} from '../store.js';
import {serve} from '../api/live.js';

test('switch checks the target membership and rejects stale group actions',async()=>{
  cfg.token='test';
  const token=ticketToken('session',3600000,{chat:'-101',user:'7'});
  const io={telegramCall:async(_,p)=>['-101','-102'].includes(p.chat_id)?[{status:'administrator',user:{id:7}}]:[]};
  async function post(route,group,active='-101'){
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(){}};
    await serve({method:'POST',url:'/api/'+route,body:{group},headers:{origin,cookie:'__Host-closedloop='+token,'x-group':active,'x-closedloop':'1'}},res,io);
    return res;
  }
  assert.equal((await post('switch','-103')).code,403);
  assert.equal((await post('1/take',null,'-102')).code,409);
  const ok=await post('switch','-102');
  assert.equal(ok.code,200);
  assert.deepEqual(sessionIdentity('session',ok.headers['Set-Cookie'].split(';')[0].split('=')[1]),{chat:'-102',user:'7'});
});

test('web login grants can establish exactly one session',async()=>{
  cfg.token='test';
  const store=openStore(':memory:');
  const token=ticketToken('login',300000,{chat:'-101',user:'7'});
  const io={archive:async(chat,work)=>work(store),telegramCall:async()=>[{status:'creator',user:{id:7}}]};
  async function login(grant=token){
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(){}};
    await serve({method:'POST',url:'/api/login',body:{token:grant},headers:{origin,'x-closedloop':'1'}},res,io);
    return res;
  }
  try{
    const expired=ticketToken('login',-1000,{chat:'-101',user:'7'});
    assert.equal((await login(expired)).code,401);
    const unauthorized=ticketToken('login',300000,{chat:'-101',user:'8'});
    assert.equal((await login(unauthorized)).code,403);
    const first=await login();
    assert.equal(first.code,200);
    assert.ok(first.headers['Set-Cookie']);
    const second=await login();
    assert.equal(second.code,401);
    assert.equal(second.headers['Set-Cookie'],undefined);
  }finally{store.db.close();}
});
