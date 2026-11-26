import { DatabaseSync } from 'node:sqlite';

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY, source INTEGER UNIQUE, requester TEXT, name TEXT, body TEXT, link TEXT, status TEXT DEFAULT 'open', owner TEXT, created INTEGER, taken INTEGER, finished INTEGER, confirmed INTEGER);
    CREATE TABLE IF NOT EXISTS ticket_cards(task INTEGER PRIMARY KEY, message_id INTEGER, claimant_name TEXT);
    CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY, task INTEGER, stage TEXT);
    CREATE TABLE IF NOT EXISTS credit_usage(source INTEGER PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS credit_payments(charge TEXT PRIMARY KEY, payer TEXT NOT NULL, refunded INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS cursor(value INTEGER);
    INSERT INTO cursor SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM cursor);`);
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  function balance() {
    return db.prepare('SELECT 50 + 1000*(SELECT count(*) FROM credit_payments WHERE refunded=0) - (SELECT count(*) FROM credit_usage) AS n').get().n;
  }
  function recordPayment(charge,payer,refunded=false) {
    db.prepare('INSERT INTO credit_payments VALUES(?,?,?) ON CONFLICT(charge) DO UPDATE SET refunded=max(refunded,excluded.refunded)').run(charge,payer,Number(refunded));
  }
  function add({source, requester, name, body, link = null}, metered=false) {
    return transaction(() => {
      if (metered && db.prepare('SELECT 1 FROM tasks WHERE source=?').get(source)) return 'duplicate';
      if (metered && balance()<=0) return 'empty';
      const row = db.prepare('INSERT OR IGNORE INTO tasks(source,requester,name,body,link,created) VALUES(?,?,?,?,?,?)').run(source,requester,name,body.slice(0,500),link,Date.now());
      if (row.changes) {
        db.prepare('INSERT INTO outbox(task,stage) VALUES(?,?)').run(row.lastInsertRowid,'open');
        if (metered) db.prepare('INSERT INTO credit_usage VALUES(?)').run(source);
      }
    });
  }
  function move(id, action, actor, claimantName = null) {
    const now = Date.now();
    const rules = {
      take: ["UPDATE tasks SET status='taken',owner=?,taken=? WHERE id=? AND status='open'",[actor,now,id],'taken'],
      finish: ["UPDATE tasks SET status='waiting',finished=? WHERE id=? AND owner=? AND status='taken'",[now,id,actor],'waiting'],
      again: ["UPDATE tasks SET status='taken',finished=NULL WHERE id=? AND requester=? AND status='waiting'",[id,actor],'taken'],
      confirm: ["UPDATE tasks SET status='done',confirmed=? WHERE id=? AND requester=? AND status='waiting'",[now,id,actor],'done']
    };
    const rule = rules[action];
    return transaction(() => {
      if (!rule || !db.prepare(rule[0]).run(...rule[1]).changes) return false;
      if (action === 'take' && claimantName) {
        db.prepare('INSERT INTO ticket_cards(task,claimant_name) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET claimant_name=excluded.claimant_name').run(id,claimantName);
      }
      db.prepare('INSERT INTO outbox(task,stage) VALUES(?,?)').run(id,rule[2]);
      return true;
    });
  }
  return {db,add,move,balance,recordPayment};
}
