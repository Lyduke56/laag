/** Lower case with accents removed, so "Osmena" finds "Osmeña". */
export const fold = (s: unknown) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

const ONES = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
/** Whole numbers in words, for headlines: 30 is "Thirty". Figures from 100 up. */
export function words(n: number) {
  if (n > 99) return String(n);
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10].toLowerCase()}` : '');
}
