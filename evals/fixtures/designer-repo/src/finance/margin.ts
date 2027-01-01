interface ISale {
  gross: number;
  cost: number;
  gateway: string;
}

const RATES: Record<string, [percent: number, fixed: number]> = {
  stripe: [0.029, 0.3],
  paypal: [0.029, 0.3],
  adyen: [0.012, 0.12],
};

export const margin = ({ gross, cost, gateway }: ISale): number => {
  const [percent, fixed] = RATES[gateway] ?? [0, 0];

  return gross - cost - (gross * percent + fixed);
};
