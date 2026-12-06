const feedback = ':is(' + [
  '[data-testid="good-response-turn-action-button"]', '[data-testid="bad-response-turn-action-button"]',
  'button[aria-label="Good response" i]', 'button[aria-label="Bad response" i]', 'button[aria-label="Dislike" i]',
  'button[aria-label="Thumbs down" i]', 'button[aria-label="Read aloud" i]'
].join(',') + ')';
const turn = ':is(article,[data-message-id],[data-turn-id],[data-testid^="conversation-turn-"])';
const markdown = ':is(.markdown,.prose,[data-markdown])';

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
  responses: [
    '[data-chatgpt-assistant-response]', '[data-markdown-text-style="assistant-message"]', '[data-message-author-role="assistant"]', '[data-message-role="assistant"]', '[data-turn="assistant"]', '[data-turn-role="assistant"]',
    '[data-message-bubble="assistant"]', '[data-author="assistant"]', '[data-testid="assistant-message"]', '[data-assistant-markdown]', '[data-assistant-markdown-root]',
    '.agent-turn'
  ],
  conversation: {
    path: /^\/(?:g\/[^/]+(?:\/|$))?(?:c\/|$)/,
    responses: [
      // Some conversation layouts expose assistant feedback controls on the turn
      // instead of marking the author on its rendered Markdown.
      `${turn}:has(${feedback}) :is(${markdown},p)`,
      `:is(${markdown},div:has(> :is(p,${markdown}))):has(+ :is(div,footer,[role="toolbar"]) ${feedback})`
    ]
  },
} as const;
