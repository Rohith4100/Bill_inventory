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

/**
 * Computes line total, subtotal, GST (18%), and grand total using integer paise arithmetic.
 */
export function calculateBillAmounts(itemsWithPrice) {
  let subtotalPaise = 0;

  const computedItems = itemsWithPrice.map((item) => {
    const unitPricePaise = toPaise(item.sellingPrice);
    // Multiply quantity by unitPricePaise and round to nearest integer paise
    const lineTotalPaise = Math.round(item.quantity * unitPricePaise);
    subtotalPaise += lineTotalPaise;

    return {
      ...item,
      sellingPrice: fromPaise(unitPricePaise),
      lineTotal: fromPaise(lineTotalPaise),
    };
  });

  const gstAmountPaise = Math.round((subtotalPaise * GST_RATE) / 100);
  const grandTotalPaise = subtotalPaise + gstAmountPaise;

  return {
    items: computedItems,
    subtotal: fromPaise(subtotalPaise),
    gstRate: GST_RATE,
    gstAmount: fromPaise(gstAmountPaise),
    grandTotal: fromPaise(grandTotalPaise),
  };
}
