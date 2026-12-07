import { afterEach, describe, expect, it } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ContactService,
  NOTICE_VERSION,
  type ContactAgent,
  type Conversation,
} from './core';
import { LocalStore } from './local-store';

const resources: { store: LocalStore; dir: string }[] = [];
afterEach(() => {
  for (const { store, dir } of resources.splice(0)) {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
const agent: ContactAgent = {
  respond: async (_doc, message) => ({
    reply: 'Danke. Welche Ziele sind dir wichtig?',
    fields: message.text.includes('alex@example.test')
      ? {
          name: { value: 'Alex Beispiel', evidence: message.text },
          email: { value: 'alex@example.test', evidence: message.text },
          intent: { value: 'consulting', evidence: message.text },
        }
      : {},
  }),
};

function setup(enqueue: (id: string) => Promise<void> = async () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hereto-contact-test-'));
  const store = new LocalStore(join(dir, 'test.sqlite'));
  resources.push({ store, dir });
  let clock = Date.now();
  const sent: Conversation[] = [];
  const mailer = {
    send: async (doc: Conversation) => {
      sent.push(structuredClone(doc));
    },
  };
  const service = new ContactService(
    store,
    agent,
    mailer,
    enqueue,
    () => clock,
  );
  const id = randomUUID();
  const token = randomBytes(32).toString('hex');
  const start = () =>
    service.start({
      id,
      token,
      language: 'de',
      topic: '',
      noticeVersion: NOTICE_VERSION,
    });
  const message = (text: string, operation = randomUUID()) =>
    service.operate(id, token, {
      id: operation,
      kind: 'message',
      text,
      language: 'de',
    });
  return {
    dir,
    store,
    service,
    id,
    token,
    start,
    message,
    sent,
    mailer,
    now: () => clock,
    tick: (ms: number) => {
      clock += ms;
    },
  };
}

describe('durable contact lifecycle', () => {
  it('does not acknowledge messages added while an older email snapshot is being sent', async () => {
    const test = setup();
    await test.start();
    await test.message('Ich suche Beratung. Alex Beispiel, alex@example.test');
    await test.service.process(test.id);
    test.tick(31_000);
    let snapshotRevision = 0;
    const delivering = new ContactService(
      test.store,
      agent,
      {
        send: async (snapshot) => {
          snapshotRevision = snapshot.revision;
          await test.message('Weitere Angaben während des Versands.');
        },
      },
      async () => {},
      test.now,
    );
    await delivering.process(test.id);
    const stored = (await test.store.read(test.id))!;
    expect(stored.delivery.acceptedRevision).toBe(snapshotRevision);
    expect(snapshotRevision).toBeGreaterThan(0);
    expect(stored.revision).toBeGreaterThan(snapshotRevision);
    expect((await test.service.read(test.id, test.token)).lead?.delivery).toBe(
      'queued',
    );
    expect(stored.messages.at(-1)?.text).toBe(
      'Weitere Angaben während des Versands.',
    );
  });

  it('prevents concurrent workers from generating duplicate replies', async () => {
    const test = setup();
    await test.start();
    await test.message('Synthetische Frage.');
    let calls = 0;
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    const worker = new ContactService(
      test.store,
      {
        respond: async () => {
          calls++;
          entered();
          await blocked;
          return { reply: 'Synthetische Antwort.', fields: {} };
        },
      },
      test.mailer,
      async () => {},
    );
    const first = worker.process(test.id);
    await started;
    await worker.process(test.id);
    release();
    await first;
    expect(calls).toBe(1);
    expect(
      (await test.service.read(test.id, test.token)).messages,
    ).toHaveLength(3);
  });

  it('persists before AI processing and recovers after enqueue failure and browser departure', async () => {
    const test = setup(async () => {
      throw new Error('queue-offline');
    });
    await test.start();
    const receipt = await test.message(
      'Ich suche Beratung. Alex Beispiel, alex@example.test',
    );
    expect(receipt.messages).toHaveLength(2);
    expect(receipt.lead).toBeNull();
    // A fresh service reads the same durable store; no browser request is needed.
    const restarted = new ContactService(
      test.store,
      agent,
      test.mailer,
      async () => {},
    );
    await restarted.process(test.id);
    const view = await restarted.read(test.id, test.token);
    expect(view.lead?.id).toBe(test.id);
    expect(view.profile.email).toBe('alex@example.test');
    expect(view.messages).toHaveLength(3);
  });

  it('deduplicates accepted operations but rejects new messages after submission, including after restart', async () => {
    const test = setup();
    await test.start();
    const op = randomUUID();
    await test.message(
      'Ich suche Beratung. Alex Beispiel, alex@example.test',
      op,
    );
    await test.message(
      'Ich suche Beratung. Alex Beispiel, alex@example.test',
      op,
    );
    await test.service.process(test.id);
    expect(
      (await test.service.read(test.id, test.token)).messages,
    ).toHaveLength(3);
    await test.service.operate(test.id, test.token, {
      id: randomUUID(),
      kind: 'submit',
      text: '',
      language: 'de',
    });
    await test.service.process(test.id);
    expect(test.sent).toHaveLength(1);
    const before = (await test.store.read(test.id))!;
    await test.message(
      'Ich suche Beratung. Alex Beispiel, alex@example.test',
      op,
    );
    const restarted = new ContactService(
      test.store,
      agent,
      test.mailer,
      async () => {},
    );
    await expect(
      restarted.operate(test.id, test.token, {
        id: randomUUID(),
        kind: 'message',
        text: 'Not accepted after closing',
        language: 'en',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'conversationClosed' });
    await test.service.operate(test.id, test.token, {
      id: randomUUID(),
      kind: 'submit',
      text: '',
      language: 'de',
    });
    const after = (await test.store.read(test.id))!;
    expect(after.messages).toEqual(before.messages);
    expect(after.revision).toBe(before.revision);
    expect(after.submittedAt).toBe(before.submittedAt);
  });

  it('preserves a message accepted before submission and finishes it without another question', async () => {
    const test = setup();
    await test.start();
    await test.message('Ich suche Beratung. Alex Beispiel, alex@example.test');
    await test.service.process(test.id);
    await test.message('Vor dem Absenden angenommene Ergänzung.');
    await test.service.operate(test.id, test.token, {
      id: randomUUID(),
      kind: 'submit',
      text: '',
      language: 'de',
    });
    await test.service.process(test.id);
    const view = await test.service.read(test.id, test.token);
    expect(
      view.messages.some(
        (message) => message.text === 'Vor dem Absenden angenommene Ergänzung.',
      ),
    ).toBe(true);
    expect(view.processing).toBe(false);
    expect(view.messages.at(-1)!.text).not.toContain('?');
    expect(test.sent.at(-1)!.messages).toEqual(
      (await test.store.read(test.id))!.messages,
    );
  });

  it('forwards incomplete abandoned conversations and never depends on unload', async () => {
    const test = setup();
    await test.start();
    await test.message('Ich habe eine Frage.');
    await test.service.process(test.id);
    test.tick(601_000);
    await test.service.process(test.id);
    expect(test.sent).toHaveLength(1);
    expect(test.sent[0].capturedAt).toBeNull();
    expect(test.sent[0].messages[1].text).toBe('Ich habe eine Frage.');
  });

  it('rejects premature submission and access with a different token', async () => {
    const test = setup();
    await test.start();
    await expect(
      test.service.read(test.id, randomBytes(32).toString('hex')),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      test.service.operate(test.id, test.token, {
        id: randomUUID(),
        kind: 'submit',
        text: '',
        language: 'de',
      }),
    ).rejects.toMatchObject({ code: 'incomplete' });
  });

  it('keeps mail pending after failure and retries without losing later turns', async () => {
    const test = setup();
    await test.start();
    await test.message('Ich suche Beratung. Alex Beispiel, alex@example.test');
    await test.service.process(test.id);
    await test.message('Noch eine Ergänzung.');
    const failed = new ContactService(
      test.store,
      agent,
      {
        send: async () => {
          throw new Error('mail-offline');
        },
      },
      async () => {},
    );
    await test.service.operate(test.id, test.token, {
      id: randomUUID(),
      kind: 'submit',
      text: '',
      language: 'de',
    });
    await failed.process(test.id);
    expect((await test.store.read(test.id))!.delivery.acceptedRevision).toBe(0);
    test.tick(3_700_000);
    await test.service.process(test.id);
    expect(
      test.sent
        .at(-1)!
        .messages.some((message) => message.text === 'Noch eine Ergänzung.'),
    ).toBe(true);
  });
});
