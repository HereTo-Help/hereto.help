import type { ContactSession } from '../types/contact';

const DATABASE = 'hereto-contact-v1';
const KEY = 'current';
const MAX_AGE = 7 * 86400_000;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore('sessions');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('storage'));
    request.onblocked = () => reject(new Error('storage'));
  });
}

// Each update re-reads inside a single read/write transaction, preventing a
// pending send acknowledgement from erasing a draft or another queued message.
export async function updateContactSession(
  change: (current: ContactSession | null) => ContactSession | null,
): Promise<ContactSession | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('sessions', 'readwrite');
    const store = transaction.objectStore('sessions');
    let result: ContactSession | null = null;
    const request = store.get(KEY);
    request.onsuccess = () => {
      const current = request.result as ContactSession | undefined;
      result = change(
        current && Date.now() - Date.parse(current.updatedAt) < MAX_AGE
          ? current
          : null,
      );
      if (result) store.put(result, KEY);
      else store.delete(KEY);
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(result);
    };
    transaction.onerror = () => {
      database.close();
      reject(new Error('storage'));
    };
    transaction.onabort = () => {
      database.close();
      reject(new Error('storage'));
    };
  });
}

export const readContactSession = () =>
  updateContactSession((current) => current);

export function createContactSession(
  language: 'de' | 'en',
  initialTopic: string,
): ContactSession {
  const token = [...crypto.getRandomValues(new Uint8Array(32))]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
  const at = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    token,
    language,
    initialTopic,
    createdAt: at,
    updatedAt: at,
    draft: '',
    outbox: [],
  };
}
