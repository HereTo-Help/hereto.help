import type { Conversation } from './core.js';
import copies from './email-template-copy.json' with { type: 'json' };
import deSite from '../../src/locales/de/site.json' with { type: 'json' };
import enSite from '../../src/locales/en/site.json' with { type: 'json' };

// Every visitor/model-supplied value is text, never trusted HTML or a URL.
const escape = (value: string | number) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!,
  );
const multiline = (value: string) => escape(value).replace(/\r?\n/g, '<br>');

export function contactEmail(document: Conversation) {
  const copy = copies[document.language];
  const intents = (document.language === 'en' ? enSite : deSite).contactChat
    .intents;
  const status = document.submittedAt
    ? copy.submitted
    : document.capturedAt
      ? copy.captured
      : copy.incomplete;
  const date = (value: string) => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? value
      : new Intl.DateTimeFormat(
          document.language === 'en' ? 'en-GB' : 'de-CH',
          {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Europe/Zurich',
          },
        ).format(parsed);
  };
  const profile = document.profile;
  const fields = [
    [copy.name, profile.name || copy.open],
    [copy.email, profile.email || copy.open],
    [copy.intent, profile.intent ? intents[profile.intent] : copy.open],
    [copy.topic, document.topic || copy.general],
    [copy.created, date(document.createdAt)],
    [copy.updated, date(document.updatedAt)],
  ];
  const details = Object.entries(profile.details);
  const row = ([label, value]: string[]) =>
    `<tr><th scope="row" align="left" valign="top" width="32%" style="padding:10px 12px 10px 0;border-bottom:1px solid #e1e9e7;color:#526963;font-size:13px;font-weight:normal;overflow-wrap:anywhere">${escape(label)}</th><td valign="top" style="padding:10px 0;border-bottom:1px solid #e1e9e7;color:#183c32;font-size:14px;overflow-wrap:anywhere;word-break:break-word">${multiline(value)}</td></tr>`;
  const heading = (title: string) =>
    `<h2 style="margin:28px 0 14px;font-size:18px;line-height:1.4;color:#183c32">${escape(title)}</h2>`;
  const table = (values: string[][]) =>
    `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;table-layout:fixed">${values.map(row).join('')}</table>`;
  const messages = document.messages
    .map((message) => {
      const visitor = message.role === 'user';
      return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:14px;table-layout:fixed"><tr><td style="padding:16px;border:1px solid ${visitor ? '#c7e4df' : '#e1e9e7'};border-left:4px solid ${visitor ? '#007f73' : '#f4c542'};border-radius:8px;background:${visitor ? '#eef7f4' : '#ffffff'};overflow-wrap:anywhere;word-break:break-word"><p style="margin:0 0 10px;font-size:12px;color:#526963"><strong>${escape(visitor ? copy.visitor : copy.assistant)}</strong> · ${escape(date(message.createdAt))} · #${message.sequence}</p><p style="margin:0;font-size:14px;line-height:1.7;color:#183c32">${multiline(message.text)}</p></td></tr></table>`;
    })
    .join('');
  const audit = document.audit
    .map((event) => {
      const sequence = document.messages.find(
        (message) => message.id === event.operation,
      )?.sequence;
      const reference = sequence ? '#' + sequence : event.operation;
      return (
        '<p style="margin:20px 0 6px;color:#526963;font-size:12px;overflow-wrap:anywhere;word-break:break-word">' +
        escape(date(event.at)) +
        ' · ' +
        escape(copy.message) +
        ' ' +
        escape(reference) +
        '</p>' +
        table([
          [copy.name, event.profile.name || copy.open],
          [copy.email, event.profile.email || copy.open],
          [
            copy.intent,
            event.profile.intent ? intents[event.profile.intent] : copy.open,
          ],
          ...Object.entries(event.profile.details),
        ])
      );
    })
    .join('');
  const plainText = [
    `Here to Help · ${copy.title}`,
    status,
    '',
    ...fields.map(([label, value]) => `${label}: ${value}`),
    ...(details.length
      ? ['', copy.details, ...details.map(([key, value]) => `${key}: ${value}`)]
      : []),
    '',
    profile.email ? copy.reply : copy.noReply,
    '',
    copy.dialogue,
    ...document.messages.flatMap((message) => [
      '',
      `#${message.sequence} · ${date(message.createdAt)} · ${message.role === 'user' ? copy.visitor : copy.assistant}`,
      message.text,
    ]),
    ...(document.messages.length ? [] : [copy.empty]),
    '',
    copy.audit,
    ...document.audit.map(
      (event) =>
        `${date(event.at)} · ${copy.message} ${event.operation}: ${JSON.stringify(event.profile)}`,
    ),
    '',
    `${copy.reference}: ${document.id} · ${copy.revision} ${document.revision}`,
    copy.timezone,
    copy.footer,
  ].join('\n');
  const html = `<!doctype html>
<html lang="${document.language === 'de' ? 'de-CH' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(copy.title)}</title></head>
<body style="margin:0;padding:0;background:#f2f6f4;font-family:Arial,Helvetica,sans-serif;color:#183c32"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="640" cellspacing="0" cellpadding="0" style="width:100%;max-width:640px;background:#ffffff;border:1px solid #dbe6e1;border-radius:12px"><tr><td style="padding:24px;border-bottom:4px solid #f4c542;background:#007f73;border-radius:12px 12px 0 0"><p style="margin:0 0 18px;color:#ffffff;font-size:24px;font-weight:bold">hereto<span style="color:#f4c542">.</span>help</p><h1 style="margin:0;color:#ffffff;font-size:26px;line-height:1.3">${escape(copy.title)}</h1></td></tr>
<tr><td style="padding:24px"><p style="display:inline-block;margin:0 0 16px;padding:6px 10px;background:#eef7f4;border:1px solid #c7e4df;border-radius:6px;color:#007f73;font-size:13px;font-weight:bold">${escape(status)}</p><p style="margin:0 0 14px;font-size:14px;line-height:1.7;color:#526963">${escape(copy.intro)}</p>${table(fields)}${details.length ? heading(copy.details) + table(details) : ''}<p style="margin:18px 0 0;font-size:13px;color:#526963">${escape(profile.email ? copy.reply : copy.noReply)}</p>${heading(copy.dialogue)}${messages || `<p>${escape(copy.empty)}</p>`}${audit ? heading(copy.audit) + audit : ''}</td></tr>
<tr><td style="padding:20px 24px;background:#f8faf9;border-top:1px solid #e1e9e7;color:#526963;font-size:11px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word">${escape(copy.reference)}: ${escape(document.id)} · ${escape(copy.revision)} ${document.revision}<br>${escape(copy.timezone)}<br>${escape(copy.footer)}</td></tr></table></td></tr></table>
</body></html>`;
  // Avoid putting visitor-controlled text or contact details into mail headers.
  return {
    subject: `[Here to Help] ${copy.title} · ${status} · ${document.id} · ${copy.revision} ${document.revision}`,
    plainText,
    html,
  };
}
