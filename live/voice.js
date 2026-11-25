import {cfg} from './config.js';

export function commandFor(text) {
  const phrase=text.toLowerCase().replace(/[.,!?]/g,'').trim().replace(/\s+/g,' ');
  if (['saya tangani','ambil tiket','claim request','take request'].includes(phrase)) return 'take';
  if (['minta konfirmasi','ask for confirmation'].includes(phrase)) return 'finish';
  if (['berikutnya','next card'].includes(phrase)) return 'next';
  if (['sebelumnya','previous card'].includes(phrase)) return 'previous';
  if (['status tiket','ticket status'].includes(phrase)) return 'status';
  return null;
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

export async function transcribe(audio,filename) {
  if (!process.env.GROQ_API_KEY) throw Error('Voice transcription is not configured.');
  const form=new FormData();
  form.set('model','whisper-large-v3-turbo'); form.set('response_format','verbose_json');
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
