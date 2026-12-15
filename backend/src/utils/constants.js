export const PRODUCT_CATEGORIES = [
  'Hand Tools',
  'Power Tools',
  'Plumbing',
  'Electrical',
  'Construction',
  'Fasteners',
  'Painting',
  'Adhesives',
  'Safety Equipment',
];

export const PAYMENT_METHODS = ['CASH', 'UPI', 'WALLET'];

export const UPI_PROVIDERS = [
  'PhonePe',
  'Google Pay',
  'Paytm',
  'BHIM',
  'Other UPI Apps',
];

export const WALLET_PROVIDERS = [
  'Paytm Wallet',
  'PhonePe Wallet',
  'Amazon Pay',
  'Mobikwik',
  'Other Wallet',
];

export const DEFAULT_PRODUCT_IMAGE = '/images/products/placeholder.svg';

export function isValidImageUrl(url) {
  if (!url) return true;
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/images/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
