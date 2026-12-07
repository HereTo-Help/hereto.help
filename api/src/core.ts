import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  ContactMessage,
  ContactProfile,
  ContactView,
} from '../../src/types/contact.js';
import {
  emptyContactProfile,
  groundedProfileUpdate,
  intentFromTopic,
  isContactReady,
  type EvidencedValue,
} from '../../src/services/contact-policy.js';
import deSite from '../../src/locales/de/site.json' with { type: 'json' };
import enSite from '../../src/locales/en/site.json' with { type: 'json' };

export const NOTICE_VERSION = '2026-12-07-v1';
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_USER_MESSAGES = 100;

export class ContactError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export interface Conversation {
  id: string;
  kind: 'conversation';
  tokenHash: string;
  language: 'de' | 'en';
  topic: string;
  noticeVersion: string;
  createdAt: string;
  updatedAt: string;
  ttl: number;
  revision: number;
  messages: (ContactMessage & { replyTo?: string })[];
  profile: ContactProfile;
  capturedAt: string | null;
  submittedAt: string | null;
  operations: string[];
  audit: { at: string; operation: string; profile: ContactProfile }[];
  agentUnavailable: boolean;
  retryAt: number;
  failures: number;
  lease: { id: string; until: number } | null;
  delivery: {
    revision: number;
    acceptedRevision: number;
    dueAt: number;
    attempts: number;
    operationId: string | null;
  };
}

export interface ConversationStore {
  create(document: Conversation): Promise<void>;
  read(id: string): Promise<Conversation | null>;
  // Must atomically re-read and retry optimistic conflicts. Never blind upsert.
  update(
    id: string,
    change: (document: Conversation) => Conversation,
  ): Promise<Conversation>;
  due(now: number): Promise<string[]>;
  consumeQuota(key: string, limit: number): Promise<boolean>;
}

export interface AgentResult {
  reply: string;
  fields: Record<string, EvidencedValue | null>;
}

export interface ContactAgent {
  respond(
    document: Conversation,
    message: ContactMessage,
  ): Promise<AgentResult>;
}

export interface ContactMailer {
  send(document: Conversation, operationId: string): Promise<void>;
}

export const tokenHash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
export const validId = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

export function authenticate(
  document: Conversation | null,
  token: string,
): asserts document is Conversation {
  const supplied = tokenHash(token);
  if (
    !document ||
    !timingSafeEqual(Buffer.from(document.tokenHash), Buffer.from(supplied))
  ) {
    throw new ContactError(404, 'notFound');
  }
}

export function hasPendingAgent(document: Conversation) {
  return document.messages.some(
    (message) =>
      message.role === 'user' &&
      !document.messages.some((reply) => reply.replyTo === message.id),
  );
}

export function toView(document: Conversation): ContactView {
  return {
    id: document.id,
    messages: document.messages.map(
      ({ id, sequence, role, text, createdAt }) => ({
        id,
        sequence,
        role,
        text,
        createdAt,
      }),
    ),
    profile: document.profile,
    lead: document.capturedAt
      ? {
          id: document.id,
          capturedAt: document.capturedAt,
          submittedAt: document.submittedAt,
          delivery:
            document.delivery.acceptedRevision >= document.revision
              ? 'accepted'
              : 'queued',
        }
      : null,
    processing: hasPendingAgent(document),
    agentUnavailable: document.agentUnavailable,
  };
}

export class ContactService {
  constructor(
    public store: ConversationStore,
    private agent: ContactAgent,
    private mailer: ContactMailer,
    private enqueue: (id: string) => Promise<void>,
    private now = () => Date.now(),
  ) {}

  async start(input: {
    id: string;
    token: string;
    language: 'de' | 'en';
    topic: string;
    noticeVersion: string;
  }) {
    if (
      !validId(input.id) ||
      !/^[a-f0-9]{64}$/.test(input.token) ||
      input.noticeVersion !== NOTICE_VERSION ||
      !['de', 'en'].includes(input.language)
    ) {
      throw new ContactError(400, 'invalidRequest');
    }
    const existing = await this.store.read(input.id);
    if (existing) {
      authenticate(existing, input.token);
      return toView(existing);
    }
    const at = new Date(this.now()).toISOString();
    const profile = emptyContactProfile();
    profile.intent = intentFromTopic(input.topic.slice(0, 160));
    const document: Conversation = {
      id: input.id,
      kind: 'conversation',
      tokenHash: tokenHash(input.token),
      language: input.language,
      topic: input.topic.slice(0, 160),
      noticeVersion: input.noticeVersion,
      createdAt: at,
      updatedAt: at,
      ttl: 7 * 86400,
      revision: 0,
      messages: [
        {
          id: 'welcome',
          role: 'assistant',
          sequence: 1,
          text: (input.language === 'de' ? deSite : enSite).contactChat.welcome,
          createdAt: at,
        },
      ],
      profile,
      capturedAt: null,
      submittedAt: null,
      operations: [],
      audit: [],
      agentUnavailable: false,
      retryAt: 0,
      failures: 0,
      lease: null,
      delivery: {
        revision: 0,
        acceptedRevision: 0,
        dueAt: 0,
        attempts: 0,
        operationId: null,
      },
    };
    try {
      await this.store.create(document);
    } catch (error) {
      const retry = await this.store.read(input.id);
      if (!retry) throw error;
      authenticate(retry, input.token);
      return toView(retry);
    }
    return toView(document);
  }

  async read(id: string, token: string) {
    const document = await this.store.read(id);
    authenticate(document, token);
    return toView(document);
  }

  private changed(document: Conversation, delay: number) {
    document.revision++;
    document.updatedAt = new Date(this.now()).toISOString();
    if (!document.capturedAt && isContactReady(document.profile)) {
      document.capturedAt = document.updatedAt;
      document.ttl = 90 * 86400;
      delay = Math.min(delay, 30_000);
    }
    // Non-empty incomplete conversations are also forwarded after ten minutes.
    // Once a lead exists, subsequent turns remain part of this same record.
    document.delivery.revision = document.revision;
    const proposed = this.now() + delay;
    document.delivery.dueAt = document.delivery.dueAt
      ? Math.min(document.delivery.dueAt, proposed)
      : proposed;
    return document;
  }

  async operate(
    id: string,
    token: string,
    input: {
      id: string;
      kind: 'message' | 'submit';
      text: string;
      language: 'de' | 'en';
    },
  ) {
    if (
      !validId(input.id) ||
      !['message', 'submit'].includes(input.kind) ||
      !['de', 'en'].includes(input.language)
    )
      throw new ContactError(400, 'invalidRequest');
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    if (input.kind === 'message' && (!text || text.length > MAX_MESSAGE_LENGTH))
      throw new ContactError(400, 'invalidMessage');
    const document = await this.store.update(id, (current) => {
      authenticate(current, token);
      if (current.operations.includes(input.id)) return current;
      if (current.submittedAt) {
        if (input.kind === 'submit') return current;
        throw new ContactError(409, 'conversationClosed');
      }
      if (input.kind === 'submit' && !isContactReady(current.profile))
        throw new ContactError(409, 'incomplete');
      if (input.kind === 'message') {
        if (
          current.messages.filter((m) => m.role === 'user').length >=
          MAX_USER_MESSAGES
        )
          throw new ContactError(409, 'conversationLimit');
        current.messages.push({
          id: input.id,
          sequence: current.messages.length + 1,
          role: 'user',
          text,
          createdAt: new Date(this.now()).toISOString(),
        });
      } else {
        current.submittedAt ||= new Date(this.now()).toISOString();
      }
      current.operations.push(input.id);
      current.language = input.language;
      return this.changed(
        current,
        input.kind === 'submit' ? 0 : current.capturedAt ? 60_000 : 600_000,
      );
    });
    // A failed queue enqueue must not roll back or falsely reject persisted input.
    // A timer scans the durable record to repair exactly this failure window.
    try {
      await this.enqueue(id);
    } catch {
      /* recovery timer will enqueue again */
    }
    return toView(document);
  }

  async process(id: string) {
    const lease = randomUUID();
    const claimed = await this.store.update(id, (current) => {
      if (current.lease && current.lease.until > this.now()) return current;
      current.lease = { id: lease, until: this.now() + 180_000 };
      return current;
    });
    if (claimed.lease?.id !== lease) return;
    try {
      const pending = claimed.messages.find(
        (message) =>
          message.role === 'user' &&
          !claimed.messages.some((reply) => reply.replyTo === message.id),
      );
      if (pending && claimed.retryAt <= this.now()) {
        try {
          const allowed = await this.store.consumeQuota(
            `ai:${new Date(this.now()).toISOString().slice(0, 10)}`,
            200,
          );
          if (!allowed) throw new Error('daily-model-budget');
          const result = await this.agent.respond(claimed, pending);
          if (!result.reply?.trim() || result.reply.length > 6000)
            throw new Error('invalid-agent-result');
          await this.store.update(id, (current) => {
            if (
              current.lease?.id !== lease ||
              current.messages.some((reply) => reply.replyTo === pending.id)
            )
              return current;
            const previous = JSON.stringify(current.profile);
            // Only this visitor turn can introduce/correct fields; older answers
            // cannot silently overwrite a later correction.
            current.profile = groundedProfileUpdate(
              current.profile,
              result.fields,
              [pending.text],
            );
            if (JSON.stringify(current.profile) !== previous)
              current.audit.push({
                at: new Date(this.now()).toISOString(),
                operation: pending.id,
                profile: structuredClone(current.profile),
              });
            current.messages.push({
              id: `reply-${pending.id}`,
              replyTo: pending.id,
              sequence: current.messages.length + 1,
              role: 'assistant',
              text: current.submittedAt
                ? (current.language === 'de' ? deSite : enSite).contactChat
                    .submitted
                : result.reply.trim(),
              createdAt: new Date(this.now()).toISOString(),
            });
            current.failures = 0;
            current.retryAt = 0;
            current.agentUnavailable = false;
            return this.changed(current, current.capturedAt ? 60_000 : 600_000);
          });
        } catch {
          await this.store.update(id, (current) => {
            current.agentUnavailable = true;
            current.failures++;
            current.retryAt =
              this.now() +
              Math.min(3_600_000, 30_000 * 2 ** Math.min(current.failures, 7));
            return current;
          });
        }
      }
      const snapshot = await this.store.read(id);
      if (
        snapshot &&
        snapshot.messages.length &&
        snapshot.delivery.dueAt <= this.now() &&
        snapshot.delivery.acceptedRevision < snapshot.revision
      ) {
        // At-least-once delivery: a crash after provider acceptance can produce
        // a duplicate. Conversation id + revision identify that duplicate.
        // New messages are never marked accepted by an older snapshot.
        const operationId = randomUUID();
        await this.store.update(id, (current) => {
          current.delivery.operationId = operationId;
          return current;
        });
        try {
          await this.mailer.send(snapshot, operationId);
          await this.store.update(id, (current) => {
            current.delivery.acceptedRevision = snapshot.revision;
            current.delivery.operationId = null;
            current.delivery.attempts = 0;
            current.delivery.dueAt =
              current.revision > snapshot.revision ? this.now() + 60_000 : 0;
            return current;
          });
        } catch {
          await this.store.update(id, (current) => {
            current.delivery.attempts++;
            current.delivery.dueAt =
              this.now() +
              Math.min(
                3_600_000,
                30_000 * 2 ** Math.min(current.delivery.attempts, 7),
              );
            return current;
          });
        }
      }
    } finally {
      await this.store.update(id, (current) => {
        if (current.lease?.id === lease) current.lease = null;
        return current;
      });
    }
    const latest = await this.store.read(id);
    if (latest && hasPendingAgent(latest) && latest.retryAt <= this.now()) {
      try {
        await this.enqueue(id);
      } catch {
        /* recovery timer */
      }
    }
  }
}
