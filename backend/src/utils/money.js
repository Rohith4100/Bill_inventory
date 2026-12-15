export const COUNT_UNITS = ['piece', 'box', 'bag', 'set', 'pair', 'roll'];
export const DECIMAL_UNITS = ['kg', 'meter', 'feet', 'litre'];
export const ALLOWED_UNITS = [...COUNT_UNITS, ...DECIMAL_UNITS];

export const GST_RATE = 18;

export function isCountUnit(unit) {
  return COUNT_UNITS.includes(unit);
}

export function toPaise(rupees) {
  return Math.round(Number(rupees) * 100);
}

export function fromPaise(paise) {
  return Math.round(paise) / 100;
}

export function roundToTwo(value) {
  return Math.round(Number(value) * 100) / 100;
}

export function roundToThree(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

export function buildNormalizedProductKey(name, category, unit) {
  const normName = String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return `${normName}::${String(category || '').trim()}::${String(unit || '').trim()}`;
}

/**
 * Computes line total, subtotal, optional offer (before GST), taxable subtotal,
 * GST (18%), and grand total using integer paise arithmetic.
 */
export function calculateBillAmounts(itemsWithPrice, offerPercent = 0) {
  let subtotalPaise = 0;

  const computedItems = itemsWithPrice.map((item) => {
    const unitPricePaise = toPaise(item.sellingPrice);
    const lineTotalPaise = Math.round(item.quantity * unitPricePaise);
    subtotalPaise += lineTotalPaise;

    return {
      ...item,
      sellingPrice: fromPaise(unitPricePaise),
      lineTotal: fromPaise(lineTotalPaise),
    };
  });

  const normalizedOffer = roundToTwo(Math.max(0, Math.min(100, Number(offerPercent) || 0)));
  const offerAmountPaise =
    normalizedOffer > 0 ? Math.round((subtotalPaise * normalizedOffer) / 100) : 0;
  const taxableSubtotalPaise = Math.max(0, subtotalPaise - offerAmountPaise);
  const gstAmountPaise = Math.round((taxableSubtotalPaise * GST_RATE) / 100);
  const grandTotalPaise = taxableSubtotalPaise + gstAmountPaise;

  return {
    items: computedItems,
    subtotal: fromPaise(subtotalPaise),
    offerPercent: normalizedOffer,
    offerAmount: fromPaise(offerAmountPaise),
    taxableSubtotal: fromPaise(taxableSubtotalPaise),
    gstRate: GST_RATE,
    gstAmount: fromPaise(gstAmountPaise),
    grandTotal: fromPaise(grandTotalPaise),
  };
}
