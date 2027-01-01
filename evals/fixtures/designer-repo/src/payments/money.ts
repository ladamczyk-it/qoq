const decimals = (currency: string) => (currency === 'JPY' ? 0 : 2);

export const round = (amount: number, currency: string): number =>
  Number(amount.toFixed(decimals(currency)));

export const minorUnits = (amount: number, currency: string): number =>
  Math.round(amount * 10 ** decimals(currency));

export const decimalString = (amount: number, currency: string): string =>
  amount.toFixed(decimals(currency));
