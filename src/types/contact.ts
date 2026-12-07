export type ContactIntent =
  | 'consulting'
  | 'ai'
  | 'project'
  | 'sponsorship'
  | 'contribution'
  | 'beta'
  | 'other';

export interface ContactMessage {
  id: string;
  sequence: number;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface ContactProfile {
  intent: ContactIntent | null;
  name: string;
  email: string;
  details: Record<string, string>;
}

export interface ContactView {
  id: string;
  messages: ContactMessage[];
  profile: ContactProfile;
  lead: null | {
    id: string;
    capturedAt: string;
    submittedAt: string | null;
    delivery: 'queued' | 'accepted';
  };
  processing: boolean;
  agentUnavailable: boolean;
}

export interface ContactOperation {
  id: string;
  kind: 'message' | 'submit';
  text: string;
  createdAt: string;
}

export interface ContactSession {
  id: string;
  token: string;
  language: 'de' | 'en';
  initialTopic: string;
  createdAt: string;
  updatedAt: string;
  draft: string;
  outbox: ContactOperation[];
}

export interface ContactConfiguration {
  available: boolean;
  demo: boolean;
  noticeVersion: string;
}
