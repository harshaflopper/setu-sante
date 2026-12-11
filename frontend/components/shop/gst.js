// Client-side GST preview. Mirrors ss_commit_sale(): prices are MRP-inclusive;
// regular GST splits tax equally into CGST + SGST; composition / unregistered shops charge no tax on the bill.
export const DOC = {
  regular: { en: 'Tax Invoice', kn: 'ತೆರಿಗೆ ಸರಕುಪಟ್ಟಿ' },
  composition: { en: 'Bill of Supply', kn: 'ಸರಬರಾಜು ಬಿಲ್' },
  none: { en: 'Bill', kn: 'ಬಿಲ್' },
};
export const DOC_BY_TYPE = { tax_invoice: DOC.regular, bill_of_supply: DOC.composition, bill: DOC.none };

export function billTotals(lines, gstMode) {
  let total = 0, taxable = 0, tax = 0;
  const out = lines.map((l) => {
    const amount = Math.round(Number(l.qty) * Number(l.rate) * 100) / 100;
    const r = Number(l.gst_rate) || 0;
    const tx = gstMode === 'regular' ? Math.round(amount / (1 + r / 100) * 100) / 100 : amount;
    total += amount; taxable += tx; tax += amount - tx;
    return { ...l, amount, taxable: tx, tax: amount - tx };
  });
  const cgst = Math.round((tax / 2) * 100) / 100;
  return { lines: out, total: Math.round(total * 100) / 100, taxable: Math.round(taxable * 100) / 100, cgst, sgst: Math.round((tax - cgst) * 100) / 100 };
}

/** Tax by rate slab, for the invoice footer. */
export function slabs(lines) {
  const m = {};
  for (const l of lines) {
    const r = Number(l.gst_rate) || 0;
    m[r] = m[r] || { rate: r, taxable: 0, tax: 0 };
    m[r].taxable += Number(l.taxable); m[r].tax += Number(l.tax);
  }
  return Object.values(m).filter((s) => s.rate > 0).sort((a, b) => a.rate - b.rate);
}

export const upiLink = ({ upi, name, amount, note }) =>
  `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name || '')}&am=${Number(amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note || '')}`;
