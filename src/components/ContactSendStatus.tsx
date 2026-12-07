import { AlertCircle, CheckCheck, Clock3, LoaderCircle } from 'lucide-react';

export type ContactStatusTone = 'pending' | 'processing' | 'success' | 'error';

export function ContactSendStatus({
  tone,
  text,
  compact = false,
}: {
  tone: ContactStatusTone;
  text: string;
  compact?: boolean;
}) {
  const Icon =
    tone === 'success'
      ? CheckCheck
      : tone === 'error'
        ? AlertCircle
        : tone === 'processing'
          ? LoaderCircle
          : Clock3;
  return (
    <span className={`chat-send-status ${tone}${compact ? ' compact' : ''}`}>
      <Icon size={compact ? 13 : 15} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
