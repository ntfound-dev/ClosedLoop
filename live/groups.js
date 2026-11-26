import {readVoiceNote} from './voice.js';
import {cfg,origin,ticketToken} from './config.js';
import {paymentUpdate,creditLink} from './billing.js';
import {incoming} from '../telegram.js';

const groupLink='https://t.me/'+cfg.bot+'?startgroup=setup';
const inboxLink=chat=>'https://t.me/'+cfg.bot+'?start=inbox_'+chat.slice(1);
const button=(text,url)=>({inline_keyboard:[[{text,url}]]});

export async function groupAdmin({chat,user},call) {
  // Uses the administrator list so installation needs no special moderation privileges.
  let admins;
  try { admins=await call('getChatAdministrators',{chat_id:chat}); }
  catch (error) {
    if (/returned (400|403)$/.test(error.message)) return null;
    throw error;
  }
  return admins.find(a=>String(a.user.id)===user && !a.user.is_bot &&
    ['creator','administrator'].includes(a.status))?.user || null;
}

export function adminMove(store,id,action,user,name) {
  if (action==='take') return store.move(id,action,user,name);
  if (action!=='finish') return false;
  // Any current admin can finish an open claim, including after the claimant leaves.
  const owner=store.db.prepare('SELECT owner FROM tasks WHERE id=? AND status=?').get(id,'taken')?.owner;
  return !!owner && store.move(id,'finish',owner);
}

export async function webhook(update,{archive,deliver,telegramCall:call,readNote=readVoiceNote}) {
  if (await paymentUpdate(update,{archive,telegramCall:call},groupAdmin)) return;
  const msg=update?.message, cb=update?.callback_query;
  const room=msg?.chat || cb?.message?.chat;
  if (!room) return;
  const chat=String(room.id), user=String((msg || cb).from?.id);
  const body=msg?.text?.trim() || '';
  if (room.type==='private') {
    if (chat!==user || !/^\/start(?:\s|$)/.test(body)) return;
    const id=/^\/start inbox_([1-9]\d{0,15})$/.exec(body)?.[1];
    const target=id ? '-'+id : user===cfg.modId ? cfg.chat : null;
    if (target && await groupAdmin({chat:target,user},call)) {
      const login=ticketToken('login',300000,{chat:target,user});
      const keyboard=button('Open group inbox',origin+'/#login='+login);
      keyboard.inline_keyboard.push([{text:'Copy G2 pairing code',copy_text:{text:ticketToken('g2-pair',300000,{chat:target,user})}}]);
      await call('sendMessage',{chat_id:user,text:'Open your inbox, or copy the private pairing code into ClosedLoop in the Even app. Both expire in five minutes.',reply_markup:keyboard});
    } else {
      await call('sendMessage',{chat_id:user,text:target?'Only a current admin of this group can open its inbox.':'Add ClosedLoop to a group, or send /inbox in a group where it is installed.',
        reply_markup:button('Add ClosedLoop to Telegram',groupLink)});
    }
    return;
  }
  if (!['group','supergroup'].includes(room.type) || !/^-[1-9]\d*$/.test(chat)) return;
  const cmd=/^\/(\w+)(?:@(\w+))?(?:\s|$)/i.exec(body);
  if (cmd?.[2] && cmd[2].toLowerCase()!==cfg.bot.toLowerCase()) return;
  const verb=cmd?.[1]?.toLowerCase();
  if (verb==='credits') {
    const n=await archive(chat,s=>s.balance());
    await call('sendMessage',{chat_id:chat,text:'Group balance: '+Math.max(0,n)+' request credits. One credit per new request. Only admins can buy credits.',reply_markup:creditLink(chat)});
    return;
  }
  if (verb==='start' || verb==='inbox') {
    await call('sendMessage',{chat_id:chat,text:'Send /req@'+cfg.bot+' followed by what you need. Reply /tag to your own text or voice note to make it a request. A group admin can tap “I’ll handle this” here or on Even G2. When help arrives, the person who asked confirms. Use /credits to see the group balance.',
      reply_markup:button('Open group inbox',inboxLink(chat))});
    return;
  }
  if (cb) {
    const scoped=/^(confirm|take|finish):(-\d+):(\d+)$/.exec(cb.data || '');
    const old=chat===cfg.chat && /^cloud:(\d+)$/.exec(cb.data || '');
    const action=scoped?.[2]===chat ? scoped[1] : old ? 'confirm' : null;
    const id=Number(scoped?.[3] || old?.[1]);
    let ok=false;
    if (action==='confirm') ok=await archive(chat,s=>s.move(id,'confirm',user));
    else if (action) {
      const admin=await groupAdmin({chat,user},call);
      if (admin) ok=await archive(chat,s=>adminMove(s,id,action,user,admin.first_name));
    }
    await call('answerCallbackQuery',{callback_query_id:cb.id,text:ok?'Ticket updated.':action==='confirm'?'Only the requester can confirm a pending resolution.':'Only a current group admin can update an active ticket.'}).catch(()=>{});
    if (action) await deliver(chat);
    return;
  }
  const tagging=verb==='tag' || verb==='tandai';
  if (!tagging && !['req','minta'].includes(verb) && !(msg.reply_to_message?.from?.username===cfg.bot && body.endsWith('?'))) return;
  if (msg.sender_chat) {
    await call('sendMessage',{chat_id:chat,reply_parameters:{message_id:msg.message_id},
      text:'Telegram sent this message under a group or channel name. Switch to your personal account, or turn off Remain Anonymous in your group admin settings, then resend the command. Your account is needed to confirm the resolution.'});
    return;
  }
  let request=msg;
  const original=msg.reply_to_message;
  if (tagging){
    if (!original?.from || original.from.is_bot || original.sender_chat) return;
    if (original.from.id!==msg.from.id && !await groupAdmin({chat,user},call)) return;
  }
  if (tagging && original?.voice) {
    const prior=await archive(chat,s=>({exists:!!s.db.prepare('SELECT id FROM tasks WHERE source=?').get(original.message_id),balance:s.balance()}));
    if (prior.exists) return deliver(chat);
    if (prior.balance<=0) {
      await call('sendMessage',{chat_id:chat,text:'No request credits left. Use /credits to top up.'});
      return;
    }
    let transcript;
    if (original.voice.duration<=60 && !(original.voice.file_size>2_000_000)) {
      try { transcript=await readNote(original.voice,call); } catch { /* let an admin retry the tag */ }
    }
    if (!transcript) {
      await call('sendMessage',{chat_id:chat,reply_parameters:{message_id:msg.message_id},text:'Could not transcribe this note. Use a clear voice note under 60 seconds, check transcription setup and retry, or send a text request. No credit used.'});
      return;
    }
    request={...msg,reply_to_message:{...original,text:transcript}};
  }
  const result=await archive(chat,s=>incoming(s,request,{chat,bot:cfg.bot,modId:user,metered:true}));
  if (result==='empty') {
    await call('sendMessage',{chat_id:chat,text:'Group credits are used up. An admin can top up, then resend this request. Existing requests stay available.',reply_markup:creditLink(chat)});
    return;
  }
  await deliver(chat);
}
