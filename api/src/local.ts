import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ContactService,
  type ContactAgent,
  type ContactMailer,
} from './core.js';
import { LocalStore } from './local-store.js';
import { contactEmail } from './email-template.js';
import { handleContactRequest } from './http.js';

const directory = resolve('../tmp/contact-demo');
mkdirSync(directory, { recursive: true });
const store = new LocalStore(resolve(directory, 'conversations.sqlite'));
const agent: ContactAgent = {
  respond: async (doc, message) => {
    const text = message.text;
    const email = text.match(/[^\s@]+@[^\s@]+\.[^\s@.,!?]+/)?.[0];
    const name = text
      .match(
        /(?:ich heisse|ich heiße|mein name ist|my name is)\s+([\p{L}][\p{L} '-]{1,80})/iu,
      )?.[1]
      ?.trim();
    const intent = /\b(ki|ai)\b/i.test(text)
      ? 'ai'
      : /berat|consult/i.test(text)
        ? 'consulting'
        : /sponsor/i.test(text)
          ? 'sponsorship'
          : null;
    const complete =
      (doc.profile.name || name) &&
      (doc.profile.email || email) &&
      (doc.profile.intent || intent);
    const de = doc.language === 'de';
    return {
      fields: {
        name: name ? { value: name, evidence: text } : null,
        email: email ? { value: email, evidence: text } : null,
        intent: intent ? { value: intent, evidence: text } : null,
      },
      reply: complete
        ? de
          ? 'Danke! Du kannst die Anfrage jetzt abschicken und danach weiterchatten; weitere Angaben bleiben unter derselben Anfrage. Welches konkrete Problem möchtest du lösen?'
          : 'Thank you! You can submit now and keep chatting afterwards; further details stay on the same enquiry. What specific problem would you like to solve?'
        : !(doc.profile.intent || intent)
          ? de
            ? 'Was möchtest du mit Here to Help besprechen?'
            : 'What would you like to discuss with Here to Help?'
          : de
            ? 'Wie darf ich dich nennen und unter welcher E-Mail-Adresse können wir dir antworten? Im lokalen Test kannst du zum Beispiel „Mein Name ist Alex Beispiel. alex@example.test“ schreiben.'
            : 'What is your name and email address? In this local test you can write “My name is Alex Example. alex@example.test”.',
    };
  },
};
const mailer: ContactMailer = {
  send: async (doc) => {
    // Never sends mail. A clearly labelled local demo exports synthetic transcripts.
    const email = contactEmail(doc);
    writeFileSync(resolve(directory, `${doc.id}.txt`), email.plainText);
    writeFileSync(resolve(directory, `${doc.id}.html`), email.html);
  },
};
const service = new ContactService(store, agent, mailer, async (id) => {
  setTimeout(() => void service.process(id).catch(() => {}), 0);
});
setInterval(() => {
  void store
    .due(Date.now())
    .then((ids) => Promise.all(ids.map((id) => service.process(id))))
    .catch(() => {});
}, 2000);

createServer(async (incoming, outgoing) => {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of incoming) {
    size += part.length;
    if (size > 16_384) {
      outgoing.writeHead(413);
      outgoing.end();
      return;
    }
    parts.push(part);
  }
  const response = await handleContactRequest(
    new Request(`http://127.0.0.1:7071${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers as Record<string, string>,
      ...(incoming.method === 'POST'
        ? { body: Buffer.concat(parts).toString('utf8') }
        : {}),
    }),
    service,
    {
      enabled: true,
      demo: true,
      origins: ['http://127.0.0.1:5173', 'http://localhost:5173'],
      rateSecret: 'local-synthetic-test-only',
    },
  );
  outgoing.writeHead(
    response.status,
    Object.fromEntries(response.headers.entries()),
  );
  outgoing.end(await response.text());
}).listen(7071, '127.0.0.1', () =>
  console.log(
    'Local contact demo: http://127.0.0.1:7071/api/contact/config — synthetic data only; no AI calls or email delivery.',
  ),
);
