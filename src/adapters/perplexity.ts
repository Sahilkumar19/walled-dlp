export const perplexity = {
  name: 'Perplexity',
  origin: 'https://www.perplexity.ai',
  editors: ['#ask-input', '[data-lexical-editor="true"][contenteditable="true"]', 'textarea[placeholder*="Ask" i]', 'textarea[placeholder*="follow" i]'],
  send: ['button[aria-label="Submit"]', 'button[aria-label="Send"]', '[data-testid="submit-button"]', 'button[type="submit"]'],
  sendLabels: ['Submit', 'Send', 'Ask'],
  responses: ['[data-testid="answer"]', '[data-testid="answer-content"]', '[data-message-author-role="assistant"]', '[data-workflow-items] [data-renderer]:not([class~="group/user-bubble"] *)'],
  conversation: { path: /^\/(?:search|session)\//, responses: ['.prose:not([contenteditable]):not([contenteditable] *)'] },
} as const;
