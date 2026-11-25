import {cfg,equal,sign} from './config.js';

const price=50;
const terms='50 Stars buys 1,000 shared group credits. Credits never expire. Each new request costs one credit. For payment help or a refund request, send /paysupport followed by your issue in this private chat. ClosedLoop handles purchase support.';

function payload(chat,user) {
  const value=['credits1',chat,user,price].join(':');
  return value+':'+sign(value).slice(0,32);
}
function groupFor(payment,user) {
  const chat=/^credits1:(-[1-9]\d{0,15}):/.exec(payment.invoice_payload || '')?.[1];
  if (chat && payment.currency==='XTR' && payment.total_amount===price &&
      equal(payment.invoice_payload,payload(chat,user))) return chat;
}
export async function paymentUpdate(update,{archive,telegramCall:call},isAdmin) {
  const q=update.pre_checkout_query;
  if (q) {
    const user=String(q.from.id), chat=groupFor(q,user);
    const ok=!!(chat && await isAdmin({chat,user},call));
    await call('answerPreCheckoutQuery',{pre_checkout_query_id:q.id,ok,...(ok?{}:{error_message:'Open /credits in a group you currently administer.'})});
    return true;
  }
  const msg=update.message;
  if (msg?.chat?.type!=='private') return false;
  const paid=msg.successful_payment || msg.refunded_payment;
  if (paid) {
    const user=String(msg.chat.id), chat=groupFor(paid,user);
    if (!chat || !paid.telegram_payment_charge_id) throw Error('Unrecognized payment receipt');
    await archive(chat,s=>s.recordPayment(paid.telegram_payment_charge_id,user,!!msg.refunded_payment));
    return true;
  }
  const user=String(msg.from.id), body=msg.text?.trim() || '';
  if (user===cfg.modId && body.startsWith('/payreply ')) {
    const reply=/^\/payreply ([1-9]\d{0,15}) ([\s\S]+)$/.exec(body);
    if (reply) await call('sendMessage',{chat_id:reply[1],text:'ClosedLoop payment support: '+reply[2].slice(0,3500)});
    return true;
  }
  if (user===cfg.modId && body.startsWith('/payrefund ')) {
    const refund=/^\/payrefund (-[1-9]\d{0,15}) (\S+)$/.exec(body);
    const receipt=refund && await archive(refund[1],s=>s.db.prepare('SELECT payer,refunded FROM credit_payments WHERE charge=?').get(refund[2]));
    if (receipt && !receipt.refunded) {
      await call('refundStarPayment',{user_id:Number(receipt.payer),telegram_payment_charge_id:refund[2]});
      await archive(refund[1],s=>s.recordPayment(refund[2],receipt.payer,true));
    }
    await call('sendMessage',{chat_id:user,text:receipt?'Refund recorded.':'Receipt not found.'});
    return true;
  }
  if (/^\/(?:terms|paysupport|support)(?:\s|$)/.test(body)) {
    const issue=body.replace(/^\/\w+\s*/,'').trim();
    if (issue && !body.startsWith('/terms')) {
      await call('sendMessage',{chat_id:cfg.modId,text:'ClosedLoop payment support from '+user+' (@'+(msg.from.username || 'no username')+'):\n'+issue.slice(0,3500)});
      await call('sendMessage',{chat_id:user,text:'Your message has been sent to the ClosedLoop operator.'});
    } else await call('sendMessage',{chat_id:user,text:terms});
    return true;
  }
  const match=/^\/start credits_([1-9]\d{0,15})$/.exec(body);
  if (!match) return false;
  const chat='-'+match[1];
  if (!await isAdmin({chat,user},call)) {
    await call('sendMessage',{chat_id:user,text:'Only a current group admin can buy group credits.'});
    return true;
  }
  await call('sendInvoice',{chat_id:user,title:'1,000 group request credits',description:'Group '+chat+': 1,000 non-expiring credits. One credit per new request. Pay to accept these terms. For help or refunds, message /paysupport to this bot.',
    payload:payload(chat,user),provider_token:'',currency:'XTR',prices:[{label:'1,000 requests',amount:price}],start_parameter:'credits_'+match[1]});
  return true;
}
export function creditLink(chat) {
  return {inline_keyboard:[[{text:'Buy 1,000 credits · 50 Stars',url:'https://t.me/'+cfg.bot+'?start=credits_'+chat.slice(1)}]]};
}
