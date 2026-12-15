import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  IndianRupee,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import BillDetailsModal from '../components/bills/BillDetailsModal';
import PrintableReceipt from '../components/bills/PrintableReceipt';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Skeleton,
} from '../components/ui/UiPrimitives';
import { api, getApiError } from '../lib/api';
import {
  calculateCartTotals,
  formatINR,
  formatStock,
  getStockStatus,
  isCountUnit,
} from '../lib/format';

function createRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function BillingPage() {
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [cart, setCart] = useState([]);
  const [requestId, setRequestId] = useState(() => createRequestId());
  const [saving, setSaving] = useState(false);

  // Review warning when stock or price changed while preparing bill
  const [reviewAlerts, setReviewAlerts] = useState([]);

  // Success & print/view modals
  const [completedBill, setCompletedBill] = useState(null);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [viewBillOpen, setViewBillOpen] = useState(false);
  const [printBill, setPrintBill] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    setError(null);
    try {
      const [reportsRes, productsRes] = await Promise.all([
        api.get('/reports'),
        api.get('/products', { params: { limit: 200 } }),
      ]);
      setSummary(reportsRes.data.data.summary);
      setProducts(productsRes.data.data);
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, search]);

  const totals = useMemo(() => calculateCartTotals(cart), [cart]);

  const handleAddToCart = (product) => {
    if (product.currentStock <= 0) return;

    setReviewAlerts([]);
    setCart((prev) => {
      const existingIdx = prev.findIndex((item) => item.productId === product._id);
      if (existingIdx !== -1) {
        const existing = prev[existingIdx];
        const step = isCountUnit(product.unit) ? 1 : 0.5;
        const nextQty = Math.round((existing.quantity + step) * 1000) / 1000;
        if (nextQty > product.currentStock) {
          toast.error(
            `Only ${formatStock(product.currentStock, product.unit)} available for ${product.name}`
          );
          return prev;
        }
        const updated = [...prev];
        updated[existingIdx] = {
          ...existing,
          quantity: nextQty,
          maxStock: product.currentStock,
          sellingPrice: product.sellingPrice,
        };
        return updated;
      }

      const initialQty = Math.min(1, product.currentStock);
      const qty = isCountUnit(product.unit) ? Math.floor(initialQty) : initialQty;
      if (qty <= 0) return prev;

      return [
        ...prev,
        {
          productId: product._id,
          productName: product.name,
          unit: product.unit,
          sellingPrice: product.sellingPrice,
          maxStock: product.currentStock,
          quantity: qty,
        },
      ];
    });
  };

  const handleQuantityChange = (productId, rawValue) => {
    setReviewAlerts([]);
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        if (rawValue === '') {
          return { ...item, quantity: '' };
        }
        const num = Number(rawValue);
        if (!Number.isFinite(num) || num < 0) return item;

        const normalized = isCountUnit(item.unit)
          ? Math.floor(num)
          : Math.round(num * 1000) / 1000;

        if (normalized > item.maxStock) {
          toast.error(`Max available stock is ${formatStock(item.maxStock, item.unit)}`);
          return { ...item, quantity: item.maxStock };
        }
        return { ...item, quantity: normalized };
      })
    );
  };

  const handleStepQuantity = (productId, delta) => {
    setReviewAlerts([]);
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const step = isCountUnit(item.unit) ? 1 : 0.5;
          const current = Number(item.quantity) || 0;
          const next = Math.round((current + delta * step) * 1000) / 1000;
          if (next <= 0) return null;
          if (next > item.maxStock) {
            toast.error(`Only ${formatStock(item.maxStock, item.unit)} in stock`);
            return item;
          }
          return { ...item, quantity: next };
        })
        .filter(Boolean)
    );
  };

  const handleRemoveItem = (productId) => {
    setReviewAlerts([]);
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleClearBill = () => {
    setCart([]);
    setCustomerName('');
    setReviewAlerts([]);
    setRequestId(createRequestId());
  };

  const syncCartWithLatestProducts = async (conflictDetails) => {
    try {
      const res = await api.get('/products', { params: { limit: 200 } });
      const latestList = res.data.data;
      setProducts(latestList);
      const latestMap = new Map(latestList.map((p) => [p._id, p]));

      const alerts = [];
      setCart((prev) =>
        prev.map((item) => {
          const latest = latestMap.get(item.productId);
          if (!latest) {
            alerts.push(`${item.productName} is no longer available.`);
            return item;
          }
          if (latest.sellingPrice !== item.sellingPrice) {
            alerts.push(
              `${item.productName}: price updated from ${formatINR(
                item.sellingPrice
              )} to ${formatINR(latest.sellingPrice)}.`
            );
          }
          if (latest.currentStock < item.quantity) {
            alerts.push(
              `${item.productName}: available stock is now ${formatStock(
                latest.currentStock,
                latest.unit
              )} (you requested ${formatStock(item.quantity, item.unit)}).`
            );
          }
          return {
            ...item,
            sellingPrice: latest.sellingPrice,
            maxStock: latest.currentStock,
            quantity:
              latest.currentStock < item.quantity
                ? Math.max(0, latest.currentStock)
                : item.quantity,
          };
        })
      );

      if (alerts.length === 0 && conflictDetails?.productName) {
        alerts.push(
          `${conflictDetails.productName}: updated stock/price detected. Please review before retrying.`
        );
      }
      setReviewAlerts(alerts);
      // Generate a new requestId because cart/prices changed and must be reviewed
      setRequestId(createRequestId());
    } catch {
      // Preserve cart even if refresh fails
    }
  };

  const handleSaveBill = async () => {
    if (cart.length === 0 || saving) return;

    const invalidItem = cart.find(
      (item) =>
        item.quantity === '' ||
        !Number.isFinite(Number(item.quantity)) ||
        Number(item.quantity) <= 0 ||
        (isCountUnit(item.unit) && !Number.isInteger(Number(item.quantity)))
    );

    if (invalidItem) {
      toast.error(
        `Please enter a valid ${
          isCountUnit(invalidItem.unit) ? 'whole number' : 'positive'
        } quantity for ${invalidItem.productName}`
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        requestId,
        customerName: customerName.trim(),
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          expectedPrice: item.sellingPrice,
        })),
      };

      const res = await api.post('/bills', payload);
      const createdBill = res.data.data;

      toast.success(`Bill ${createdBill.billNumber} saved successfully`);
      setCompletedBill(createdBill);
      setSuccessModalOpen(true);

      // Reset cart & generate fresh requestId for the next bill
      setCart([]);
      setCustomerName('');
      setReviewAlerts([]);
      setRequestId(createRequestId());

      await fetchDashboardData();
    } catch (err) {
      const apiErr = getApiError(err);
      if (apiErr.code === 'INSUFFICIENT_STOCK' || apiErr.code === 'PRICE_CHANGED') {
        toast.error(apiErr.message);
        await syncCartWithLatestProducts(apiErr.details);
      } else {
        // Keep exact same requestId on uncertain network/server errors so retry is idempotent!
        toast.error(apiErr.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const triggerPrint = (bill) => {
    setPrintBill(bill);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  return (
    <>
      <div className="space-y-6">
        {/* Top Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-3 h-7 w-32" />
              </Card>
            ))
          ) : (
            <>
              <SummaryCard
                label="Today's Sales"
                value={formatINR(summary?.todaySales)}
                icon={IndianRupee}
                tone="blue"
              />
              <SummaryCard
                label="Bills Today"
                value={String(summary?.billsToday ?? 0)}
                icon={Receipt}
                tone="emerald"
              />
              <SummaryCard
                label="Total Products"
                value={String(summary?.totalProducts ?? 0)}
                icon={Package}
                tone="slate"
              />
              <SummaryCard
                label="Low Stock Items"
                value={String(summary?.lowStockProducts ?? 0)}
                icon={AlertTriangle}
                tone="amber"
              />
            </>
          )}
        </div>

        {error && <ErrorState message={error} onRetry={fetchDashboardData} />}

        {/* Split-Screen POS Interface */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Product Catalog */}
          <Card className="flex flex-col lg:col-span-7">
            <div className="border-b border-slate-200 p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Product Catalog</h2>
                  <p className="text-xs text-slate-500">
                    Search and add items to the customer bill
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search products by name..."
                    className="pl-9"
                  />
                </div>
              </div>
            </div>

            <div className="max-h-[580px] flex-1 overflow-y-auto">
              {loading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="No products found"
                  description={
                    search
                      ? `No products match "${search}". Try a different keyword.`
                      : 'Add products in the Inventory page to start billing.'
                  }
                />
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3 text-right">Price</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredProducts.map((product) => {
                      const status = getStockStatus(product.currentStock);
                      const isOutOfStock = product.currentStock <= 0;
                      const inCart = cart.find((c) => c.productId === product._id);

                      return (
                        <tr
                          key={product._id}
                          className="transition-colors hover:bg-slate-50/80"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{product.name}</div>
                            <div className="text-xs text-slate-500">Unit: {product.unit}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-slate-900 whitespace-nowrap">
                            {formatINR(product.sellingPrice)}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-700 whitespace-nowrap">
                            {formatStock(product.currentStock, product.unit)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge variant={status.variant}>{status.label}</Badge>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Button
                              size="sm"
                              variant={inCart ? 'secondary' : 'primary'}
                              disabled={isOutOfStock}
                              onClick={() => handleAddToCart(product)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              {inCart ? `Add (${inCart.quantity})` : 'Add'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          {/* Right: Current Customer Bill */}
          <Card className="flex flex-col lg:col-span-5">
            <div className="border-b border-slate-200 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-blue-600" />
                  <h2 className="text-base font-semibold text-slate-900">Current Bill</h2>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {cart.length} {cart.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="mt-3">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Customer Name (Optional)
                </label>
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar / Walk-in"
                />
              </div>
            </div>

            {reviewAlerts.length > 0 && (
              <div className="mx-4 mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Review Updated Stock / Prices
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {reviewAlerts.map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setReviewAlerts([])}
                  className="mt-2 font-semibold text-amber-800 underline hover:text-amber-950"
                >
                  Acknowledge &amp; Dismiss
                </button>
              </div>
            )}

            <div className="max-h-[340px] flex-1 overflow-y-auto p-4">
              {cart.length === 0 ? (
                <EmptyState
                  icon={ShoppingCart}
                  title="Bill is empty"
                  description="Select products from the catalog on the left to start building a bill."
                />
              ) : (
                <div className="space-y-3">
                  {totals.lines.map((item) => (
                    <div
                      key={item.productId}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-medium text-slate-900">
                            {item.productName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatINR(item.sellingPrice)} / {item.unit} &middot; Avail:{' '}
                            {formatStock(item.maxStock, item.unit)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.productId)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remove ${item.productName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStepQuantity(item.productId, -1)}
                            className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            type="number"
                            min="0"
                            max={item.maxStock}
                            step={isCountUnit(item.unit) ? '1' : '0.1'}
                            value={item.quantity}
                            onChange={(e) =>
                              handleQuantityChange(item.productId, e.target.value)
                            }
                            className="h-7 w-16 rounded border border-slate-300 bg-white px-2 text-center text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleStepQuantity(item.productId, 1)}
                            className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <span className="ml-1 text-xs text-slate-500">{item.unit}</span>
                        </div>

                        <div className="text-sm font-semibold text-slate-900">
                          {formatINR(item.lineTotal)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totals & Actions */}
            <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal (Excl. GST)</span>
                  <span className="font-medium text-slate-900">
                    {formatINR(totals.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST (18%)</span>
                  <span className="font-medium text-slate-900">
                    {formatINR(totals.gstAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span className="text-blue-600">{formatINR(totals.grandTotal)}</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={handleClearBill}
                  disabled={cart.length === 0 || saving}
                >
                  Clear Bill
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleSaveBill}
                  disabled={cart.length === 0 || saving || reviewAlerts.length > 0}
                >
                  {saving ? 'Saving Bill...' : 'Save Bill'}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Bill Success Modal */}
      <Modal
        open={successModalOpen}
        onClose={() => setSuccessModalOpen(false)}
        title="Bill Saved Successfully"
        maxWidth="max-w-md"
      >
        {completedBill && (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <div>
              <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Bill Number
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {completedBill.billNumber}
              </div>
              <div className="mt-2 text-sm text-slate-600">
                Grand Total:{' '}
                <span className="font-bold text-slate-900">
                  {formatINR(completedBill.grandTotal)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <Button variant="secondary" onClick={() => triggerPrint(completedBill)}>
                <Printer className="h-4 w-4" />
                Print Bill
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setSuccessModalOpen(false);
                  setViewBillOpen(true);
                }}
              >
                <Eye className="h-4 w-4" />
                View Bill
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setSuccessModalOpen(false);
                  setCompletedBill(null);
                }}
              >
                New Bill
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* View Bill Modal */}
      <BillDetailsModal
        bill={completedBill}
        open={viewBillOpen}
        onClose={() => setViewBillOpen(false)}
        onPrint={triggerPrint}
        onReturned={(updated) => {
          setCompletedBill(updated);
          fetchDashboardData();
        }}
      />

      {/* Hidden Print Receipt */}
      <PrintableReceipt bill={printBill} />
    </>
  );
}

function SummaryCard({ label, value, icon: Icon, tone = 'blue' }) {
  const toneClasses = {
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    slate: 'bg-slate-100 text-slate-700',
  };

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            toneClasses[tone] || toneClasses.blue
          }`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}
