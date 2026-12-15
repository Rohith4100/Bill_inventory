import { formatDateTimeIST, formatINR, formatStock } from '../../lib/format';

export default function PrintableReceipt({ bill }) {
  if (!bill) return null;

  return (
    <div className="print-only mx-auto max-w-md bg-white p-4 text-black text-xs leading-normal">
      <div className="border-b border-dashed border-black pb-3 text-center">
        <h1 className="text-lg font-bold tracking-wide uppercase">HardwareHub</h1>
        <p className="text-[11px]">Sri Ganesh Hardware &amp; Electricals</p>
        <p className="text-[10px]">MG Road, Bengaluru - 560001 | GSTIN: 29AABCU9603R1ZM</p>
        <p className="mt-1 text-[11px] font-semibold">TAX INVOICE / RETAIL BILL</p>
      </div>

      <div className="my-2.5 space-y-1 border-b border-dashed border-black pb-2.5 text-[11px]">
        <div className="flex justify-between">
          <span className="font-medium">Bill No:</span>
          <span className="font-bold">{bill.billNumber}</span>
        </div>
        <div className="flex justify-between">
          <span className="font-medium">Date:</span>
          <span>{formatDateTimeIST(bill.createdAt)}</span>
        </div>
        <div className="flex justify-between">
          <span className="font-medium">Customer:</span>
          <span>{bill.customerName || 'Walk-in Customer'}</span>
        </div>
        <div className="flex justify-between">
          <span className="font-medium">Status:</span>
          <span className="font-semibold">{bill.status}</span>
        </div>
      </div>

      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1 font-semibold">Item</th>
            <th className="py-1 text-right font-semibold">Qty</th>
            <th className="py-1 text-right font-semibold">Rate</th>
            <th className="py-1 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {bill.items?.map((item, idx) => (
            <tr key={`${item.productId}-${idx}`} className="border-b border-dotted border-gray-400">
              <td className="py-1 pr-2">{item.productName}</td>
              <td className="py-1 text-right whitespace-nowrap">
                {formatStock(item.quantity, item.unit)}
              </td>
              <td className="py-1 text-right whitespace-nowrap">{formatINR(item.sellingPrice)}</td>
              <td className="py-1 text-right font-medium whitespace-nowrap">
                {formatINR(item.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 space-y-1 border-t border-black pt-2 text-[11px]">
        <div className="flex justify-between">
          <span>Subtotal (Excl. GST)</span>
          <span>{formatINR(bill.subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>GST ({bill.gstRate ?? 18}%)</span>
          <span>{formatINR(bill.gstAmount)}</span>
        </div>
        <div className="flex justify-between border-t border-dashed border-black pt-1.5 text-sm font-bold">
          <span>Grand Total</span>
          <span>{formatINR(bill.grandTotal)}</span>
        </div>
      </div>

      {bill.status === 'RETURNED' && bill.returnedAt && (
        <div className="mt-2 border border-black p-1.5 text-center font-bold uppercase">
          Returned on {formatDateTimeIST(bill.returnedAt)}
        </div>
      )}

      <div className="mt-4 border-t border-dashed border-black pt-2 text-center text-[10px]">
        <p className="font-medium">Thank you for your business!</p>
        <p>Goods once sold can be returned with original bill only.</p>
      </div>
    </div>
  );
}
