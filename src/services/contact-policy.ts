import type { ContactIntent, ContactProfile } from '../types/contact.js';

export const contactIntents: ContactIntent[] = [
  'consulting',
  'ai',
  'project',
  'sponsorship',
  'contribution',
  'beta',
  'other',
];

export const contactDetailKeys = [
  'organisation',
  'project',
  'goal',
  'situation',
  'budget',
  'timeline',
  'expertise',
  'availability',
] as const;

export const emptyContactProfile = (): ContactProfile => ({
  intent: null,
  name: '',
  email: '',
  details: {},
});

export function isContactReady(profile: ContactProfile) {
  return Boolean(
    profile.intent &&
    contactIntents.includes(profile.intent) &&
    profile.name.trim().length >= 2 &&
    profile.name.length <= 120 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email) &&
    profile.email.length <= 254,
  );
}

export interface EvidencedValue {
  value: string;
  evidence: string;
}

// A model may suggest fields; only values grounded in a visitor message survive.
// Evidence also stays available for the immutable profile-change audit trail.
export function groundedProfileUpdate(
  current: ContactProfile,
  proposed: Record<string, EvidencedValue | null>,
  visitorMessages: string[],
): ContactProfile {
  const next = { ...current, details: { ...current.details } };
  for (const [key, field] of Object.entries(proposed)) {
    if (
      !field ||
      typeof field.value !== 'string' ||
      typeof field.evidence !== 'string'
    )
      continue;
    const value = field.value.trim();
    const evidence = field.evidence.trim();
    if (
      !value ||
      !evidence ||
      !visitorMessages.some((text) => text.includes(evidence))
    )
      continue;
    if (key === 'intent') {
      if (contactIntents.includes(value as ContactIntent))
        next.intent = value as ContactIntent;
    } else if (key === 'name') {
      if (evidence.includes(value) && value.length >= 2 && value.length <= 120)
        next.name = value;
    } else if (key === 'email') {
      if (
        evidence.includes(value) &&
        value.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      )
        next.email = value;
    } else if (
      contactDetailKeys.includes(key as (typeof contactDetailKeys)[number])
    ) {
      if (value.length <= 1500 && evidence.includes(value))
        next.details[key] = value;
    }
  }
  return next;
}

export function intentFromTopic(topic: string): ContactIntent | null {
  if (topic.includes('sponsorship') || topic === 'support')
    return 'sponsorship';
  if (topic.includes('beta-testing') || topic === 'testing') return 'beta';
  if (
    topic.startsWith('recruitment:') ||
    ['expertise', 'experience'].includes(topic)
  )
    return 'contribution';
  if (topic === 'service:ai-consulting') return 'ai';
  if (topic === 'services' || topic.startsWith('service:')) return 'consulting';
  if (
    topic.startsWith('support:') ||
    [
      'family-butler',
      'meet-for-real',
      'safe-steps',
      'stammbeiz-li',
      'digital-media-parenting',
    ].includes(topic)
  )
    return 'project';
  return null;
}
