const messages = {
  'order.heading': 'Your order',
  'order.retry': 'Retry',
};

/** Returns the English text for a message key, or the key when it has none. */
export function t(key) {
  return messages[key] ?? key;
}
