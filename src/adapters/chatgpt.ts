export const chatgpt = {
  name: 'ChatGPT',
  origin: 'https://chatgpt.com',
  editors: [
    '#prompt-textarea', '#mobile-composer-prompt', 'form[data-chatgpt-composer] [data-composer-markdown][contenteditable="true"]',
    'textarea[placeholder="Ask ChatGPT"]', 'textarea[data-testid="edit-message-input"]', '[data-message-author-role="user"] textarea',
    'textarea[name="prompt-textarea"]'
  ],
  send: ['[data-testid="send-button"]', '#composer-submit-button', 'button[aria-label="Send prompt"]', 'button[aria-label="Send message"]', 'form[data-chatgpt-composer] button[aria-label="Send"]'],
  sendLabels: ['Send', 'Submit', 'Save & Submit', 'Save and submit'],
  responses: ['[data-message-author-role="assistant"]', '[data-message-role="assistant"] [data-assistant-markdown]', '[data-assistant-markdown-root]'],
} as const;
