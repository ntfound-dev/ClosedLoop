import test from 'node:test';
import assert from 'node:assert/strict';
import {cfg,origin,ticketToken,sessionIdentity} from '../live/config.js';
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
