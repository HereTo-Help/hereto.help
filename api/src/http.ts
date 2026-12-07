import { createHmac } from 'node:crypto';
import {
  ContactError,
  ContactService,
  NOTICE_VERSION,
  validId,
} from './core.js';

export interface HttpConfiguration {
  enabled: boolean;
  demo: boolean;
  origins: string[];
  rateSecret: string;
}

export async function handleContactRequest(
  request: Request,
  service: ContactService,
  config: HttpConfiguration,
) {
  const origin = request.headers.get('origin');
  const cors: Record<string, string> = {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  };
  if (origin && config.origins.includes(origin)) {
    cors['Access-Control-Allow-Origin'] = origin;
    cors['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    cors['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
  }
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: cors });
  if (origin && !config.origins.includes(origin))
    return json(403, { error: 'origin' });
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: cors });
  const path = new URL(request.url).pathname.replace(/\/$/, '');
  if (request.method === 'GET' && path.endsWith('/config'))
    return json(200, {
      available: config.enabled,
      demo: config.demo,
      noticeVersion: NOTICE_VERSION,
    });
  if (!config.enabled) return json(503, { error: 'unavailable' });
  try {
    const token =
      request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new ContactError(401, 'unauthorized');
    const match = path.match(
      /\/conversations\/([0-9a-f-]{36})(?:\/(operations))?$/i,
    );
    if (request.method === 'GET' && match && !match[2])
      return json(200, await service.read(match[1], token));
    if (request.method !== 'POST') throw new ContactError(404, 'notFound');
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      throw new ContactError(415, 'invalidRequest');
    // Read with a byte limit; Content-Length can be missing or dishonest.
    const reader = request.body?.getReader();
    let bytes = 0;
    const chunks: Uint8Array[] = [];
    if (reader) {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        bytes += part.value.byteLength;
        if (bytes > 16_384) {
          await reader.cancel();
          throw new ContactError(413, 'invalidMessage');
        }
        chunks.push(part.value);
      }
    }
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new ContactError(400, 'invalidRequest');
    if (path.endsWith('/conversations')) {
      if (
        typeof input.id !== 'string' ||
        !validId(input.id) ||
        typeof input.topic !== 'string'
      )
        throw new ContactError(400, 'invalidRequest');
      // Hosting proxy supplies this header; CORS alone is not abuse protection.
      const address =
        request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ||
        'unknown';
      const key = createHmac('sha256', config.rateSecret)
        .update(`${new Date().toISOString().slice(0, 10)}:${address}`)
        .digest('hex');
      const existing = await service.store.read(input.id);
      if (
        !existing &&
        (!(await service.store.consumeQuota(`start-${key}`, 20)) ||
          !(await service.store.consumeQuota(
            `starts-${new Date().toISOString().slice(0, 10)}`,
            200,
          )))
      )
        throw new ContactError(429, 'rateLimit');
      return json(200, await service.start({ ...input, token }));
    }
    if (match?.[2])
      return json(202, await service.operate(match[1], token, input));
    throw new ContactError(404, 'notFound');
  } catch (error) {
    if (error instanceof ContactError)
      return json(error.status, { error: error.code });
    if (error instanceof SyntaxError)
      return json(400, { error: 'invalidRequest' });
    // Never serialize provider errors or request contents into public replies.
    return json(503, { error: 'unavailable' });
  }
}
