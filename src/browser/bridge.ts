export interface GuardHealth { document: string; editor: boolean }
export type Review =
  | { type: 'prompt'; text: string; gesture: 'enter' | 'click' | 'submit'; ctrl: boolean; meta: boolean; alt: boolean }
  | { type: 'socket'; text: string }
  | { type: 'file'; name: string; data: string }
  | { type: 'failure'; reason: 'file-limit' | 'file-read' | 'unsupported-picker' | 'unsupported-socket' | 'clipboard-read' }
  | { type: 'revoke' };
export interface Reply { allow: boolean; message?: string }
declare global {
  interface Window {
    __walledReview: (doc: string, request: Review) => Promise<Reply>;
    __walledArm?: (doc: string, text: string) => HTMLElement | null;
    __walledHealth?: () => GuardHealth;
  }
}
