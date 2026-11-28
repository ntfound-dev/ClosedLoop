import test from 'node:test';
import assert from 'node:assert/strict';
import {readVoiceNote,interpretNavigation,commandFor,wavFromPCM,recognizeCommand} from '../live/voice.js';
import {webhook} from '../live/groups.js';
import {openStore} from '../store.js';

test('speech actions use exact phrases and cannot resolve a request',()=>{
  assert.equal(commandFor('Saya tangani.'),null);
  assert.equal(commandFor('I will handle this.'),'take');
  assert.equal(commandFor('Saya tidak akan menguruskan ini.'),null);
  assert.equal(commandFor('Ask for confirmation!'),'finish');
  assert.equal(commandFor('Please do not claim request'),null);
  assert.equal(commandFor('confirm resolution'),null);
  assert.equal(commandFor('Next'),'next');
  assert.equal(commandFor('Previous'),'previous');
  assert.equal(commandFor('Ticket status?'),'status');
  const wav=wavFromPCM(Buffer.alloc(32000));
  assert.equal(wav.readUInt32LE(24),16000);
  assert.equal(wav.readUInt32LE(40),32000);
  assert.equal(wavFromPCM(Buffer.alloc(5)),null);
});
test('admin tags a voice note once and the speaker owns the request',async()=>{
  const s=openStore(':memory:');let transcripts=0;
  const msg={message_id:9,chat:{id:-10,type:'group'},from:{id:7},text:'/tag@ClosedLoopDemo_bot',reply_to_message:{message_id:5,from:{id:8,first_name:'Wina'},voice:{duration:4,file_id:'test'}}};
  const io={archive:async(_,fn)=>fn(s),deliver:async()=>{},telegramCall:async()=>[{status:'administrator',user:{id:7}}],readNote:async()=>{transcripts++;return 'Desk B needs help';}};
  try {
    await webhook({message:{...msg,from:{id:3}}},io);
    assert.equal(transcripts,0);
    await webhook({message:{...msg,from:msg.reply_to_message.from}},io);
    assert.equal(transcripts,1);
    await webhook({message:msg},io);await webhook({message:msg},io);
    const row=s.db.prepare('SELECT * FROM tasks').get();
    assert.equal(row.body,'Desk B needs help');assert.equal(row.requester,'8');assert.equal(s.balance(),49);assert.equal(transcripts,1);
  }finally{s.db.close();}
});

test('voice audit covers common phrases, unrelated speech and navigation intent fallback',async()=>{
  for(const [text,expected] of [
    ['Please check ticket status.','status'],['Status ticket?','status'],['Next ticket!','next'],
    ['previous card','previous'],['claim this ticket','take'],['ask for confirmation','finish'],
    ['status tiket berikutnya sebelumnya',null],['jangan ambil tiket',null],['',null]
  ])assert.equal(commandFor(text),expected,text);
  const infer=async intent=>recognizeCommand(Buffer.alloc(0),'sample.wav',async()=>'could you bring up the older one',async()=>intent);
  assert.equal((await infer('previous')).action,'previous');
  assert.equal((await infer('finish')).action,null);
  assert.equal(commandFor('Next ticket, next ticket.'),'next');
  assert.equal(commandFor('previous previous'),'previous');
});

test('English voice controls accept button labels and common spoken alternatives',()=>{
  for(const [text,action] of [
    ['What’s the ticket status?', 'status'], ['Show the next ticket.', 'next'],
    ['Previous ticket','previous'], ['I’ll handle this','take'], ['Mark complete','finish'],
    ["Don't mark complete",null], ['next ticket previous ticket',null]
  ])assert.equal(commandFor(text),action,text);
});

test('joined words in short recordings match a single read-only command',async()=>{
  for(const [heard,expected] of [['Ticketstatus.','status'],['Nextticket','next'],['Previouscard.','previous'],['Status tiket berikutnya',null],['markcomplete',null]]){
    assert.equal(commandFor(heard),expected,heard);
  }
  const result=await recognizeCommand(Buffer.alloc(0),'clip.webm',async()=>'Ticketstatus.',async()=>{throw Error('Unexpected fallback');});
  assert.deepEqual(result,{action:'status',heard:'Ticketstatus.'});
});

test('alternative intent providers use their own credentials and only return navigation',async()=>{
  for(const provider of ['openai','anthropic']){
    const env={VOICE_INTENT_PROVIDER:provider,OPENAI_API_KEY:'openai-test',ANTHROPIC_API_KEY:'anthropic-test'};
    async function classify(output){
      return interpretNavigation('show the older ticket',env,async(url,options)=>{
        const body=JSON.parse(options.body);
        assert.equal(body.messages.at(-1).content,'show the older ticket');
        if(provider==='anthropic'){
          assert.equal(new URL(url).hostname,'api.anthropic.com');
          assert.equal(options.headers['x-api-key'],'anthropic-test');
          return Response.json({content:[{type:'text',text:output}]});
        }
        assert.equal(new URL(url).hostname,'api.openai.com');
        assert.equal(options.headers.Authorization,'Bearer openai-test');
        return Response.json({choices:[{message:{content:output}}]});
      });
    }
    assert.equal(await classify('previous'),'previous');
    assert.equal(await classify('finish'),null);
  }
});

test('English browser microphone accepts I handle this',async()=>{
  const heard='I handle this.';
  const recognize=async()=>heard;
  const response=await recognizeCommand(Buffer.alloc(0),'command.webm',recognize,async()=>null);
  assert.deepEqual(response,{heard,action:'take'});
  assert.notEqual(commandFor("I'm going to go to the next one."),'take');
});

test('English Telegram tags request transcription in English and preserve the returned words',async t=>{
  const key=process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY='local-test';
  t.after(()=>{if(key===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=key;});
  const text='Desk B is out of entry wristbands. Can someone bring a box?';
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(String(url).startsWith('https://api.telegram.org/file/'))return new Response(new Uint8Array(128));
    if(new URL(url).pathname.endsWith('/chat/completions'))return Response.json({choices:[]});
    assert.equal(new URL(url).pathname,'/openai/v1/audio/transcriptions');
    assert.equal(options.body.get('language'),'en');
    assert.equal(options.body.get('model'),'whisper-large-v3');
    return Response.json({text});
  });
  assert.equal(await recognizeCommand(Buffer.alloc(16),'command.wav').then(r=>r.heard),text);
  assert.equal(await readVoiceNote({file_id:'voice'},async()=>({file_path:'voice/test.oga'})),text);
});

test('uncertain commands and contradictory directions do not trigger a guessed action',async t=>{
  const infer=async()=>{throw Error('The classifier should not be used');};
  for(const phrase of ["I'm going to go to the next one.",'Show the next and previous tickets',"Please don't go back"]){
    let calls=0;
    const result=await recognizeCommand(Buffer.alloc(1),'sample.webm',async()=>phrase,async()=>{calls++;return 'next';});
    assert.equal(calls,0);
    assert.equal(result.action,null);
  }
  const saved=process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY='test';
  t.after(()=>{if(saved===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=saved;});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.body.get('language'),'en');
    assert.ok(options.body.get('prompt'));
    return Response.json({text:'Next ticket',segments:[{no_speech_prob:0.2,avg_logprob:-1.5}]});
  });
  assert.deepEqual(await recognizeCommand(Buffer.alloc(4),'command.wav',undefined,infer),{heard:'',action:null});
});
