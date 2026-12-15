import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Download,
  Eye,
  IndianRupee,
  LayoutGrid,
  List,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  Wallet,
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
  Select,
  Skeleton,
} from '../components/ui/UiPrimitives';
import { api, getApiError } from '../lib/api';
import {
  DEFAULT_PRODUCT_IMAGE,
  PRODUCT_CATEGORIES,
  UPI_PROVIDERS,
  WALLET_PROVIDERS,
  calculateCartTotals,
  formatINR,
  formatStock,
  getStockStatus,
  isCountUnit,
} from '../lib/format';
import { downloadBillPdf } from '../lib/invoicePdf';

function createRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const CATEGORIES_WITH_ALL = ['All Products', ...PRODUCT_CATEGORIES];

export default function BillingPage() {
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Products');
  const [viewMode, setViewMode] = useState('grid');

  const [customerName, setCustomerName] = useState('');
  const [cart, setCart] = useState([]);
  const [requestId, setRequestId] = useState(() => createRequestId());
  const [saving, setSaving] = useState(false);

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [upiProvider, setUpiProvider] = useState(UPI_PROVIDERS[0]);
  const [walletProvider, setWalletProvider] = useState(WALLET_PROVIDERS[0]);
  const [transactionRef, setTransactionRef] = useState('');
  const [manualConfirmed, setManualConfirmed] = useState(false);

  // Optional Offer % (applied before GST)
  const [offerEnabled, setOfferEnabled] = useState(false);
  const [offerPercent, setOfferPercent] = useState('5');

  // Warnings
  const [reviewAlerts, setReviewAlerts] = useState([]);
  const [unavailableProductIds, setUnavailableProductIds] = useState([]);
  const [reconciliationWarning, setReconciliationWarning] = useState('');

  // Success, View & Print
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
    return products.filter((p) => {
      const matchesSearch = !q || p.name.toLowerCase().includes(q);
      const matchesCategory =
        selectedCategory === 'All Products' || p.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [products, search, selectedCategory]);

  const activeOfferPercent = offerEnabled ? Math.max(0, Math.min(100, Number(offerPercent) || 0)) : 0;
  const totals = useMemo(
    () => calculateCartTotals(cart, activeOfferPercent),
    [cart, activeOfferPercent]
  );

  // Cash change calculation in integer paise
  const cashMetrics = useMemo(() => {
    const grandPaise = Math.round(totals.grandTotal * 100);
    const parsed = Number(cashReceived);
    const validNum = cashReceived !== '' && Number.isFinite(parsed) && parsed >= 0;
    const receivedPaise = validNum ? Math.round(parsed * 100) : 0;
    const isSufficient = validNum && receivedPaise >= grandPaise && grandPaise > 0;
    const change = isSufficient ? (receivedPaise - grandPaise) / 100 : 0;
    return { validNum, isSufficient, change, parsed };
  }, [cashReceived, totals.grandTotal]);

  const resetPaymentInputs = () => {
    setPaymentMethod('CASH');
    setCashReceived('');
    setUpiProvider(UPI_PROVIDERS[0]);
    setWalletProvider(WALLET_PROVIDERS[0]);
    setTransactionRef('');
    setManualConfirmed(false);
    setReconciliationWarning('');
  };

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
          imageUrl: product.imageUrl || DEFAULT_PRODUCT_IMAGE,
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
          imageUrl: product.imageUrl || DEFAULT_PRODUCT_IMAGE,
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
    setUnavailableProductIds((prev) => prev.filter((id) => id !== productId));
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleClearBill = () => {
    setCart([]);
    setCustomerName('');
    setOfferEnabled(false);
    setOfferPercent('5');
    setReviewAlerts([]);
    setUnavailableProductIds([]);
    resetPaymentInputs();
    setRequestId(createRequestId());
  };

  const syncCartWithLatestProducts = async (conflictDetails, errorCode) => {
    try {
      const res = await api.get('/products', { params: { limit: 200 } });
      const latestList = res.data.data;
      setProducts(latestList);
      const latestMap = new Map(latestList.map((p) => [p._id, p]));

      const alerts = [];
      const removedIds = [];

      setCart((prev) =>
        prev.map((item) => {
          const latest = latestMap.get(item.productId);
          if (!latest) {
            removedIds.push(item.productId);
            alerts.push(
              `${item.productName}: This product is no longer available. Please remove it from the bill.`
            );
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
              )} (requested ${formatStock(item.quantity, item.unit)}).`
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

      setUnavailableProductIds(removedIds);

      if (alerts.length === 0 && conflictDetails?.productName) {
        alerts.push(
          errorCode === 'PRODUCT_INACTIVE'
            ? `${conflictDetails.productName}: This product is no longer available. Please remove it from the bill.`
            : `${conflictDetails.productName}: updated stock/price detected. Please review before retrying.`
        );
      }
      setReviewAlerts(alerts);
      setRequestId(createRequestId());
    } catch {
      // Preserve cart
    }
  };

  const validateBeforeSubmit = () => {
    if (cart.length === 0) return false;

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
      return false;
    }

    if (offerEnabled) {
      const offerNum = Number(offerPercent);
      if (offerPercent === '' || !Number.isFinite(offerNum) || offerNum < 0 || offerNum > 100) {
        toast.error('Offer percentage must be between 0 and 100');
        return false;
      }
    }

    if (paymentMethod === 'CASH') {
      if (!cashMetrics.validNum || !cashMetrics.isSufficient) {
        toast.error('Cash amount received must be at least the Grand Total');
        return false;
      }
    } else if (!manualConfirmed) {
      toast.error(`Please confirm that ${paymentMethod} payment has been received`);
      return false;
    }

    return true;
  };

  const handleSaveBill = async () => {
    if (saving || !validateBeforeSubmit()) return;

    setSaving(true);
    setReconciliationWarning('');

    try {
      const paymentPayload =
        paymentMethod === 'CASH'
          ? {
              method: 'CASH',
              amountReceived: cashMetrics.parsed,
            }
          : {
              method: paymentMethod,
              provider: paymentMethod === 'UPI' ? upiProvider : walletProvider,
              transactionReference: transactionRef.trim(),
              confirmed: manualConfirmed,
            };

      const payload = {
        requestId,
        customerName: customerName.trim(),
        offerPercent: offerEnabled ? Number(offerPercent) || 0 : 0,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          expectedPrice: item.sellingPrice,
        })),
        payment: paymentPayload,
      };

      const res = await api.post('/bills', payload);
      const createdBill = res.data.data;

      toast.success(`Bill ${createdBill.billNumber} saved successfully`);
      setCompletedBill(createdBill);
      setSuccessModalOpen(true);

      // Clear cart ONLY after backend confirms success
      setCart([]);
      setCustomerName('');
      setOfferEnabled(false);
      setOfferPercent('5');
      setReviewAlerts([]);
      setUnavailableProductIds([]);
      resetPaymentInputs();
      setRequestId(createRequestId());

      await fetchDashboardData();
    } catch (err) {
      const apiErr = getApiError(err);
      if (
        apiErr.code === 'INSUFFICIENT_STOCK' ||
        apiErr.code === 'PRICE_CHANGED' ||
        apiErr.code === 'PRODUCT_INACTIVE'
      ) {
        toast.error(apiErr.message);
        await syncCartWithLatestProducts(apiErr.details, apiErr.code);
      } else {
        toast.error(apiErr.message);
        if (paymentMethod !== 'CASH' && manualConfirmed) {
          setReconciliationWarning(
            `Payment was marked as received (${paymentMethod}${
              transactionRef ? ` Ref: ${transactionRef}` : ''
            }), but saving failed. Do NOT collect a second payment — click Save Bill to retry safely with the same request ID.`
          );
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const triggerPrint = (bill) => {
    setPrintBill(bill);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const handleDownloadPdf = (bill) => {
    try {
      const filename = downloadBillPdf(bill);
      toast.success(`Downloaded ${filename}`);
    } catch {
      toast.error('Failed to generate PDF invoice');
    }
  };

  const handleQuickCash = (amount) => {
    const current = Number(cashReceived) || 0;
    setCashReceived(String(Math.round((current + amount) * 100) / 100));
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
          {/* Left: Product Catalogue */}
          <Card className="flex flex-col lg:col-span-7">
            <div className="space-y-3 border-b border-slate-200 p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">POS Product Catalogue</h2>
                  <p className="text-xs text-slate-500">
                    Click a product card to add it to the active bill
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search products..."
                      className="pl-9"
                    />
                  </div>
                  <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      className={`rounded-md p-1.5 ${
                        viewMode === 'grid'
                          ? 'bg-white text-blue-600 shadow-sm'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                      aria-label="Grid view"
                      title="Grid View"
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      className={`rounded-md p-1.5 ${
                        viewMode === 'list'
                          ? 'bg-white text-blue-600 shadow-sm'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                      aria-label="List view"
                      title="List View"
                    >
                      <List className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES_WITH_ALL.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      selectedCategory === cat
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[680px] flex-1 overflow-y-auto p-4">
              {loading ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-56 w-full rounded-xl" />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="No products found"
                  description="Try adjusting your search keyword or category filter."
                />
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredProducts.map((product) => {
                    const status = getStockStatus(product.currentStock);
                    const isOutOfStock = product.currentStock <= 0;
                    const inCart = cart.find((c) => c.productId === product._id);

                    return (
                      <div
                        key={product._id}
                        className={`flex flex-col justify-between rounded-xl border p-3 transition-all ${
                          isOutOfStock
                            ? 'border-red-200 bg-slate-50/70 opacity-70'
                            : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm'
                        }`}
                      >
                        <div>
                          <div className="relative mb-2.5 flex h-32 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-white">
                            <img
                              src={product.imageUrl || DEFAULT_PRODUCT_IMAGE}
                              alt={product.name}
                              onError={(e) => {
                                e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                              }}
                              className={`h-full w-full object-contain p-2 ${
                                isOutOfStock ? 'grayscale' : ''
                              }`}
                            />
                            <div className="absolute right-1.5 top-1.5">
                              <Badge variant={status.variant}>{status.label}</Badge>
                            </div>
                          </div>

                          <div className="text-[11px] font-medium text-blue-600">
                            {product.category || 'Hand Tools'}
                          </div>
                          <h3 className="mt-0.5 line-clamp-2 min-h-[2.25rem] text-sm font-semibold text-slate-900">
                            {product.name}
                          </h3>
                        </div>

                        <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-2.5">
                          <div className="flex items-baseline justify-between">
                            <div>
                              <span className="text-base font-bold text-slate-900">
                                {formatINR(product.sellingPrice)}
                              </span>
                              <span className="text-xs text-slate-500"> / {product.unit}</span>
                            </div>
                            <span className="text-xs font-medium text-slate-600">
                              {formatStock(product.currentStock, product.unit)}
                            </span>
                          </div>

                          <Button
                            size="sm"
                            variant={inCart ? 'secondary' : 'primary'}
                            className="w-full"
                            disabled={isOutOfStock}
                            onClick={() => handleAddToCart(product)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {isOutOfStock
                              ? 'Out of Stock'
                              : inCart
                                ? `Add More (${inCart.quantity})`
                                : 'Add to Bill'}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Product</th>
                      <th className="px-3 py-2.5 text-right">Price</th>
                      <th className="px-3 py-2.5 text-right">Stock</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Action</th>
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
                          className={isOutOfStock ? 'bg-slate-50/70 opacity-70' : 'hover:bg-slate-50'}
                        >
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={product.imageUrl || DEFAULT_PRODUCT_IMAGE}
                                alt={product.name}
                                onError={(e) => {
                                  e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                                }}
                                className="h-9 w-9 rounded-md border border-slate-200 bg-white object-contain p-0.5"
                              />
                              <div>
                                <div className="font-medium text-slate-900">{product.name}</div>
                                <div className="text-[11px] text-slate-500">
                                  {product.category} &middot; {product.unit}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                            {formatINR(product.sellingPrice)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-600 whitespace-nowrap">
                            {formatStock(product.currentStock, product.unit)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <Badge variant={status.variant}>{status.label}</Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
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

          {/* Right: Current Customer Bill & Payment */}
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
                  className="mt-2 font-semibold text-amber-800 underline"
                >
                  Acknowledge &amp; Dismiss
                </button>
              </div>
            )}

            {reconciliationWarning && (
              <div className="mx-4 mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-red-600" />
                  Payment Reconciliation Warning
                </div>
                <p className="mt-1 leading-relaxed">{reconciliationWarning}</p>
              </div>
            )}

            {/* Cart Items */}
            <div className="max-h-[260px] flex-1 overflow-y-auto p-4">
              {cart.length === 0 ? (
                <EmptyState
                  icon={ShoppingCart}
                  title="Bill is empty"
                  description="Select products from the catalogue to start building a bill."
                />
              ) : (
                <div className="space-y-2.5">
                  {totals.lines.map((item) => {
                    const isUnavailable = unavailableProductIds.includes(item.productId);
                    return (
                      <div
                        key={item.productId}
                        className={`rounded-lg border p-2.5 ${
                          isUnavailable
                            ? 'border-red-300 bg-red-50/70'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={item.imageUrl || DEFAULT_PRODUCT_IMAGE}
                              alt={item.productName}
                              onError={(e) => {
                                e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                              }}
                              className="h-10 w-10 shrink-0 rounded-md border border-slate-200 bg-white object-contain p-0.5"
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 line-clamp-1">
                                  {item.productName}
                                </span>
                                {isUnavailable && (
                                  <Badge variant="danger">Unavailable</Badge>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatINR(item.sellingPrice)} / {item.unit} &middot; Avail:{' '}
                                {formatStock(item.maxStock, item.unit)}
                              </div>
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

                        <div className="mt-2 flex items-center justify-between gap-3">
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
                            <span className="ml-1 text-[11px] text-slate-500">{item.unit}</span>
                          </div>

                          <div className="text-sm font-semibold text-slate-900">
                            {formatINR(item.lineTotal)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Totals & Payment Section */}
            <div className="space-y-4 border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5">
              {/* Optional Offer % (Applied Before GST) */}
              <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={offerEnabled}
                      onChange={(e) => setOfferEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Apply Offer % (Optional, before GST)</span>
                  </label>
                  {offerEnabled && totals.offerAmount > 0 && (
                    <span className="font-semibold text-emerald-600">
                      -{formatINR(totals.offerAmount)}
                    </span>
                  )}
                </div>

                {offerEnabled && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {[2, 5, 10, 15].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setOfferPercent(String(pct))}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          Number(offerPercent) === pct
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <div className="ml-auto flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={offerPercent}
                        onChange={(e) => setOfferPercent(e.target.value)}
                        aria-label="Custom offer percentage"
                        className="h-7 w-16 rounded border border-slate-300 px-2 text-right text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                      <span className="text-slate-500">%</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal (Excl. GST)</span>
                  <span className="font-medium text-slate-900">
                    {formatINR(totals.subtotal)}
                  </span>
                </div>
                {totals.offerAmount > 0 && (
                  <>
                    <div className="flex justify-between text-emerald-600">
                      <span>Offer ({totals.offerPercent}%)</span>
                      <span className="font-medium">-{formatINR(totals.offerAmount)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Taxable Subtotal</span>
                      <span className="font-medium text-slate-900">
                        {formatINR(totals.taxableSubtotal)}
                      </span>
                    </div>
                  </>
                )}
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

              {/* Payment Method Cards */}
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Payment Method
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'CASH', label: 'Cash', icon: Banknote },
                    { key: 'UPI', label: 'UPI', icon: Smartphone },
                    { key: 'WALLET', label: 'Wallet', icon: Wallet },
                  ].map(({ key, label, icon: Icon }) => {
                    const selected = paymentMethod === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(key);
                          setManualConfirmed(false);
                        }}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2.5 text-xs font-semibold transition-all ${
                          selected
                            ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-sm'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <Icon className={`h-5 w-5 ${selected ? 'text-blue-600' : 'text-slate-400'}`} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment Method Details */}
              {paymentMethod === 'CASH' && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-600">Amount Received (₹)</span>
                    <button
                      type="button"
                      disabled={totals.grandTotal <= 0}
                      onClick={() => setCashReceived(String(totals.grandTotal))}
                      className="font-semibold text-blue-600 hover:underline disabled:opacity-40"
                    >
                      Exact ({formatINR(totals.grandTotal)})
                    </button>
                  </div>

                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder="Enter cash received..."
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {[50, 100, 500, 1000, 2000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => handleQuickCash(amt)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        +₹{amt}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-sm">
                    <span className="font-medium text-slate-600">Change to Return:</span>
                    <span
                      className={`font-bold ${
                        cashMetrics.isSufficient ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    >
                      {formatINR(cashMetrics.change)}
                    </span>
                  </div>
                </div>
              )}

              {(paymentMethod === 'UPI' || paymentMethod === 'WALLET') && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                  <div className="flex items-center justify-between rounded-md bg-blue-50 px-2.5 py-1.5 text-blue-800">
                    <span className="font-medium">Total Payable:</span>
                    <span className="font-bold">{formatINR(totals.grandTotal)}</span>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-600">
                      {paymentMethod === 'UPI' ? 'UPI Application' : 'Wallet Provider'}
                    </label>
                    <Select
                      value={paymentMethod === 'UPI' ? upiProvider : walletProvider}
                      onChange={(e) =>
                        paymentMethod === 'UPI'
                          ? setUpiProvider(e.target.value)
                          : setWalletProvider(e.target.value)
                      }
                    >
                      {(paymentMethod === 'UPI' ? UPI_PROVIDERS : WALLET_PROVIDERS).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-600">
                      Transaction Reference (Optional)
                    </label>
                    <Input
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="Enter UTR / Ref ID if available"
                    />
                  </div>

                  <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={manualConfirmed}
                      onChange={(e) => setManualConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <strong>Manual Payment Verification:</strong> I confirm {paymentMethod}{' '}
                      payment of {formatINR(totals.grandTotal)} has been received.
                    </span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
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

      {/* Redesigned Bill Success Dialog */}
      <Modal
        open={successModalOpen}
        onClose={() => setSuccessModalOpen(false)}
        title="Bill Completed Successfully"
        maxWidth="max-w-md"
      >
        {completedBill && (
          <div className="space-y-5">
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div className="mt-2 text-xs font-medium uppercase tracking-wider text-slate-500">
                Bill Number
              </div>
              <div className="mt-0.5 text-2xl font-bold text-slate-900">
                {completedBill.billNumber}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Grand Total</span>
                <span className="text-sm font-bold text-slate-900">
                  {formatINR(completedBill.grandTotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Counter</span>
                <span className="font-semibold text-slate-800">
                  {completedBill.counterName || 'Counter'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Method</span>
                <span className="font-semibold text-slate-800">
                  {completedBill.payment?.method}
                  {completedBill.payment?.provider ? ` (${completedBill.payment.provider})` : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status</span>
                <Badge variant="success">{completedBill.payment?.status || 'PAID'}</Badge>
              </div>
              {completedBill.payment?.method === 'CASH' && (
                <>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5">
                    <span className="text-slate-500">Cash Received</span>
                    <span className="font-medium text-slate-900">
                      {formatINR(completedBill.payment.amountReceived)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Change Returned</span>
                    <span className="font-bold text-emerald-600">
                      {formatINR(completedBill.payment.changeReturned)}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="primary" onClick={() => handleDownloadPdf(completedBill)}>
                <Download className="h-4 w-4" />
                Download PDF
              </Button>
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
                variant="success"
                onClick={() => {
                  setSuccessModalOpen(false);
                  setCompletedBill(null);
                }}
              >
                Create New Bill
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

      {/* Portal-rendered Printable Invoice */}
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
