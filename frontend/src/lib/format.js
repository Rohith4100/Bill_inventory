export const COUNT_UNITS = ['piece', 'box', 'bag', 'set', 'pair', 'roll'];
export const DECIMAL_UNITS = ['kg', 'meter', 'feet', 'litre'];
export const ALLOWED_UNITS = [...COUNT_UNITS, ...DECIMAL_UNITS];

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

export const SHOP_CONFIG = {
  brand: 'HardwareHub',
  name: import.meta.env.VITE_SHOP_NAME || 'Sri Ganesh Hardware & Electricals',
  address: import.meta.env.VITE_SHOP_ADDRESS || '142 MG Road, Bengaluru - 560001, Karnataka',
  contact: import.meta.env.VITE_SHOP_CONTACT || 'Ph: +91 80 2558 4321 | support@hardwarehub.in',
  gstin: import.meta.env.VITE_SHOP_GSTIN || '29AABCU9603R1ZM',
};

export function isCountUnit(unit) {
  return COUNT_UNITS.includes(unit);
}

export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatRs(amount) {
  const num = Number(amount || 0);
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)}`;
}

export function formatStock(value, unit) {
  const num = Number(value || 0);
  const formatted = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatDateIST(dateInput) {
  if (!dateInput) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(dateInput));
}

export function formatDateTimeIST(dateInput) {
  if (!dateInput) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(dateInput));
}

export function getTodayISTLabel() {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
}

export function getISTDateInputValue(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function getStockStatus(stock) {
  const qty = Number(stock || 0);
  if (qty <= 0) {
    return { key: 'out_of_stock', label: 'Out of Stock', variant: 'danger' };
  }
  if (qty < 10) {
    return { key: 'low_stock', label: 'Low Stock', variant: 'warning' };
  }
  return { key: 'in_stock', label: 'In Stock', variant: 'success' };
}

export function calculateCartTotals(cartItems, offerPercent = 0) {
  let subtotalPaise = 0;

  const lines = cartItems.map((item) => {
    const qty = Number(item.quantity) || 0;
    const pricePaise = Math.round(Number(item.sellingPrice) * 100);
    const lineTotalPaise = Math.round(qty * pricePaise);
    subtotalPaise += lineTotalPaise;
    return {
      ...item,
      lineTotal: lineTotalPaise / 100,
    };
  });

  const clampedOffer = Math.max(0, Math.min(100, Number(offerPercent) || 0));
  const normalizedOffer = Math.round(clampedOffer * 100) / 100;
  const offerAmountPaise =
    normalizedOffer > 0 ? Math.round((subtotalPaise * normalizedOffer) / 100) : 0;
  const taxableSubtotalPaise = Math.max(0, subtotalPaise - offerAmountPaise);
  const gstAmountPaise = Math.round((taxableSubtotalPaise * 18) / 100);
  const grandTotalPaise = taxableSubtotalPaise + gstAmountPaise;

  return {
    lines,
    subtotal: subtotalPaise / 100,
    offerPercent: normalizedOffer,
    offerAmount: offerAmountPaise / 100,
    taxableSubtotal: taxableSubtotalPaise / 100,
    gstAmount: gstAmountPaise / 100,
    grandTotal: grandTotalPaise / 100,
  };
}
