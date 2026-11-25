import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../store.js';
import {paymentUpdate} from '../live/billing.js';
import {cfg} from '../live/config.js';
test('group trial, duplicate intake, depletion and payment lifecycle',async()=>{
  cfg.token='fixture';
  const s=openStore(':memory:');
  const calls=[];
  const io={archive:async(chat,f)=>{assert.equal(chat,'-99');return f(s);},
    telegramCall:async(method,params)=>calls.push({method,params})};
  const privateMessage=fields=>({message:{chat:{type:'private',id:7},from:{id:7},...fields}});
  const request=id=>s.add({source:id,name:'A',requester:'1',body:'Help'},true);
  try {
    for(let i=1;i<=50;i++) request(i);
    assert.equal(request(1),'duplicate');
    assert.equal(request(51),'empty');
    assert.equal(s.balance(),0);
    const start=privateMessage({text:'/start credits_99'});
    await paymentUpdate(start,io,async()=>false);
    assert.equal(calls.at(-1).method,'sendMessage');
    await paymentUpdate(start,io,async()=>true);
    const invoice=calls.at(-1).params;
    const receipt={invoice_payload:invoice.payload,currency:'XTR',total_amount:50,telegram_payment_charge_id:'charge'};
    const query={pre_checkout_query:{id:'q',from:{id:7},...receipt}};
    await paymentUpdate(query,io,async()=>true);
    assert.equal(calls.at(-1).params.ok,true);
    await paymentUpdate({...query,pre_checkout_query:{...query.pre_checkout_query,total_amount:1}},io,async()=>true);
    assert.equal(calls.at(-1).params.ok,false);
    for(let i=0;i<2;i++) await paymentUpdate(privateMessage({successful_payment:receipt}),io,async()=>false);
    assert.equal(s.balance(),1000);
    request(51);
    assert.equal(s.balance(),999);
    await paymentUpdate(privateMessage({refunded_payment:receipt}),io,async()=>false);
    await paymentUpdate(privateMessage({successful_payment:receipt}),io,async()=>false);
    assert.equal(s.balance(),-1);
  } finally {s.db.close();}
});
