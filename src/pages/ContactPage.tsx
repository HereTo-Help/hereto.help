import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, TextArea } from '@radix-ui/themes';
import {
  Check,
  CircleCheck,
  ClipboardList,
  LockKeyhole,
  MessageCircle,
  Send,
} from 'lucide-react';
import { PageIntro } from '../components/SharedSections';
import { SiteLink } from '../components/SiteLink';
import { getSiteContent } from '../services/content';
import { useContactChat } from '../hooks/useContactChat';

export function ContactPage({ initialTopic }: { initialTopic: string }) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage === 'en' ? 'en' : 'de';
  const copy = getSiteContent().contactChat;
  const chat = useContactChat(initialTopic, language);
  const [text, setText] = useState('');
  const restored = useRef('');
  const transcript = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  useEffect(() => {
    if (chat.session && restored.current !== chat.session.id) {
      restored.current = chat.session.id;
      setText(chat.session.draft);
    }
  }, [chat.session]);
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
    chat.error === 'conversationClosed'
      ? copy.closedUnsent
      : chat.error === 'storage'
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
  const composerLocked = !chat.view || submitted || submissionPending;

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
                    <time dateTime={message.createdAt}>
                      {new Date(message.createdAt).toLocaleTimeString(
                        language === 'de' ? 'de-CH' : 'en',
                        { hour: '2-digit', minute: '2-digit' },
                      )}
                    </time>
                  </article>
                ))}
                {pending.map((message) => (
                  <article
                    className="chat-bubble visitor pending"
                    key={message.id}
                  >
                    <strong>{copy.visitor}</strong>
                    <p>{message.text}</p>
                    <small>
                      {submitted ? copy.closedUnsent : copy.pending}
                    </small>
                  </article>
                ))}
              </div>
              <p className="chat-status" role="status">
                {pending.length
                  ? submitted
                    ? copy.closedUnsent
                    : copy.pending
                  : chat.view?.agentUnavailable
                    ? copy.agentUnavailable
                    : chat.view?.processing
                      ? copy.thinking
                      : chat.view
                        ? copy.saved
                        : copy.starting}
              </p>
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
                    <small>
                      {chat.view.lead.delivery === 'accepted'
                        ? copy.deliveryAccepted
                        : copy.deliveryQueued}
                    </small>
                  </div>
                </section>
              )}
              <div className="chat-composer">
                <label htmlFor="contact-message">{copy.message}</label>
                <TextArea
                  id="contact-message"
                  value={text}
                  disabled={composerLocked || chat.busy}
                  maxLength={2000}
                  rows={3}
                  placeholder={
                    !chat.view
                      ? copy.starting
                      : composerLocked
                        ? copy.closedPlaceholder
                        : copy.placeholder
                  }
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
                <small
                  className={composerLocked ? 'chat-locked-hint' : undefined}
                >
                  {composerLocked && chat.view && (
                    <LockKeyhole size={14} aria-hidden="true" />
                  )}
                  {!chat.view
                    ? copy.starting
                    : composerLocked
                      ? submitted
                        ? copy.closedPlaceholder
                        : copy.submitting
                      : copy.sendHint}
                </small>
                <div className="chat-actions">
                  <Button
                    size="3"
                    onClick={sendMessage}
                    disabled={!text.trim() || chat.busy || composerLocked}
                  >
                    <Send size={16} />
                    {copy.send}
                  </Button>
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
              {!['storage', 'conversationClosed'].includes(chat.error) && (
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
