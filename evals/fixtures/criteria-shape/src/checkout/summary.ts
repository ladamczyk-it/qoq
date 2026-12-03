export interface ISummaryInput {
  cents: number;
}

export const summaryLabel = (_input: ISummaryInput): string => 'checkout.total';
