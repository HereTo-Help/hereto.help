import { app } from '@azure/functions';
import { QueueClient } from '@azure/storage-queue';
import { CosmosStore } from './cosmos-store.js';
import { OpenAIContactAgent } from './agent.js';
import { AzureContactMailer } from './mailer.js';
import { ContactService } from './core.js';
import { handleContactRequest } from './http.js';

let service: ContactService | undefined;
function getService() {
  if (service) return service;
  const env = process.env;
  const queue = new QueueClient(env.AzureWebJobsStorage!, 'contact-work');
  service = new ContactService(
    new CosmosStore(
      env.COSMOS_ENDPOINT!,
      env.COSMOS_DATABASE || 'contact',
      env.COSMOS_CONTAINER || 'conversations',
    ),
    new OpenAIContactAgent(env.OPENAI_API_KEY!, env.OPENAI_MODEL!),
    new AzureContactMailer(
      env.COMMUNICATION_CONNECTION_STRING!,
      env.CONTACT_SENDER!,
      env.CONTACT_RECIPIENT!,
    ),
    async (id) => {
      await queue.sendMessage(Buffer.from(id).toString('base64'));
    },
  );
  return service;
}

function enabled() {
  return (
    process.env.CONTACT_ENABLED === 'true' &&
    [
      'COSMOS_ENDPOINT',
      'OPENAI_API_KEY',
      'OPENAI_MODEL',
      'COMMUNICATION_CONNECTION_STRING',
      'CONTACT_SENDER',
      'CONTACT_RECIPIENT',
      'CONTACT_RATE_SECRET',
    ].every((key) => Boolean(process.env[key]))
  );
}

app.http('contact', {
  methods: ['GET', 'POST', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'contact/{*path}',
  handler: async (request) => {
    const origin = request.headers.get('origin');
    const origins = (process.env.CONTACT_ALLOWED_ORIGINS || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    // Config remains accessible before account keys and providers are configured.
    if (!enabled())
      return {
        status:
          request.method === 'GET' &&
          new URL(request.url).pathname.endsWith('/config')
            ? 200
            : 503,
        headers: {
          'Cache-Control': 'no-store',
          ...(origin && origins.includes(origin)
            ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
            : {}),
        },
        jsonBody: {
          available: false,
          demo: false,
          noticeVersion: '2026-12-07-v1',
        },
      };
    let body = '';
    if (request.method === 'POST' && request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 16_384) {
          await reader.cancel();
          return { status: 413, jsonBody: { error: 'invalidMessage' } };
        }
        chunks.push(part.value);
      }
      body = Buffer.concat(chunks).toString('utf8');
    }
    const response = await handleContactRequest(
      new Request(request.url, {
        method: request.method,
        headers: Object.fromEntries(request.headers.entries()),
        ...(request.method === 'POST' ? { body } : {}),
      }),
      getService(),
      {
        enabled: true,
        demo: false,
        origins,
        rateSecret: process.env.CONTACT_RATE_SECRET!,
      },
    );
    return {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: await response.text(),
    };
  },
});

app.storageQueue('contactWorker', {
  queueName: 'contact-work',
  connection: 'AzureWebJobsStorage',
  handler: async (message) => {
    if (
      enabled() &&
      typeof message === 'string' &&
      /^[0-9a-f-]{36}$/i.test(message)
    )
      await getService().process(message);
  },
});

// Repairs enqueue failures, expired worker leases, AI failures and mail retries.
// It is independent of browser unload events and queue poison-message handling.
app.timer('recoverContactWork', {
  schedule: '0 * * * * *',
  useMonitor: true,
  handler: async () => {
    if (!enabled()) return;
    const contact = getService();
    // Each record can need two 45-second provider calls. Bound recovery work
    // below the five-minute Consumption timeout; queue workers handle the rest.
    for (const id of (await contact.store.due(Date.now())).slice(0, 2))
      await contact.process(id);
  },
});
