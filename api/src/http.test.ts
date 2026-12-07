import { afterEach, describe, expect, it } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { ContactService, NOTICE_VERSION } from './core';
import { handleContactRequest } from './http';
import { LocalStore } from './local-store';

const stores: LocalStore[] = [];
afterEach(() => stores.splice(0).forEach((store) => store.close()));
function setup() {
  const store = new LocalStore(':memory:');
  stores.push(store);
  const service = new ContactService(
    store,
    { respond: async () => ({ reply: 'Test', fields: {} }) },
    { send: async () => {} },
    async () => {},
  );
  const token = randomBytes(32).toString('hex');
  const config = {
    enabled: true,
    demo: false,
    origins: ['https://example.test'],
    rateSecret: 'synthetic-rate-secret-not-for-deployment',
  };
  const request = (
    path: string,
    body?: unknown,
    override: Record<string, string> = {},
  ) =>
    handleContactRequest(
      new Request('https://api.example.test/api/contact' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Origin: 'https://example.test',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...override,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      service,
      config,
    );
  return { request, service, token };
}

describe('public contact API boundary', () => {
  it('acknowledges a durable message without waiting for the AI', async () => {
    const { request } = setup();
    const id = randomUUID();
    expect(
      (
        await request('/conversations', {
          id,
          topic: '',
          language: 'de',
          noticeVersion: NOTICE_VERSION,
        })
      ).status,
    ).toBe(200);
    const response = await request(`/conversations/${id}/operations`, {
      id: randomUUID(),
      kind: 'message',
      text: 'Synthetische Anfrage',
      language: 'de',
    });
    expect(response.status).toBe(202);
    const view = await response.json();
    expect(view.messages.at(-1).text).toBe('Synthetische Anfrage');
    expect(view.processing).toBe(true);
    expect(JSON.stringify(view)).not.toContain('tokenHash');
  });
  it('requires an allowed origin, bearer capability and matching consent version', async () => {
    const { request } = setup();
    const id = randomUUID();
    expect(
      (
        await request('/config', undefined, {
          Origin: 'https://other.example.test',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request('/conversations', {
          id,
          topic: '',
          language: 'de',
          noticeVersion: 'old',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(
          '/conversations',
          { id, topic: '', language: 'de', noticeVersion: NOTICE_VERSION },
          { Authorization: '' },
        )
      ).status,
    ).toBe(401);
  });
  it('rejects oversized input before creating a conversation', async () => {
    const { request } = setup();
    expect(
      (await request('/conversations', { text: 'x'.repeat(20_000) })).status,
    ).toBe(413);
  });
});
