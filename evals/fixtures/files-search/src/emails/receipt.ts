export const receiptBody = (orderId: string, cents: number): string =>
  `Thanks for order ${orderId}. You paid ${(cents / 100).toFixed(2)}.`;
