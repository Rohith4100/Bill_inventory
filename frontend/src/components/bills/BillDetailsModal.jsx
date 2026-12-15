import { Printer, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, getApiError } from '../../lib/api';
import { formatDateTimeIST, formatINR, formatStock } from '../../lib/format';
import { Badge, Button, ConfirmDialog, Modal } from '../ui/UiPrimitives';

export default function BillDetailsModal({
  bill,
  open,
  onClose,
  onPrint,
  onReturned,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [returning, setReturning] = useState(false);

  if (!bill) return null;

  const isReturned = bill.status === 'RETURNED';

  const handleReturn = async () => {
    setReturning(true);
    try {
      const res = await api.patch(`/bills/${bill._id}/return`);
      toast.success(`Bill ${bill.billNumber} marked as RETURNED and stock restored`);
      setConfirmOpen(false);
      onReturned?.(res.data.data);
    } catch (err) {
      const apiErr = getApiError(err);
      toast.error(apiErr.message);
    } finally {
      setReturning(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Bill ${bill.billNumber}`}
        subtitle={`Created ${formatDateTimeIST(bill.createdAt)}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            <div>
              <span className="text-slate-500">Customer: </span>
              <span className="font-medium text-slate-900">
                {bill.customerName || 'Walk-in Customer'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={isReturned ? 'danger' : 'success'}>{bill.status}</Badge>
              {isReturned && bill.returnedAt && (
                <span className="text-xs text-slate-500">
                  Returned {formatDateTimeIST(bill.returnedAt)}
                </span>
              )}
            </div>
          </div>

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
                    <td className="px-4 py-2.5 font-medium text-slate-900">{item.productName}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600">
                      {formatStock(item.quantity, item.unit)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600">
                      {formatINR(item.sellingPrice)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-slate-900">
                      {formatINR(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ml-auto max-w-xs space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal (Excl. GST)</span>
              <span>{formatINR(bill.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>GST ({bill.gstRate ?? 18}%)</span>
              <span>{formatINR(bill.gstAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Grand Total</span>
              <span>{formatINR(bill.grandTotal)}</span>
            </div>
          </div>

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
            <div className="flex items-center gap-2.5">
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              <Button variant="primary" onClick={() => onPrint?.(bill)}>
                <Printer className="h-4 w-4" />
                Print Bill
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleReturn}
        loading={returning}
        title={`Return Bill ${bill.billNumber}?`}
        message="Returning this bill will restore all purchased product quantities back to inventory and permanently mark the bill as RETURNED. This action cannot be undone."
        confirmLabel="Confirm Return"
      />
    </>
  );
}
