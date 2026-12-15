import { Download, Printer, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, getApiError } from '../../lib/api';
import {
  DEFAULT_PRODUCT_IMAGE,
  formatDateTimeIST,
  formatINR,
  formatStock,
} from '../../lib/format';
import { downloadBillPdf } from '../../lib/invoicePdf';
import { Badge, Button, ConfirmDialog, Modal } from '../ui/UiPrimitives';

export default function BillDetailsModal({
  bill,
  open,
  onClose,
  onPrint,
  onReturned,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [refundConfirmed, setRefundConfirmed] = useState(false);
  const [returning, setReturning] = useState(false);

  if (!bill) return null;

  const isReturned = bill.status === 'RETURNED';
  const payment = bill.payment;

  const handleReturn = async () => {
    setReturning(true);
    try {
      const res = await api.patch(`/bills/${bill._id}/return`, {
        refundConfirmed,
      });
      toast.success(`Bill ${bill.billNumber} marked as RETURNED and stock restored`);
      setConfirmOpen(false);
      setRefundConfirmed(false);
      onReturned?.(res.data.data);
    } catch (err) {
      const apiErr = getApiError(err);
      toast.error(apiErr.message);
    } finally {
      setReturning(false);
    }
  };

  const handleDownloadPdf = () => {
    try {
      const file = downloadBillPdf(bill);
      toast.success(`Downloaded ${file}`);
    } catch {
      toast.error('Failed to generate PDF invoice');
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Bill ${bill.billNumber}`}
        subtitle={`Created ${formatDateTimeIST(bill.createdAt)}`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-5">
          {/* Bill & Attribution Summary */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <div className="space-y-1.5">
              <div>
                <span className="text-slate-500">Customer: </span>
                <span className="font-semibold text-slate-900">
                  {bill.customerName || 'Walk-in Customer'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Counter: </span>
                <span className="font-semibold text-slate-900">
                  {bill.counterName || 'Legacy Bill'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Billed By: </span>
                <span className="font-semibold text-slate-900">
                  {bill.billedBy?.displayName || 'Not Recorded'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 sm:text-right">
              <div className="flex items-center gap-2 sm:justify-end">
                <span className="text-slate-500">Bill Status:</span>
                <Badge variant={isReturned ? 'danger' : 'success'}>{bill.status}</Badge>
              </div>
              <div>
                <span className="text-slate-500">Payment: </span>
                <span className="font-semibold text-slate-900">
                  {payment
                    ? `${payment.method}${payment.provider ? ` (${payment.provider})` : ''}`
                    : 'Not Recorded'}
                </span>
              </div>
              {payment?.transactionReference && (
                <div>
                  <span className="text-slate-500">Txn Ref: </span>
                  <span className="font-mono text-slate-800">{payment.transactionReference}</span>
                </div>
              )}
            </div>
          </div>

          {/* Line Items with Thumbnails */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Rate</th>
                  <th className="px-4 py-2.5 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {bill.items?.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={item.imageUrl || DEFAULT_PRODUCT_IMAGE}
                          alt={item.productName}
                          onError={(e) => {
                            e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                          }}
                          className="h-9 w-9 rounded-md border border-slate-200 bg-white object-contain p-0.5"
                        />
                        <span className="font-medium text-slate-900">{item.productName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600 whitespace-nowrap">
                      {formatStock(item.quantity, item.unit)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600 whitespace-nowrap">
                      {formatINR(item.sellingPrice)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-slate-900 whitespace-nowrap">
                      {formatINR(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Payment & Totals Breakdown */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
              <div className="font-semibold text-slate-800">Payment Summary</div>
              {payment ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Verification:</span>
                    <span className="font-medium text-slate-800">
                      {payment.verificationMode === 'COUNTER_CASH'
                        ? 'Counter Cash'
                        : 'Manual Confirmation'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount Received:</span>
                    <span className="font-medium text-slate-900">
                      {formatINR(payment.amountReceived)}
                    </span>
                  </div>
                  {payment.method === 'CASH' && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Change Returned:</span>
                      <span className="font-medium text-slate-900">
                        {formatINR(payment.changeReturned || 0)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment Status:</span>
                    <Badge variant="success">{payment.status || 'PAID'}</Badge>
                  </div>
                </>
              ) : (
                <p className="text-slate-500">Not Recorded (Legacy Bill)</p>
              )}
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal (Excl. GST)</span>
                <span>{formatINR(bill.subtotal)}</span>
              </div>
              {Number(bill.offerPercent) > 0 && Number(bill.offerAmount) > 0 && (
                <>
                  <div className="flex justify-between text-emerald-700">
                    <span>Offer ({bill.offerPercent}%)</span>
                    <span>-{formatINR(bill.offerAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Subtotal</span>
                    <span>
                      {formatINR(bill.taxableSubtotal ?? bill.subtotal - bill.offerAmount)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-slate-600">
                <span>GST ({bill.gstRate ?? 18}%)</span>
                <span>{formatINR(bill.gstAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Grand Total</span>
                <span>{formatINR(bill.grandTotal)}</span>
              </div>
            </div>
          </div>

          {/* Return & Manual Refund Details */}
          {isReturned && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 space-y-1">
              <div className="font-semibold">
                Inventory Returned on {formatDateTimeIST(bill.returnedAt)}
                {bill.returnedBy?.displayName ? ` by ${bill.returnedBy.displayName}` : ''}
              </div>
              <div>
                Financial Refund Status:{' '}
                <span className="font-semibold">
                  {bill.refund?.status || 'MANUAL_PENDING'}
                </span>{' '}
                &middot; Refund Amount: {formatINR(bill.refund?.amount ?? bill.grandTotal)}
              </div>
              {bill.refund?.note && <div className="text-red-700">{bill.refund.note}</div>}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div>
              {!isReturned && (
                <Button
                  variant="danger"
                  onClick={() => setConfirmOpen(true)}
                  disabled={returning}
                >
                  <RotateCcw className="h-4 w-4" />
                  Return Bill
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              <Button variant="secondary" onClick={() => onPrint?.(bill)}>
                <Printer className="h-4 w-4" />
                Print Bill
              </Button>
              <Button variant="primary" onClick={handleDownloadPdf}>
                <Download className="h-4 w-4" />
                Download PDF
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Return Bill ${bill.billNumber}?`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Returning this bill restores all purchased quantities back to inventory and marks the
            bill as <strong>RETURNED</strong>.
          </p>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>Manual Refund Notice:</strong> Refunds are not automatically processed through
            UPI or wallet gateways. Please handle the {formatINR(bill.grandTotal)} refund manually
            at the counter.
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={refundConfirmed}
              onChange={(e) => setRefundConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>I confirm the manual refund has been handed over / settled with the customer.</span>
          </label>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={returning}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleReturn} disabled={returning}>
              {returning ? 'Processing...' : 'Confirm Return'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
