import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ContactApiError,
  contactRequest,
  getContactConfiguration,
  restoreConversation,
} from '../services/contact-api';
import {
  createContactSession,
  readContactSession,
  updateContactSession,
} from '../services/contact-session';
import type {
  ContactConfiguration,
  ContactSession,
  ContactView,
} from '../types/contact';

export function useContactChat(initialTopic: string, language: 'de' | 'en') {
  const [configuration, setConfiguration] =
    useState<ContactConfiguration | null>(null);
  const [session, setSession] = useState<ContactSession | null>(null);
  const [view, setView] = useState<ContactView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const alive = useRef(false);
  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const sync = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      let current = await readContactSession();
      if (!current) return;
      let remote = await restoreConversation(current);
      // Persisted operations keep their UUID on every retry, including reload.
      for (const operation of current.outbox) {
        if (
          remote.lead?.submittedAt &&
          operation.kind === 'message' &&
          !remote.messages.some((message) => message.id === operation.id)
        ) {
          const latest = await readContactSession();
          if (alive.current && latest?.id === remote.id) {
            setSession(latest);
            setView(remote);
            setError('conversationClosed');
          }
          return;
        }
        remote = await contactRequest<ContactView>(
          `/conversations/${current.id}/operations`,
          current,
          { ...operation, language: languageRef.current },
        );
        const acknowledged = operation.id;
        const activeId = current.id;
        current = await updateContactSession((latest) =>
          latest && latest.id === activeId
            ? {
                ...latest,
                outbox: latest.outbox.filter(
                  (item) => item.id !== acknowledged,
                ),
              }
            : latest,
        );
        if (!current) return;
      }
      remote = await contactRequest<ContactView>(
        `/conversations/${current.id}`,
        current,
      );
      const latest = await readContactSession();
      if (alive.current && latest?.id === remote.id) {
        setSession(latest);
        setView(remote);
        setError('');
      }
    } catch (failure) {
      if (
        failure instanceof ContactApiError &&
        failure.code === 'conversationClosed'
      ) {
        try {
          const current = await readContactSession();
          if (current) {
            const remote = await contactRequest<ContactView>(
              `/conversations/${current.id}`,
              current,
            );
            const latest = await readContactSession();
            if (alive.current && latest?.id === remote.id) {
              setSession(latest);
              setView(remote);
            }
          }
        } catch {
          /* Keep the rejected message locally; retry the status read later. */
        }
      }
      if (alive.current)
        setError(
          failure instanceof ContactApiError ? failure.code : 'connection',
        );
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    void getContactConfiguration()
      .then(async (config) => {
        if (!alive.current) return;
        setConfiguration(config);
        if (!config.available) return;
        try {
          const stored = await readContactSession();
          if (alive.current) setSession(stored);
        } catch {
          if (alive.current) setError('storage');
          return;
        }
        void sync();
        timer = setInterval(() => void sync(), 2500);
      })
      .catch(() => {
        if (alive.current)
          setConfiguration({
            available: false,
            demo: false,
            noticeVersion: '',
          });
      });
    const online = () => void sync();
    const visibility = () => {
      if (
        document.visibilityState === 'hidden' ||
        document.visibilityState === 'visible'
      )
        void sync();
    };
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      alive.current = false;
      clearInterval(timer);
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [sync]);

  async function start() {
    setBusy(true);
    setError('');
    try {
      const created = createContactSession(language, initialTopic);
      const stored = await updateContactSession(
        (current) => current || created,
      );
      setSession(stored);
      await sync();
    } catch {
      setError('storage');
    } finally {
      setBusy(false);
    }
  }

  async function draft(text: string) {
    try {
      const current = await updateContactSession((value) =>
        value
          ? { ...value, draft: text, updatedAt: new Date().toISOString() }
          : value,
      );
      if (alive.current) setSession(current);
    } catch {
      if (alive.current) setError('storage');
    }
  }

  async function send(kind: 'message' | 'submit', text = '') {
    if (
      view?.lead?.submittedAt ||
      session?.outbox.some((operation) => operation.kind === 'submit')
    )
      return false;
    setBusy(true);
    setError('');
    try {
      const operation = {
        id: crypto.randomUUID(),
        kind,
        text,
        createdAt: new Date().toISOString(),
      };
      const stored = await updateContactSession((current) =>
        current && !current.outbox.some((item) => item.kind === 'submit')
          ? {
              ...current,
              draft: kind === 'message' ? '' : current.draft,
              updatedAt: operation.createdAt,
              outbox: [...current.outbox, operation],
            }
          : current,
      );
      setSession(stored);
      void sync();
      return Boolean(stored?.outbox.some((item) => item.id === operation.id));
    } catch {
      setError('storage');
      return false;
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function forget() {
    // Only clears this device. The server-side enquiry and audit remain intact.
    await updateContactSession(() => null);
    setSession(null);
    setView(null);
    setError('');
  }

  return {
    configuration,
    session,
    view,
    busy,
    error,
    start,
    draft,
    send,
    retry: sync,
    forget,
  };
}
