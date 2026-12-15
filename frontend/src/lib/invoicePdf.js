import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  SHOP_CONFIG,
  formatDateTimeIST,
  formatRs,
  formatStock,
} from './format';

export function createInvoicePdfDoc(bill) {
  if (!bill) {
    throw new Error('Bill data is required to generate PDF');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Header Banner
  doc.setFillColor(15, 23, 42); // dark navy #0f172a
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(SHOP_CONFIG.brand, margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(SHOP_CONFIG.name, margin, 20);
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${SHOP_CONFIG.address} | ${SHOP_CONFIG.contact}`, margin, 25.5);
  doc.text(`GSTIN: ${SHOP_CONFIG.gstin}`, margin, 30);

  // Invoice Title on Right of Header
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const titleText = bill.status === 'RETURNED' ? 'TAX INVOICE (RETURNED)' : 'TAX INVOICE';
  doc.text(titleText, pageWidth - margin, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(bill.billNumber || '—', pageWidth - margin, 22, { align: 'right' });

  // Bill Metadata Grid
  let y = 42;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);

  const leftMeta = [
    ['Bill Number:', bill.billNumber || '—'],
    ['Date & Time:', formatDateTimeIST(bill.createdAt)],
    ['Customer:', bill.customerName || 'Walk-in Customer'],
  ];

  const rightMeta = [
    ['Counter:', bill.counterName || 'Legacy Bill'],
    ['Billed By:', bill.billedBy?.displayName || 'Not Recorded'],
    ['Bill Status:', bill.status || 'COMPLETED'],
  ];

  leftMeta.forEach(([label, val], i) => {
    const rowY = y + i * 5.5;
    doc.setFont('helvetica', 'bold');
    doc.text(label, margin, rowY);
    doc.setFont('helvetica', 'normal');
    doc.text(String(val), margin + 28, rowY);
  });

  rightMeta.forEach(([label, val], i) => {
    const rowY = y + i * 5.5;
    const colX = pageWidth / 2 + 8;
    doc.setFont('helvetica', 'bold');
    doc.text(label, colX, rowY);
    doc.setFont('helvetica', 'normal');
    if (label === 'Bill Status:' && val === 'RETURNED') {
      doc.setTextColor(220, 38, 38);
      doc.setFont('helvetica', 'bold');
    }
    doc.text(String(val), colX + 26, rowY);
    doc.setTextColor(15, 23, 42);
  });

  y += 20;

  // Items Table
  const tableRows = (bill.items || []).map((item, idx) => [
    String(idx + 1),
    item.productName,
    formatStock(item.quantity),
    item.unit,
    formatRs(item.sellingPrice),
    formatRs(item.lineTotal),
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 20 },
    head: [['S.No', 'Product Name', 'Qty', 'Unit', 'Unit Price', 'Line Total']],
    body: tableRows,
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      1: { halign: 'left' },
      2: { halign: 'right', cellWidth: 18 },
      3: { halign: 'center', cellWidth: 18 },
      4: { halign: 'right', cellWidth: 32 },
      5: { halign: 'right', cellWidth: 34, fontStyle: 'bold' },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  let finalY = doc.lastAutoTable.finalY + 8;

  // Ensure enough space for totals + payment block + thank you note
  const requiredBlockHeight = bill.status === 'RETURNED' ? 68 : 54;
  if (finalY + requiredBlockHeight > pageHeight - 18) {
    doc.addPage();
    finalY = 20;
  }

  // Left: Payment Details Box
  const boxWidth = contentWidth * 0.54;
  const payment = bill.payment;
  const paymentRows = payment
    ? [
        ['Payment Method:', payment.method],
        ...(payment.provider ? [['Provider:', payment.provider]] : []),
        ...(payment.transactionReference
          ? [['Txn Reference:', payment.transactionReference]]
          : []),
        ['Amount Received:', formatRs(payment.amountReceived)],
        ...(payment.method === 'CASH'
          ? [['Change Returned:', formatRs(payment.changeReturned || 0)]]
          : []),
        ['Payment Status:', payment.status || 'PAID'],
      ]
    : [['Payment Info:', 'Not Recorded (Legacy Bill)']];

  const paymentBoxHeight = Math.max(28, paymentRows.length * 5.2 + 10);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, finalY, boxWidth, paymentBoxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Payment Details', margin + 4, finalY + 6);

  doc.setFontSize(8.2);
  paymentRows.forEach(([k, v], idx) => {
    const py = finalY + 11.5 + idx * 5;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(k, margin + 4, py);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(v), margin + 36, py);
  });

  // Right: Totals Summary Box
  const totalsX = margin + boxWidth + 6;
  const totalsWidth = contentWidth - boxWidth - 6;
  const hasOffer = Number(bill.offerPercent) > 0 && Number(bill.offerAmount) > 0;
  const totalsBoxHeight = hasOffer ? 41 : 30;

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(totalsX, finalY, totalsWidth, totalsBoxHeight, 2, 2, 'FD');

  let ty = finalY + 7;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal (Excl. GST):', totalsX + 4, ty);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRs(bill.subtotal), totalsX + totalsWidth - 4, ty, { align: 'right' });

  if (hasOffer) {
    ty += 6;
    doc.setTextColor(5, 150, 105);
    doc.text(`Offer (${bill.offerPercent}%):`, totalsX + 4, ty);
    doc.text(`-${formatRs(bill.offerAmount)}`, totalsX + totalsWidth - 4, ty, {
      align: 'right',
    });

    ty += 6;
    doc.setTextColor(71, 85, 105);
    doc.text('Taxable Subtotal:', totalsX + 4, ty);
    doc.setTextColor(15, 23, 42);
    doc.text(
      formatRs(bill.taxableSubtotal ?? bill.subtotal - bill.offerAmount),
      totalsX + totalsWidth - 4,
      ty,
      { align: 'right' }
    );
  }

  ty += 6.5;
  doc.setTextColor(71, 85, 105);
  doc.text(`GST (${bill.gstRate ?? 18}%):`, totalsX + 4, ty);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRs(bill.gstAmount), totalsX + totalsWidth - 4, ty, { align: 'right' });

  ty += 3.5;
  doc.setDrawColor(203, 213, 225);
  doc.line(totalsX + 4, ty, totalsX + totalsWidth - 4, ty);

  ty += 7.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Grand Total:', totalsX + 4, ty);
  doc.setTextColor(37, 99, 235);
  doc.text(formatRs(bill.grandTotal), totalsX + totalsWidth - 4, ty, {
    align: 'right',
  });

  let afterBoxesY = finalY + Math.max(paymentBoxHeight, totalsBoxHeight) + 6;

  // Return notice if RETURNED
  if (bill.status === 'RETURNED') {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(252, 165, 165);
    doc.roundedRect(margin, afterBoxesY, contentWidth, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(185, 28, 28);
    doc.text(
      `BILL RETURNED ON ${formatDateTimeIST(bill.returnedAt)} | Refund Status: ${
        bill.refund?.status || 'MANUAL_PENDING'
      } (${formatRs(bill.refund?.amount ?? bill.grandTotal)})`,
      margin + 4,
      afterBoxesY + 6
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      bill.refund?.note || 'Manual refund handling required at counter.',
      margin + 4,
      afterBoxesY + 11
    );
    afterBoxesY += 18;
  }

  // Thank-you message
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.text(
    'Thank you for shopping at HardwareHub! Goods once sold can be returned with original bill only.',
    pageWidth / 2,
    afterBoxesY + 4,
    { align: 'center' }
  );

  // Page Numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: 'right' }
    );
    doc.text(
      `${SHOP_CONFIG.brand} — ${bill.billNumber}`,
      margin,
      pageHeight - 8
    );
  }

  return doc;
}

export function downloadBillPdf(bill) {
  const doc = createInvoicePdfDoc(bill);
  const filename = `HardwareHub-${bill.billNumber || 'Invoice'}.pdf`;
  doc.save(filename);
  return filename;
}
