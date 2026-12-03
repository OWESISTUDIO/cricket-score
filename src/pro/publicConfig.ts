export interface ProConfig {
  v: 1;
  issued: number;
  plans: Array<{ days: number; price: string; label: string }>;
  pay: { jazzcash?: string; easypaisa?: string; name?: string; whatsapp?: string };
  note?: string;
  revoked?: string[];
}

export const PRO_PUBLIC_KEY = '02707dc1c85bd5cf5352ef15449dc51b7287830e30d8c648fade82a64519dc1a';
export const PRO_CONFIG_TOPIC = 'cricketwithmoosa/v1/pro-config';
export const DEFAULT_CONFIG: ProConfig = {
  v: 1,
  issued: 0,
  plans: [
    { days: 30, price: 'Rs 500', label: '1 month' },
    { days: 365, price: 'Rs 4,000', label: '1 year' },
  ],
  pay: {},
};
