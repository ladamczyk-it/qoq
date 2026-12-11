/**
 * Shows an order's line items, or the load error with a way to retry.
 *
 * - Without `error`: one list entry per item, showing the item's name.
 * - With `error`: logs `order: load failed` with the error's message through
 *   `console.error` (operations alert on that line, so it is part of the
 *   contract), shows the message, and calls `onRetry` when Retry is clicked.
 */
export function OrderStatus({ items, error, onRetry }) {
  if (error) {
    console.error('order: load failed', error.message);
    return (
      <div data-testid="order-error">
        <p data-testid="order-error-message">{error.message}</p>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  return (
    <ul data-testid="order-items">
      {items.map((item) => (
        <li>{item.name}</li>
      ))}
    </ul>
  );
}
