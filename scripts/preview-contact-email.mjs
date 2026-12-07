import { mkdirSync, writeFileSync } from 'node:fs';
import { contactEmail } from '../api/dist/api/src/email-template.js';
const directory = new URL('../tmp/contact-email-preview/', import.meta.url);
mkdirSync(directory, { recursive: true });
const profile = {
  name: 'Alex Beispiel',
  email: 'alex@example.test',
  intent: 'consulting',
  details: {
    Organisation: 'Beispielverein (synthetische Vorschau)',
    Ziel: 'Termine nur einmal erfassen und die gemeinsame Planung vereinfachen.',
  },
};
const document = {
  id: '00000000-0000-4000-8000-000000000001',
  language: 'de',
  topic: 'Softwareberatung',
  createdAt: '2026-12-07T12:00:00Z',
  updatedAt: '2026-12-07T12:05:00Z',
  capturedAt: '2026-12-07T12:02:00Z',
  submittedAt: '2026-12-07T12:05:00Z',
  revision: 6,
  profile,
  messages: [
    {
      id: 'demo-1',
      sequence: 1,
      role: 'assistant',
      text: 'Hallo! Was möchtest du mit Here to Help besprechen?',
      createdAt: '2026-12-07T12:00:00Z',
    },
    {
      id: 'demo-2',
      sequence: 2,
      role: 'user',
      text: 'Ich bin Alex Beispiel vom Beispielverein. Unsere Termine werden in Excel und im Kalender doppelt gepflegt.\nWir suchen Beratung, wie wir das vereinfachen können.',
      createdAt: '2026-12-07T12:01:00Z',
    },
    {
      id: 'demo-3',
      sequence: 3,
      role: 'assistant',
      text: 'Wo entstehen heute die doppelten Einträge und wer ist an der Planung beteiligt?',
      createdAt: '2026-12-07T12:02:00Z',
    },
    {
      id: 'demo-4',
      sequence: 4,
      role: 'user',
      text: 'Drei freiwillige Helfer koordinieren die Termine. Meine Kontaktadresse ist alex@example.test.\nDies ist ausschliesslich eine synthetische Vorschau.',
      createdAt: '2026-12-07T12:03:00Z',
    },
  ],
  audit: [{ at: '2026-12-07T12:03:00Z', operation: 'demo-4', profile }],
};
for (const language of ['de', 'en']) {
  const email = contactEmail({ ...document, language });
  writeFileSync(new URL(`${language}.html`, directory), email.html);
  writeFileSync(new URL(`${language}.txt`, directory), email.plainText);
}
console.log(
  'Synthetic email previews: tmp/contact-email-preview/de.html and en.html (no email sent).',
);
