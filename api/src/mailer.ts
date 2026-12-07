import { EmailClient } from '@azure/communication-email';
import type { ContactMailer, Conversation } from './core.js';

export { contactEmail } from './email-template.js';
import { contactEmail } from './email-template.js';

export function emailTranscript(document: Conversation) {
  return contactEmail(document).plainText;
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
        content: contactEmail(document),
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
