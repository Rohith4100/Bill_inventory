import { createPortal } from 'react-dom';
import {
  SHOP_CONFIG,
  formatDateTimeIST,
  formatINR,
  formatStock,
} from '../../lib/format';

/**
 * Renders a dedicated A4 portrait printable invoice directly inside document.body
 * via React Portal, completely independent of AppLayout (.no-print) and modal visibility.
 */
export default function PrintableReceipt({ bill }) {
  if (!bill || typeof document === 'undefined') return null;

  const payment = bill.payment;

  return createPortal(
    <div
      id="print-invoice-portal"
      className="print-only bg-white text-slate-900 p-6 text-xs leading-normal"
    >
      {/* Invoice Header */}
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <img
              src="/images/logo.jpg"
              alt="HardwareHub"
              className="h-10 w-10 rounded-lg object-cover"
            />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                {SHOP_CONFIG.brand}
              </h1>
              <p className="text-xs font-medium text-slate-700">{SHOP_CONFIG.name}</p>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-600">{SHOP_CONFIG.address}</p>
          <p className="text-[11px] text-slate-600">
            {SHOP_CONFIG.contact} | GSTIN: {SHOP_CONFIG.gstin}
          </p>
        </div>

        <div className="text-right">
          <div className="text-base font-bold uppercase tracking-wide text-slate-900">
            {bill.status === 'RETURNED' ? 'TAX INVOICE (RETURNED)' : 'TAX INVOICE'}
          </div>
          <div className="mt-1 text-sm font-bold text-blue-700">{bill.billNumber}</div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            {formatDateTimeIST(bill.createdAt)}
          </div>
        </div>
      </div>

      {/* Metadata */}
      <div className="my-4 grid grid-cols-2 gap-4 rounded-lg border border-slate-300 bg-slate-50 p-3 text-[11px]">
        <div className="space-y-1">
          <div>
            <span className="font-semibold text-slate-600">Customer: </span>
            <span className="font-medium text-slate-900">
              {bill.customerName || 'Walk-in Customer'}
            </span>
          </div>
          <div>
            <span className="font-semibold text-slate-600">Bill Status: </span>
            <span
              className={`font-bold ${
                bill.status === 'RETURNED' ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {bill.status}
            </span>
          </div>
        </div>
        <div className="space-y-1 text-right">
          <div>
            <span className="font-semibold text-slate-600">Counter: </span>
            <span className="font-medium text-slate-900">
              {bill.counterName || 'Legacy Bill'}
            </span>
          </div>
          <div>
            <span className="font-semibold text-slate-600">Employee: </span>
            <span className="font-medium text-slate-900">
              {bill.billedBy?.displayName || 'Not Recorded'}
            </span>
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <table className="w-full border-collapse border border-slate-300 text-[11px]">
        <thead>
          <tr className="bg-slate-800 text-white">
            <th className="border border-slate-300 px-2.5 py-2 text-center">S.No</th>
            <th className="border border-slate-300 px-2.5 py-2 text-left">Product Name</th>
            <th className="border border-slate-300 px-2.5 py-2 text-right">Qty</th>
            <th className="border border-slate-300 px-2.5 py-2 text-center">Unit</th>
            <th className="border border-slate-300 px-2.5 py-2 text-right">Rate</th>
            <th className="border border-slate-300 px-2.5 py-2 text-right">Line Total</th>
          </tr>
        </thead>
        <tbody>
          {bill.items?.map((item, idx) => (
            <tr key={`${item.productId}-${idx}`} className="even:bg-slate-50">
              <td className="border border-slate-300 px-2.5 py-1.5 text-center">{idx + 1}</td>
              <td className="border border-slate-300 px-2.5 py-1.5 font-medium">
                {item.productName}
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-right">
                {formatStock(item.quantity)}
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-center">{item.unit}</td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-right">
                {formatINR(item.sellingPrice)}
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-right font-semibold">
                {formatINR(item.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Payment & Totals */}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div className="rounded-lg border border-slate-300 p-3 text-[11px]">
          <div className="mb-1.5 font-bold text-slate-900">Payment Information</div>
          {payment ? (
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">Method:</span>
                <span className="font-semibold">{payment.method}</span>
              </div>
              {payment.provider && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Provider:</span>
                  <span>{payment.provider}</span>
                </div>
              )}
              {payment.transactionReference && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Transaction Ref:</span>
                  <span>{payment.transactionReference}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Amount Received:</span>
                <span>{formatINR(payment.amountReceived)}</span>
              </div>
              {payment.method === 'CASH' && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Change Returned:</span>
                  <span>{formatINR(payment.changeReturned || 0)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Payment Status:</span>
                <span className="font-semibold text-emerald-700">{payment.status || 'PAID'}</span>
              </div>
            </div>
          ) : (
            <div className="text-slate-500">Not Recorded (Legacy Bill)</div>
          )}
        </div>

        <div className="rounded-lg border border-slate-300 p-3 text-[11px] space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-600">Subtotal (Excl. GST)</span>
            <span className="font-medium">{formatINR(bill.subtotal)}</span>
          </div>
          {Number(bill.offerPercent) > 0 && Number(bill.offerAmount) > 0 && (
            <>
              <div className="flex justify-between text-emerald-700">
                <span>Offer ({bill.offerPercent}%)</span>
                <span className="font-medium">-{formatINR(bill.offerAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Taxable Subtotal</span>
                <span className="font-medium">
                  {formatINR(bill.taxableSubtotal ?? bill.subtotal - bill.offerAmount)}
                </span>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">GST ({bill.gstRate ?? 18}%)</span>
            <span className="font-medium">{formatINR(bill.gstAmount)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
            <span>Grand Total</span>
            <span>{formatINR(bill.grandTotal)}</span>
          </div>
        </div>
      </div>

      {bill.status === 'RETURNED' && (
        <div className="mt-4 rounded border border-red-400 bg-red-50 p-2.5 text-center text-[11px] font-semibold text-red-700">
          RETURNED ON {formatDateTimeIST(bill.returnedAt)} &middot; Refund Status:{' '}
          {bill.refund?.status || 'MANUAL_PENDING'} ({formatINR(bill.refund?.amount ?? bill.grandTotal)})
        </div>
      )}

      <div className="mt-6 border-t border-slate-300 pt-3 text-center text-[10px] text-slate-500">
        <p className="font-semibold text-slate-700">Thank you for your business!</p>
        <p>Goods once sold can be returned with original invoice only.</p>
      </div>
    </div>,
    document.body
  );
}
