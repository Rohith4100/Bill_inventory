import {
  Award,
  Banknote,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  IndianRupee,
  Monitor,
  Receipt,
  RotateCcw,
  Search,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
  Select,
  Skeleton,
} from '../components/ui/UiPrimitives';
import { api, getApiError } from '../lib/api';
import { formatDateTimeIST, formatINR, formatStock } from '../lib/format';
import { downloadBillPdf } from '../lib/invoicePdf';

const TABS = [
  { key: 'history', label: 'Bill History', icon: Receipt },
  { key: 'overview', label: 'Sales Overview', icon: BarChart3 },
  { key: 'bestsellers', label: 'Best Sellers', icon: Award },
];

const PAYMENT_COLORS = {
  CASH: '#10b981',
  UPI: '#2563eb',
  WALLET: '#8b5cf6',
  NOT_RECORDED: '#94a3b8',
};

export default function BillsPage() {
  const [activeTab, setActiveTab] = useState('history');

  // Reports state
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState(null);
  const [bestSellerSort, setBestSellerSort] = useState('revenue');
  const [reportPeriod, setReportPeriod] = useState('month');
  const [overviewStartDate, setOverviewStartDate] = useState('');
  const [overviewEndDate, setOverviewEndDate] = useState('');

  // Bill history state
  const [bills, setBills] = useState([]);
  const [billsPagination, setBillsPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });
  const [billsLoading, setBillsLoading] = useState(true);
  const [billsError, setBillsError] = useState(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [counterFilter, setCounterFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [selectedBill, setSelectedBill] = useState(null);
  const [printBill, setPrintBill] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchReports = useCallback(async () => {
    setReportLoading(true);
    setReportError(null);
    try {
      const params = {
        sortBy: bestSellerSort,
        period: reportPeriod,
      };
      if (reportPeriod === 'custom') {
        if (overviewStartDate) params.startDate = overviewStartDate;
        if (overviewEndDate) params.endDate = overviewEndDate;
      }
      const res = await api.get('/reports', { params });
      setReportData(res.data.data);
    } catch (err) {
      setReportError(getApiError(err).message);
    } finally {
      setReportLoading(false);
    }
  }, [bestSellerSort, reportPeriod, overviewStartDate, overviewEndDate]);

  const fetchBills = useCallback(async () => {
    setBillsLoading(true);
    setBillsError(null);
    try {
      const res = await api.get('/bills', {
        params: {
          search: debouncedSearch,
          status: statusFilter,
          counterId: counterFilter,
          ...(paymentFilter !== 'ALL' ? { paymentMethod: paymentFilter } : {}),
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
          page,
          limit: 12,
        },
      });
      setBills(res.data.data);
      setBillsPagination(res.data.pagination);
    } catch (err) {
      setBillsError(getApiError(err).message);
    } finally {
      setBillsLoading(false);
    }
  }, [debouncedSearch, statusFilter, counterFilter, paymentFilter, startDate, endDate, page]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  const handleBillReturned = (updatedBill) => {
    setSelectedBill(updatedBill);
    fetchBills();
    fetchReports();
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
      const file = downloadBillPdf(bill);
      toast.success(`Downloaded ${file}`);
    } catch {
      toast.error('Failed to generate PDF invoice');
    }
  };

  const summary = reportData?.summary;
  const salesOverview = reportData?.salesOverview;
  const bestSellers = reportData?.bestSellers || [];
  const paymentBreakdown = salesOverview?.paymentBreakdown || [];
  const counterPerformance = salesOverview?.counterPerformance || [];

  const getPaymentMetrics = (method) => {
    const found = paymentBreakdown.find((p) => p.method === method);
    return found || { method, totalSales: 0, transactionCount: 0 };
  };

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales &amp; Bill History</h1>
          <p className="text-sm text-slate-500">
            Track daily revenue, inspect bills, process returns, and compare counter &amp; payment
            performance
          </p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {reportLoading && !reportData ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-3 h-7 w-28" />
              </Card>
            ))
          ) : (
            <>
              <SalesSummaryCard
                label="Today's Sales"
                value={formatINR(summary?.todaySales)}
                icon={IndianRupee}
                tone="blue"
              />
              <SalesSummaryCard
                label="Monthly Sales"
                value={formatINR(summary?.monthlySales)}
                icon={TrendingUp}
                tone="emerald"
              />
              <SalesSummaryCard
                label="Bills Today"
                value={String(summary?.billsToday ?? 0)}
                icon={Receipt}
                tone="slate"
              />
              <SalesSummaryCard
                label="Returned Bills"
                value={String(summary?.returnedBills ?? 0)}
                icon={RotateCcw}
                tone="red"
              />
            </>
          )}
        </div>

        {/* Internal Tabs */}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-3 sm:px-6">
            <div className="flex gap-1">
              {TABS.map(({ key, label, icon: Icon }) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab 1: Bill History */}
          {activeTab === 'history' && (
            <div>
              <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-12 sm:px-6">
                <div className="relative sm:col-span-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Bill # or customer..."
                    className="pl-9"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Select
                    value={counterFilter}
                    onChange={(e) => {
                      setCounterFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by counter"
                  >
                    <option value="ALL">All Counters</option>
                    <option value="CTR-001">Counter 1</option>
                    <option value="CTR-002">Counter 2</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Select
                    value={paymentFilter}
                    onChange={(e) => {
                      setPaymentFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by payment method"
                  >
                    <option value="ALL">All Payments</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="WALLET">Wallet</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by status"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="RETURNED">Returned</option>
                  </Select>
                </div>
                <div className="flex items-center gap-1.5 sm:col-span-3">
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Start date"
                  />
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="End date"
                  />
                </div>
              </div>

              {billsError ? (
                <div className="p-6">
                  <ErrorState message={billsError} onRetry={fetchBills} />
                </div>
              ) : billsLoading ? (
                <div className="space-y-3 p-6">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : bills.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="No bills found"
                  description="No bills match your current search or filter criteria."
                />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Bill No</th>
                          <th className="px-4 py-3">Date &amp; Time</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Counter / Employee</th>
                          <th className="px-4 py-3">Payment</th>
                          <th className="px-4 py-3 text-right">Grand Total</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {bills.map((bill) => (
                          <tr key={bill._id} className="hover:bg-slate-50/80">
                            <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                              {bill.billNumber}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                              {formatDateTimeIST(bill.createdAt)}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {bill.customerName || 'Walk-in Customer'}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <div className="font-medium text-slate-800">
                                {bill.counterName || 'Legacy Bill'}
                              </div>
                              <div className="text-slate-500">
                                {bill.billedBy?.displayName || 'Not Recorded'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {bill.payment ? (
                                <Badge variant="info">
                                  {bill.payment.method}
                                  {bill.payment.provider ? ` · ${bill.payment.provider}` : ''}
                                </Badge>
                              ) : (
                                <Badge variant="neutral">Not Recorded</Badge>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                              {formatINR(bill.grandTotal)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <Badge variant={bill.status === 'RETURNED' ? 'danger' : 'success'}>
                                {bill.status}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => setSelectedBill(bill)}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </Button>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => handleDownloadPdf(bill)}
                                  title="Download PDF Invoice"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  PDF
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
                    <span>
                      Page <span className="font-semibold">{billsPagination.page}</span> of{' '}
                      <span className="font-semibold">{billsPagination.totalPages}</span> (
                      {billsPagination.total} bills)
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={billsPagination.page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Prev
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={billsPagination.page >= billsPagination.totalPages}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Tab 2: Sales Overview */}
          {activeTab === 'overview' && (
            <div className="p-5 sm:p-6 space-y-6">
              {/* Period Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'today', label: 'Today' },
                    { key: 'week', label: 'This Week' },
                    { key: 'month', label: 'This Month' },
                    { key: 'custom', label: 'Custom Date Range' },
                  ].map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setReportPeriod(p.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                        reportPeriod === p.key
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {reportPeriod === 'custom' && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <Input
                      type="date"
                      value={overviewStartDate}
                      onChange={(e) => setOverviewStartDate(e.target.value)}
                      className="w-36"
                    />
                    <span className="text-xs text-slate-400">to</span>
                    <Input
                      type="date"
                      value={overviewEndDate}
                      onChange={(e) => setOverviewEndDate(e.target.value)}
                      className="w-36"
                    />
                  </div>
                )}
              </div>

              {reportError ? (
                <ErrorState message={reportError} onRetry={fetchReports} />
              ) : reportLoading && !salesOverview ? (
                <Skeleton className="h-72 w-full" />
              ) : (
                <>
                  {/* Totals Row */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="text-xs font-medium text-slate-500">Total Sales</div>
                      <div className="mt-1 text-xl font-bold text-slate-900">
                        {formatINR(salesOverview?.totalSales)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="text-xs font-medium text-slate-500">GST Collected</div>
                      <div className="mt-1 text-xl font-bold text-slate-900">
                        {formatINR(salesOverview?.gstCollected)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="text-xs font-medium text-slate-500">Completed Bills</div>
                      <div className="mt-1 text-xl font-bold text-emerald-600">
                        {salesOverview?.completedBills ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="text-xs font-medium text-slate-500">Returned Bills</div>
                      <div className="mt-1 text-xl font-bold text-red-600">
                        {salesOverview?.returnedBills ?? 0}
                      </div>
                    </div>
                  </div>

                  {/* Payment-Wise Reporting + Donut Chart */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="space-y-3 lg:col-span-5">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Payment-Wise Sales
                      </h3>
                      {[
                        { key: 'CASH', label: 'Cash Sales', icon: Banknote, color: 'text-emerald-600' },
                        { key: 'UPI', label: 'UPI Sales', icon: Smartphone, color: 'text-blue-600' },
                        { key: 'WALLET', label: 'Wallet Sales', icon: Wallet, color: 'text-violet-600' },
                      ].map(({ key, label, icon: Icon, color }) => {
                        const m = getPaymentMetrics(key);
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3.5"
                          >
                            <div className="flex items-center gap-3">
                              <Icon className={`h-5 w-5 ${color}`} />
                              <div>
                                <div className="text-sm font-semibold text-slate-900">{label}</div>
                                <div className="text-xs text-slate-500">
                                  {m.transactionCount} transaction{m.transactionCount === 1 ? '' : 's'}
                                </div>
                              </div>
                            </div>
                            <div className="text-sm font-bold text-slate-900">
                              {formatINR(m.totalSales)}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-lg border border-slate-200 p-4 lg:col-span-7">
                      <h3 className="mb-2 text-sm font-semibold text-slate-900">
                        Payment Distribution
                      </h3>
                      {paymentBreakdown.length === 0 ? (
                        <EmptyState
                          icon={BarChart3}
                          title="No payment data"
                          description="Completed bills in this period will populate the donut chart."
                        />
                      ) : (
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={paymentBreakdown}
                                dataKey="totalSales"
                                nameKey="method"
                                cx="50%"
                                cy="50%"
                                innerRadius={55}
                                outerRadius={85}
                                paddingAngle={3}
                              >
                                {paymentBreakdown.map((entry) => (
                                  <Cell
                                    key={entry.method}
                                    fill={PAYMENT_COLORS[entry.method] || '#64748b'}
                                  />
                                ))}
                              </Pie>
                              <Tooltip formatter={(val) => formatINR(val)} />
                              <Legend />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Counter-Wise Performance + Bar Chart */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="space-y-3 lg:col-span-5">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Counter Performance
                      </h3>
                      {counterPerformance.length === 0 ? (
                        <div className="rounded-lg border border-slate-200 p-4 text-xs text-slate-500">
                          No counter sales recorded in this period.
                        </div>
                      ) : (
                        counterPerformance.map((c) => (
                          <div
                            key={c.counterId}
                            className="rounded-lg border border-slate-200 bg-white p-3.5"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Monitor className="h-4 w-4 text-blue-600" />
                                <span className="text-sm font-semibold text-slate-900">
                                  {c.counterName}
                                </span>
                              </div>
                              <span className="text-sm font-bold text-slate-900">
                                {formatINR(c.totalSales)}
                              </span>
                            </div>
                            <div className="mt-1.5 flex justify-between text-xs text-slate-500">
                              <span>{c.billCount} bills</span>
                              <span>Avg bill: {formatINR(c.averageBillValue)}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-200 p-4 lg:col-span-7">
                      <h3 className="mb-2 text-sm font-semibold text-slate-900">
                        Counter Comparison
                      </h3>
                      {counterPerformance.length === 0 ? (
                        <EmptyState
                          icon={Monitor}
                          title="No counter data"
                          description="Sales by Counter 1 and Counter 2 will appear here."
                        />
                      ) : (
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={counterPerformance}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                              <XAxis dataKey="counterName" tick={{ fontSize: 12, fill: '#64748b' }} />
                              <YAxis
                                tick={{ fontSize: 12, fill: '#64748b' }}
                                tickFormatter={(v) => `₹${v}`}
                              />
                              <Tooltip formatter={(val) => [formatINR(val), 'Total Sales']} />
                              <Bar dataKey="totalSales" fill="#0f172a" radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Daily Sales Trend */}
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      Daily Sales Trend (Asia/Kolkata)
                    </h3>
                    {salesOverview?.dailyTrend?.length === 0 ? (
                      <EmptyState
                        icon={BarChart3}
                        title="No sales data for selected period"
                        description="Completed bills will appear in the daily sales chart."
                      />
                    ) : (
                      <div className="h-72 w-full rounded-lg border border-slate-200 p-4">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={salesOverview.dailyTrend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                            <YAxis
                              tick={{ fontSize: 12, fill: '#64748b' }}
                              tickFormatter={(v) => `₹${v}`}
                            />
                            <Tooltip
                              formatter={(value) => [formatINR(value), 'Sales']}
                              labelStyle={{ fontWeight: 600 }}
                            />
                            <Bar dataKey="sales" fill="#2563eb" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Tab 3: Best Sellers */}
          {activeTab === 'bestsellers' && (
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Current Month Best Sellers
                  </h3>
                  <p className="text-xs text-slate-500">
                    Calculated from completed bills only (returned bills excluded)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">Sort by:</span>
                  <button
                    type="button"
                    onClick={() => setBestSellerSort('revenue')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      bestSellerSort === 'revenue'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Revenue
                  </button>
                  <button
                    type="button"
                    onClick={() => setBestSellerSort('quantity')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      bestSellerSort === 'quantity'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Quantity
                  </button>
                </div>
              </div>

              {reportError ? (
                <ErrorState message={reportError} onRetry={fetchReports} />
              ) : reportLoading && bestSellers.length === 0 ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : bestSellers.length === 0 ? (
                <EmptyState
                  icon={Award}
                  title="No best sellers yet this month"
                  description="Once completed bills are recorded this month, top products will appear here."
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Rank</th>
                        <th className="px-4 py-3">Product Name</th>
                        <th className="px-4 py-3 text-right">Quantity Sold</th>
                        <th className="px-4 py-3 text-right">Revenue (Excl. GST)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {bestSellers.map((item) => (
                        <tr key={item.productId} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 font-bold text-blue-600">#{item.rank}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {item.productName}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-700 whitespace-nowrap">
                            {formatStock(item.quantitySold, item.unit)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {formatINR(item.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <BillDetailsModal
        bill={selectedBill}
        open={Boolean(selectedBill)}
        onClose={() => setSelectedBill(null)}
        onPrint={triggerPrint}
        onReturned={handleBillReturned}
      />

      <PrintableReceipt bill={printBill} />
    </>
  );
}

function SalesSummaryCard({ label, value, icon: Icon, tone }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    slate: 'bg-slate-100 text-slate-700',
    red: 'bg-red-50 text-red-600',
  };

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{value}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}
