import { describe, expect, it } from 'vitest';
import {
  emptyContactProfile,
  groundedProfileUpdate,
  isContactReady,
} from './contact-policy';

describe('contact lead eligibility and grounded extraction', () => {
  it('requires all three fields and rejects invalid addresses', () => {
    const profile = {
      ...emptyContactProfile(),
      intent: 'consulting' as const,
      name: 'Alex Beispiel',
      email: 'alex@example.test',
    };
    expect(isContactReady(profile)).toBe(true);
    expect(isContactReady({ ...profile, name: '' })).toBe(false);
    expect(isContactReady({ ...profile, intent: null })).toBe(false);
    expect(isContactReady({ ...profile, email: 'not-an-email' })).toBe(false);
  });

  it('never accepts fabricated contact data or values found only in assistant text', () => {
    const initial = emptyContactProfile();
    const actual = groundedProfileUpdate(
      initial,
      {
        name: { value: 'Alex Beispiel', evidence: 'Ich bin Alex Beispiel.' },
        email: {
          value: 'invented@example.test',
          evidence: 'Ich bin Alex Beispiel.',
        },
        intent: {
          value: 'consulting',
          evidence: 'Ich suche Softwareberatung.',
        },
      },
      ['Ich bin Alex Beispiel.', 'Ich suche Softwareberatung.'],
    );
    expect(actual.name).toBe('Alex Beispiel');
    expect(actual.intent).toBe('consulting');
    expect(actual.email).toBe('');
    expect(isContactReady(actual)).toBe(false);
  });

  it('keeps existing information when a model omits fields and allows evidenced corrections', () => {
    const initial = {
      ...emptyContactProfile(),
      name: 'Alex Beispiel',
      email: 'old@example.test',
    };
    const result = groundedProfileUpdate(
      initial,
      {
        email: {
          value: 'new@example.test',
          evidence: 'Bitte neu: new@example.test',
        },
        budget: null,
      },
      ['Bitte neu: new@example.test'],
    );
    expect(result.name).toBe('Alex Beispiel');
    expect(result.email).toBe('new@example.test');
  });
});
