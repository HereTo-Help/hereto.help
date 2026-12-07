import { describe, expect, it } from 'vitest';
import { contactEmail } from './email-template';
import type { Conversation } from './core';

function conversation(): Conversation {
  const profile = {
    intent: 'consulting' as const,
    name: 'Alex Beispiel',
    email: 'alex@example.test',
    details: { Ziel: 'Termine nur einmal erfassen' },
  };
  return {
    id: '00000000-0000-4000-8000-000000000001',
    kind: 'conversation',
    tokenHash: 'secret-token-hash',
    language: 'de',
    topic: 'Softwareberatung',
    noticeVersion: 'test',
    createdAt: '2026-12-07T12:00:00Z',
    updatedAt: '2026-12-07T12:02:00Z',
    ttl: 100,
    revision: 4,
    profile,
    messages: [
      {
        id: 'm1',
        sequence: 1,
        role: 'user',
        text: 'Hallo!\nWir brauchen eine einfachere Planung.',
        createdAt: '2026-12-07T12:00:00Z',
      },
      {
        id: 'm2',
        sequence: 2,
        role: 'assistant',
        text: 'Wo entstehen doppelte Einträge?',
        createdAt: '2026-12-07T12:01:00Z',
      },
    ],
    capturedAt: '2026-12-07T12:01:00Z',
    submittedAt: '2026-12-07T12:02:00Z',
    operations: [],
    audit: [{ at: '2026-12-07T12:01:00Z', operation: 'm1', profile }],
    agentUnavailable: false,
    retryAt: 0,
    failures: 0,
    lease: null,
    delivery: {
      revision: 4,
      acceptedRevision: 0,
      dueAt: 0,
      attempts: 0,
      operationId: null,
    },
  };
}

describe('contact email template', () => {
  it('retains all messages, profile details, audit and reference in HTML and plain text', () => {
    const doc = conversation();
    const mail = contactEmail(doc);
    for (const body of [mail.html, mail.plainText]) {
      for (const value of [
        'Alex Beispiel',
        'alex@example.test',
        'Termine nur einmal erfassen',
        'Wo entstehen doppelte Einträge?',
        doc.id,
        '#1',
      ])
        expect(body).toContain(value);
      expect(body).not.toContain(doc.tokenHash);
    }
    expect(mail.html).toContain(
      'Hallo!<br>Wir brauchen eine einfachere Planung.',
    );
    expect(mail.plainText).toContain(doc.messages[0].text);
    expect(mail.html.indexOf('Hallo!')).toBeLessThan(
      mail.html.indexOf('Wo entstehen doppelte Einträge?'),
    );
    expect(mail.html).toContain('13:00');
    expect(mail.html).toContain('Nachricht #1');
    expect(mail.html).not.toMatch(/<script|<img|https?:\/\//i);
  });

  it('escapes visitor and AI content everywhere without interpreting markup or links', () => {
    const doc = conversation();
    const payload =
      '<img src=x onerror="alert(1)"> & <a href="javascript:bad">';
    doc.profile.name = payload;
    doc.profile.details = { [payload]: payload };
    doc.topic = payload;
    doc.messages[1].text = payload;
    const mail = contactEmail(doc);
    expect(mail.html).not.toContain('<img');
    expect(mail.html).not.toContain('<a href=');
    expect(mail.html).toContain(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp;',
    );
    expect(mail.plainText).toContain(payload);
    expect(mail.subject).not.toContain(payload);
  });

  it('distinguishes submitted, captured and incomplete conversations in both languages', () => {
    const doc = conversation();
    expect(contactEmail(doc).html).toContain('Abgeschickt');
    doc.submittedAt = null;
    expect(contactEmail(doc).html).toContain('Kontaktdaten erfasst');
    doc.capturedAt = null;
    doc.profile.email = null;
    doc.language = 'en';
    doc.messages = [];
    doc.audit = [];
    const mail = contactEmail(doc);
    expect(mail.html).toContain('Details still incomplete');
    expect(mail.html).toContain('No messages yet.');
    expect(mail.html).toContain('No contact email address');
    expect(mail.html).toContain('Software consulting');
    expect(mail.html).toContain('lang="en"');
  });
});
