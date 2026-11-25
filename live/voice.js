import {cfg} from './config.js';

export function commandFor(text) {
  const phrase=text.normalize('NFKC').toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    .replace(/^(?:tolong|please) /,'').replace(/ (?:dong|please)$/,'');
  const commands={
    take:['saya tangani','saya yang tangani','ambil tiket','claim request','take request','claim','claim ticket','claim this ticket','claim this request','take this request','ill handle this','i will handle this'],
    finish:['minta konfirmasi','minta konfirmasi tiket','ask for confirmation','request confirmation','mark complete','mark as complete','mark ticket complete','mark this ticket as complete'],
    next:['berikutnya','berikut nya','selanjutnya','lanjut','tiket berikutnya','kartu berikutnya','next','next card','next ticket','show next ticket','show the next ticket','go to the next ticket'],
    previous:['sebelumnya','sebelum nya','kembali','tiket sebelumnya','kartu sebelumnya','previous','previous card','previous ticket','show previous ticket','show the previous ticket','go back'],
    status:['status','status tiket','status ticket','cek status tiket','apa status tiket ini','ticket status','check status','check ticket status','check the ticket status','whats the ticket status','what is the ticket status','what is the status of this ticket']
  };
  return Object.keys(commands).find(action=>commands[action].includes(phrase)) ?? null;
}

export function wavFromPCM(pcm) {
  if (pcm.length<6400 || pcm.length>256000 || pcm.length%2) return null;
  const h=Buffer.alloc(44);
  h.write('RIFF'); h.writeUInt32LE(36+pcm.length,4); h.write('WAVEfmt ',8);
  h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(1,22);
  h.writeUInt32LE(16000,24); h.writeUInt32LE(32000,28);
  h.writeUInt16LE(2,32); h.writeUInt16LE(16,34); h.write('data',36); h.writeUInt32LE(pcm.length,40);
  return Buffer.concat([h,pcm]);
}

export async function transcribe(audio,filename,language) {
  if (!process.env.GROQ_API_KEY) throw Error('Voice transcription is not configured.');
  const form=new FormData();
  form.set('model','whisper-large-v3-turbo'); form.set('response_format','verbose_json');
  if(language)form.set('language',language);
  form.set('file',new Blob([audio]),filename);
  const res=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{
    method:'POST',headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY},body:form,signal:AbortSignal.timeout(20000)});
  if (!res.ok) throw Error('Transcription provider unavailable.');
  const data=await res.json();
  if (data.segments?.length && data.segments.every(s=>s.no_speech_prob>0.6)) return '';
  return (data.text || '').trim();
}

export async function readVoiceNote(voice,call) {
  if (!process.env.GROQ_API_KEY) throw Error('Voice transcription is not configured.');
  const file=await call('getFile',{file_id:voice.file_id});
  if (!file.file_path || file.file_size>2_000_000) throw Error('Voice note unavailable or too large.');
  const response=await fetch('https://api.telegram.org/file/bot'+cfg.token+'/'+file.file_path,{signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('Voice note download failed.');
  const bytes=await response.arrayBuffer();
  if (bytes.byteLength>2_000_000) throw Error('Voice note too large.');
  const ext=file.file_path.split('.').pop().toLowerCase();
  return transcribe(bytes,'note.'+({oga:'ogg',ogg:'ogg',mp3:'mp3',m4a:'m4a'}[ext] || 'ogg'));
}

export async function recognizeCommand(audio,filename,recognize=transcribe) {
  const heard=await recognize(audio,filename);
  const action=commandFor(heard);
  if(action || !heard)return {action,heard:heard.slice(0,160)};
  // Short Indonesian phrases can be decoded as English. Retry only read-only
  // commands so an alternate interpretation cannot modify a ticket.
  const retry=await recognize(audio,filename,'id').catch(()=>'');
  const alternate=commandFor(retry);
  if(['status','next','previous'].includes(alternate))return {action:alternate,heard:retry.slice(0,160)};
  return {action:null,heard:heard.slice(0,160)};
}
