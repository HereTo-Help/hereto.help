import type {
  ContactConfiguration,
  ContactSession,
  ContactView,
} from '../types/contact';

export const contactApiBase = (
  import.meta.env.VITE_CONTACT_API_URL ||
  (import.meta.env.DEV ? '/api/contact' : '')
).replace(/\/$/, '');

export class ContactApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export async function contactRequest<T>(
  path: string,
  session?: ContactSession,
  body?: unknown,
): Promise<T> {
  if (!contactApiBase) throw new ContactApiError('unavailable', 503);
  const response = await fetch(contactApiBase + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: {
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body), keepalive: true } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ContactApiError(error.error || 'unavailable', response.status);
  }
  return response.json();
}

export const getContactConfiguration = () =>
  contactRequest<ContactConfiguration>('/config');
export const restoreConversation = (session: ContactSession) =>
  contactRequest<ContactView>('/conversations', session, {
    id: session.id,
    language: session.language,
    topic: session.initialTopic,
    noticeVersion: '2026-12-07-v1',
  });
