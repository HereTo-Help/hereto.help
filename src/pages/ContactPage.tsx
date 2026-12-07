import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@radix-ui/themes';
import {
  Check,
  CircleCheck,
  ClipboardList,
  ArrowUp,
  MessageCircle,
} from 'lucide-react';
import { PageIntro } from '../components/SharedSections';
import { SiteLink } from '../components/SiteLink';
import { getSiteContent } from '../services/content';
import { useContactChat } from '../hooks/useContactChat';
import {
  ContactSendStatus,
  type ContactStatusTone,
} from '../components/ContactSendStatus';

export function ContactPage({ initialTopic }: { initialTopic: string }) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage === 'en' ? 'en' : 'de';
  const copy = getSiteContent().contactChat;
  const chat = useContactChat(initialTopic, language);
  const [text, setText] = useState('');
  const restored = useRef('');
  const transcript = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const followLatest = useRef(true);
  useEffect(() => {
    if (chat.session && restored.current !== chat.session.id) {
      restored.current = chat.session.id;
      setText(chat.session.draft);
    }
  }, [chat.session]);
  useEffect(() => {
    if (input.current) {
      input.current.style.height = 'auto';
      input.current.style.height = `${Math.min(input.current.scrollHeight, 220)}px`;
    }
  }, [text, chat.session?.id]);
  const profile = chat.view?.profile;
  const required = [
    {
      key: 'intent',
      label: copy.intent,
      value: profile?.intent ? copy.intents[profile.intent] : '',
    },
    { key: 'name', label: copy.name, value: profile?.name || '' },
    { key: 'email', label: copy.email, value: profile?.email || '' },
  ];
  const confirmed = new Set(chat.view?.messages.map((message) => message.id));
  const pending =
    chat.session?.outbox.filter(
      (operation) =>
        operation.kind === 'message' && !confirmed.has(operation.id),
    ) || [];
  const lastMessage = chat.view?.messages.at(-1)?.id;
  useEffect(() => {
    if (followLatest.current && transcript.current)
      transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [lastMessage, pending.length]);
  const error =
    chat.error === 'storage'
      ? copy.storageError
      : ['notFound', 'unauthorized'].includes(chat.error)
        ? copy.expired
        : chat.error === 'conversationLimit'
          ? copy.limit
          : chat.error === 'rateLimit'
            ? copy.rateLimit
            : copy.error;
  const canSubmit = Boolean(
    chat.view?.lead &&
    !chat.view.lead.submittedAt &&
    !chat.session?.outbox.some((operation) => operation.kind === 'submit'),
  );
  const submitted = Boolean(chat.view?.lead?.submittedAt);
  const submissionPending = Boolean(
    chat.session?.outbox.some((operation) => operation.kind === 'submit'),
  );
  const composerLocked = !chat.view;
  const messageTone: ContactStatusTone = chat.error
    ? 'error'
    : pending.length
      ? 'pending'
      : chat.view?.agentUnavailable
        ? 'pending'
        : chat.view?.processing || !chat.view
          ? 'processing'
          : 'success';
  const messageStatus = chat.error
    ? copy.statusError
    : pending.length
      ? copy.pending
      : chat.view?.agentUnavailable
        ? copy.agentUnavailable
        : chat.view?.processing
          ? copy.thinking
          : chat.view
            ? copy.saved
            : copy.starting;

  async function resetChat() {
    await chat.forget();
    setText('');
    restored.current = '';
  }

  function sendMessage() {
    if (!text.trim() || chat.busy || composerLocked) return;
    followLatest.current = true;
    const message = text;
    void chat.send('message', message).then((queued) => {
      // Retain the input if local persistence fails, and preserve newer typing.
      if (queued) setText((current) => (current === message ? '' : current));
      if (queued) requestAnimationFrame(() => input.current?.focus());
    });
  }

  return (
    <>
      <PageIntro
        label={language === 'de' ? 'KONTAKT' : 'CONTACT'}
        title={copy.title}
        text={copy.text}
      />
      <section className="container contact-agent">
        <aside className="contact-agent-info">
          <MessageCircle size={32} aria-hidden="true" />
          <h2>{copy.required}</h2>
          <dl className="contact-required">
            {required.map((field) => (
              <div key={field.key}>
                <dt>
                  {field.value && <Check size={16} aria-hidden="true" />}
                  {field.label}
                </dt>
                <dd>{field.value || copy.missing}</dd>
              </div>
            ))}
          </dl>
          <p>{copy.optional}</p>
        </aside>
        <div className="contact-agent-panel">
          {chat.configuration?.demo && (
            <p className="chat-notice chat-demo">{copy.demo}</p>
          )}
          {!chat.configuration ? (
            <p role="status">{copy.loading}</p>
          ) : !chat.configuration.available ? (
            <p role="status" className="chat-notice">
              {copy.unavailable}
            </p>
          ) : !chat.session ? (
            <div className="chat-start">
              <p>{copy.notice}</p>
              <Button
                size="3"
                disabled={chat.busy || chat.error === 'storage'}
                onClick={() => void chat.start()}
              >
                {chat.busy ? copy.starting : copy.start}
              </Button>
            </div>
          ) : (
            <>
              <div
                ref={transcript}
                onScroll={(event) => {
                  const element = event.currentTarget;
                  followLatest.current =
                    element.scrollHeight -
                      element.scrollTop -
                      element.clientHeight <
                    80;
                }}
                className="chat-transcript"
                role="log"
                aria-live="polite"
                aria-label={copy.title}
              >
                {!chat.view?.messages.length && (
                  <p className="chat-bubble assistant">{copy.welcome}</p>
                )}
                {chat.view?.messages.map((message) => (
                  <article
                    className={`chat-bubble ${message.role === 'user' ? 'visitor' : 'assistant'}`}
                    key={message.id}
                  >
                    <strong>
                      {message.role === 'user' ? copy.visitor : copy.assistant}
                    </strong>
                    <p>{message.text}</p>
                    <div className="chat-message-meta">
                      <time dateTime={message.createdAt}>
                        {new Date(message.createdAt).toLocaleTimeString(
                          language === 'de' ? 'de-CH' : 'en',
                          { hour: '2-digit', minute: '2-digit' },
                        )}
                      </time>
                      {message.role === 'user' && (
                        <ContactSendStatus
                          tone="success"
                          text={copy.messageSaved}
                          compact
                        />
                      )}
                    </div>
                  </article>
                ))}
                {pending.map((message) => (
                  <article
                    className="chat-bubble visitor pending"
                    key={message.id}
                  >
                    <strong>{copy.visitor}</strong>
                    <p>{message.text}</p>
                    <ContactSendStatus
                      tone={chat.error ? 'error' : 'pending'}
                      text={copy.messagePending}
                      compact
                    />
                  </article>
                ))}
              </div>
              <div className="chat-status" role="status">
                <ContactSendStatus tone={messageTone} text={messageStatus} />
              </div>
              {chat.view?.lead && (
                <section
                  className="chat-request-status"
                  aria-label={copy.requestStatus}
                  role="status"
                >
                  <div className="chat-request-heading">
                    {submitted ? (
                      <CircleCheck size={22} aria-hidden="true" />
                    ) : (
                      <ClipboardList size={22} aria-hidden="true" />
                    )}
                    <div>
                      <span className="chat-request-label">
                        {copy.requestStatus}
                      </span>
                      <strong>
                        {submitted
                          ? copy.submitted
                          : submissionPending
                            ? copy.submitting
                            : copy.captured}
                      </strong>
                    </div>
                  </div>
                  <div className="chat-request-meta">
                    <small>
                      {copy.reference}: {chat.view.lead.id}
                    </small>
                    <ContactSendStatus
                      tone={
                        chat.view.lead.delivery === 'accepted' &&
                        !pending.length
                          ? 'success'
                          : 'pending'
                      }
                      text={
                        chat.view.lead.delivery === 'accepted' &&
                        !pending.length
                          ? copy.deliveryAccepted
                          : copy.deliveryQueued
                      }
                    />
                  </div>
                </section>
              )}
              <div className="chat-composer">
                <label htmlFor="contact-message">{copy.message}</label>
                <div className="chat-input-shell">
                  <textarea
                    ref={input}
                    id="contact-message"
                    value={text}
                    disabled={composerLocked}
                    maxLength={2000}
                    rows={2}
                    aria-describedby="contact-send-hint"
                    placeholder={!chat.view ? copy.starting : copy.placeholder}
                    onChange={(event) => {
                      setText(event.target.value);
                      void chat.draft(event.target.value);
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === 'Enter' &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        sendMessage();
                      }
                    }}
                  />
                  <div className="chat-input-toolbar">
                    <small id="contact-send-hint">
                      {!chat.view ? copy.starting : copy.sendHint}
                    </small>
                    <Button
                      className="chat-send-button"
                      aria-label={copy.send}
                      title={copy.send}
                      onClick={sendMessage}
                      disabled={!text.trim() || chat.busy || composerLocked}
                    >
                      <ArrowUp size={21} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <div className="chat-actions">
                  {canSubmit && (
                    <Button
                      size="3"
                      variant="outline"
                      onClick={() => void chat.send('submit')}
                      disabled={chat.busy}
                    >
                      {copy.submit}
                    </Button>
                  )}
                  {submitted && pending.length === 0 && !text.trim() && (
                    <Button variant="outline" onClick={() => void resetChat()}>
                      {copy.newEnquiry}
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
          {chat.error && (
            <div className="chat-error" role="alert">
              <p>{error}</p>
              {chat.error !== 'storage' && (
                <Button variant="outline" onClick={() => void chat.retry()}>
                  {copy.retry}
                </Button>
              )}
            </div>
          )}
          <footer className="chat-footer">
            <details className="chat-storage-notice">
              <summary>{copy.privacy}</summary>
              <p>{copy.notice}</p>
              <p>{copy.device}</p>
              <SiteLink className="text-link" href="#/datenschutz">
                {copy.privacy}
              </SiteLink>
            </details>
            {chat.session && (
              <details className="chat-reset">
                <summary>{copy.forget}</summary>
                <p>{copy.forgetHint}</p>
                <Button variant="outline" onClick={() => void resetChat()}>
                  {copy.forget}
                </Button>
              </details>
            )}
          </footer>
        </div>
      </section>
    </>
  );
}
