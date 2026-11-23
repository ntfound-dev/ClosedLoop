import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../store.js';

// Mutations may be replayed on contention. Telegram calls belong outside work().
export async function archive(chat, work) {
  const key = 'groups/' + chat + '/tickets.sqlite';
  for (let attempt = 0; attempt < 8; attempt++) {
    const prior = await get(key, {access:'private', useCache:false});
    const dir = await mkdtemp(join(tmpdir(), 'closedloop-'));
    const file = join(dir, 'tickets.sqlite');
    let db;
    try {
      if (prior) await writeFile(file, Buffer.from(await new Response(prior.stream).arrayBuffer()));
      const store = openStore(file);
      db = store.db;
      db.exec('CREATE TABLE IF NOT EXISTS delivery (slot INTEGER PRIMARY KEY, lease TEXT, expiry INTEGER)');
      const changes = () => db.prepare('SELECT total_changes() AS n').get().n;
      const before = changes();
      const result = work(store);
      if (before === changes() && prior) return result;
      db.close();
      db = null;
      try {
        await put(key, await readFile(file), {access:'private', addRandomSuffix:false,
          ...(prior ? {ifMatch:prior.blob.etag} : {allowOverwrite:false})});
        return result;
      } catch (error) {
        if (!(error instanceof BlobPreconditionFailedError) &&
            (prior || !/already exists/i.test(error.message))) throw error;
      }
    } finally {
      db?.close();
      await rm(dir, {recursive:true, force:true});
    }
  }
  throw Error('Archive is busy');
}
