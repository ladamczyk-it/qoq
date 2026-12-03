export const invoiceLine = (label: string, cents: number): string =>
  `${label}: ${(cents / 100).toFixed(2)}`;
