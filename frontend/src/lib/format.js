export const COUNT_UNITS = ['piece', 'box', 'bag', 'set', 'pair', 'roll'];
export const DECIMAL_UNITS = ['kg', 'meter', 'feet', 'litre'];
export const ALLOWED_UNITS = [...COUNT_UNITS, ...DECIMAL_UNITS];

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

export function calculateCartTotals(cartItems) {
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

  const gstAmountPaise = Math.round((subtotalPaise * 18) / 100);
  const grandTotalPaise = subtotalPaise + gstAmountPaise;

  return {
    lines,
    subtotal: subtotalPaise / 100,
    gstAmount: gstAmountPaise / 100,
    grandTotal: grandTotalPaise / 100,
  };
}
