import { EmailClient } from '@azure/communication-email';
import type { ContactMailer, Conversation } from './core.js';

export function emailTranscript(document: Conversation) {
  const profile = document.profile;
  return [
    `Anfrage / Dialog: ${document.id}`,
    `Stand: ${document.revision}`,
    `Status: ${document.submittedAt ? 'abgeschickt' : document.capturedAt ? 'Lead automatisch gesichert' : 'unvollständiger Dialog'}`,
    `Erstellt: ${document.createdAt}`,
    `Aktualisiert: ${document.updatedAt}`,
    `Interesse: ${profile.intent || 'noch offen'}`,
    `Name: ${profile.name || 'noch offen'}`,
    `E-Mail: ${profile.email || 'noch offen'}`,
    `Einstieg: ${document.topic || 'allgemein'}`,
    ...Object.entries(profile.details).map(
      ([key, value]) => `${key}: ${value}`,
    ),
    '',
    'VOLLSTÄNDIGER DIALOG',
    ...document.messages.flatMap((message) => [
      `\n#${message.sequence} · ${message.createdAt} · ${message.role === 'user' ? 'Besucher/in' : 'KI-Assistent'}`,
      message.text,
    ]),
    '',
    'VERLAUF DER ERFASSTEN ANGABEN',
    ...document.audit.map(
      (event) =>
        `${event.at} · Nachricht ${event.operation}: ${JSON.stringify(event.profile)}`,
    ),
  ].join('\n');
}

export class AzureContactMailer implements ContactMailer {
  private client: EmailClient;
  constructor(
    connectionString: string,
    private sender: string,
    private recipient: string,
  ) {
    this.client = new EmailClient(connectionString);
  }
  async send(document: Conversation, operationId: string) {
    const abortSignal = AbortSignal.timeout(45_000);
    const poller = await this.client.beginSend(
      {
        senderAddress: this.sender,
        recipients: { to: [{ address: this.recipient }] },
        content: {
          subject: `[Here to Help] ${document.capturedAt ? 'Anfrage' : 'Unvollständiger Dialog'} ${document.id} · Stand ${document.revision}`,
          plainText: emailTranscript(document),
        },
        ...(document.profile.email
          ? {
              replyTo: [
                {
                  address: document.profile.email,
                  displayName: document.profile.name,
                },
              ],
            }
          : {}),
      },
      { operationId, abortSignal },
    );
    const result = await poller.pollUntilDone({ abortSignal });
    if (result.status !== 'Succeeded') throw new Error('mail-not-accepted');
  }
}
