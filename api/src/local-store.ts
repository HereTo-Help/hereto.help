import { DatabaseSync } from 'node:sqlite';
import {
  ContactError,
  hasPendingAgent,
  type Conversation,
  type ConversationStore,
} from './core.js';

// Local demonstration/test adapter only. Azure uses CosmosStore with ETags.
export class LocalStore implements ConversationStore {
  private db: DatabaseSync;
  constructor(filename: string) {
    this.db = new DatabaseSync(filename);
    this.db.exec(
      'PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS quotas (id TEXT PRIMARY KEY, count INTEGER NOT NULL);',
    );
  }
  close() {
    this.db.close();
  }
  async create(document: Conversation) {
    this.db
      .prepare('INSERT INTO conversations VALUES (?, ?)')
      .run(document.id, JSON.stringify(document));
  }
  async read(id: string): Promise<Conversation | null> {
    const row = this.db
      .prepare('SELECT body FROM conversations WHERE id=?')
      .get(id) as { body: string } | undefined;
    return row ? JSON.parse(row.body) : null;
  }
  async update(id: string, change: (document: Conversation) => Conversation) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const row = this.db
        .prepare('SELECT body FROM conversations WHERE id=?')
        .get(id) as { body: string } | undefined;
      if (!row) throw new ContactError(404, 'notFound');
      const next = change(JSON.parse(row.body));
      this.db
        .prepare('UPDATE conversations SET body=? WHERE id=?')
        .run(JSON.stringify(next), id);
      this.db.exec('COMMIT');
      return next;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  async due(now: number) {
    const rows = this.db.prepare('SELECT body FROM conversations').all() as {
      body: string;
    }[];
    return rows
      .map((row) => JSON.parse(row.body) as Conversation)
      .filter(
        (doc) =>
          (!doc.lease || doc.lease.until <= now) &&
          ((hasPendingAgent(doc) && doc.retryAt <= now) ||
            (doc.messages.length &&
              doc.delivery.dueAt <= now &&
              doc.delivery.acceptedRevision < doc.revision)),
      )
      .map((doc) => doc.id);
  }
  async consumeQuota(id: string, limit: number) {
    const row = this.db
      .prepare('SELECT count FROM quotas WHERE id=?')
      .get(id) as { count: number } | undefined;
    if (row && row.count >= limit) return false;
    this.db
      .prepare(
        'INSERT INTO quotas VALUES (?, 1) ON CONFLICT(id) DO UPDATE SET count=count+1',
      )
      .run(id);
    return true;
  }
}
