/** Why going live through a connected account did not work, said plainly to the scorer. */
export type AccountReason = 'signin' | 'expired' | 'not-enabled' | 'denied' | 'no-target' | 'network' | 'other';

export class AccountError extends Error {
  constructor(
    readonly reason: AccountReason,
    detail = '',
  ) {
    super(detail || reason);
  }
}

/**
 * The last account problem in full (platform, reason, the service's own words), kept only in
 * memory for Settings → Madad, so a failed live can be understood later. The live screen itself
 * only ever shows the plain line below.
 */
let last: { at: number; text: string } | null = null;
export const lastAccountProblem = () => last;
export const noteProblem = (text: string) => {
  last = { at: Date.now(), text };
};

export function accountText(platform: 'YouTube' | 'Facebook', e: unknown): string {
  last = { at: Date.now(), text: `${platform}: ${e instanceof AccountError ? e.reason : 'error'} — ${e instanceof Error ? e.message : String(e)}` };
  const reason: AccountReason = e instanceof AccountError ? e.reason : e instanceof TypeError ? 'network' : 'other';
  switch (reason) {
    case 'signin':
      return `${platform} se connect nahi hua. "Live ki jagah" mein dobara connect karein.`;
    case 'expired':
      return `${platform} ka login purana ho gaya. "Live ki jagah" mein dobara connect karein.`;
    case 'not-enabled':
      return platform === 'YouTube'
        ? 'Is YouTube channel par live abhi on nahi. YouTube Studio mein live on karein (pehli dafa 24 ghante lagte hain), ya stream key se jayein.'
        : 'Facebook is jagah par live ki ijazat nahi de raha. Profile ke liye 60 din purani profile aur 100 followers chahiye; Page chun kar dekhein.';
    case 'denied':
      return `${platform} ne ijazat nahi di. Connect karte waqt saari ijazatein "Allow" karein.`;
    case 'no-target':
      return 'Facebook par kahan live karna hai (profile ya Page), "Live ki jagah" mein chunein.';
    case 'network':
      return `${platform} tak internet nahi pohncha. Net check karke dobara "Live" dabayein.`;
    default:
      return `${platform} par live shuru nahi ho saka. Dobara koshish karein, ya stream key se jayein.`;
  }
}
