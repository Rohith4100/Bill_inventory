import {
  Award,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  IndianRupee,
  Receipt,
  RotateCcw,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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

const TABS = [
  { key: 'history', label: 'Bill History', icon: Receipt },
  { key: 'overview', label: 'Sales Overview', icon: BarChart3 },
  { key: 'bestsellers', label: 'Best Sellers', icon: Award },
];

export default function BillsPage() {
  const [activeTab, setActiveTab] = useState('history');

  // Reports state
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState(null);
  const [bestSellerSort, setBestSellerSort] = useState('revenue');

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
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  // Modal & Print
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
      const res = await api.get('/reports', {
        params: {
          sortBy: bestSellerSort,
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
        },
      });
      setReportData(res.data.data);
    } catch (err) {
      setReportError(getApiError(err).message);
    } finally {
      setReportLoading(false);
    }
  }, [bestSellerSort, startDate, endDate]);

  const fetchBills = useCallback(async () => {
    setBillsLoading(true);
    setBillsError(null);
    try {
      const res = await api.get('/bills', {
        params: {
          search: debouncedSearch,
          status: statusFilter,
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
  }, [debouncedSearch, statusFilter, startDate, endDate, page]);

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
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const summary = reportData?.summary;
  const salesOverview = reportData?.salesOverview;
  const bestSellers = reportData?.bestSellers || [];

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales &amp; Bill History</h1>
          <p className="text-sm text-slate-500">
            Track daily revenue, inspect bills, process returns, and view top-selling items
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
                <div className="relative sm:col-span-4">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search bill # or customer..."
                    className="pl-9"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="RETURNED">Returned</option>
                  </Select>
                </div>
                <div className="flex items-center gap-2 sm:col-span-3">
                  <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Start date"
                  />
                </div>
                <div className="flex items-center gap-2 sm:col-span-3">
                  <span className="text-xs text-slate-400">to</span>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="End date"
                  />
                  {(startDate || endDate || statusFilter !== 'ALL' || search) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('ALL');
                        setStartDate('');
                        setEndDate('');
                        setPage(1);
                      }}
                    >
                      Reset
                    </Button>
                  )}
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
                  description="No bills match your current search or date filters."
                />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Bill No</th>
                          <th className="px-5 py-3">Date &amp; Time</th>
                          <th className="px-5 py-3">Customer</th>
                          <th className="px-5 py-3 text-right">Items</th>
                          <th className="px-5 py-3 text-right">Grand Total</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {bills.map((bill) => (
                          <tr key={bill._id} className="hover:bg-slate-50/80">
                            <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                              {bill.billNumber}
                            </td>
                            <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                              {formatDateTimeIST(bill.createdAt)}
                            </td>
                            <td className="px-5 py-3.5 text-slate-700">
                              {bill.customerName || 'Walk-in Customer'}
                            </td>
                            <td className="px-5 py-3.5 text-right text-slate-600">
                              {bill.items?.length || 0}
                            </td>
                            <td className="px-5 py-3.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                              {formatINR(bill.grandTotal)}
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <Badge variant={bill.status === 'RETURNED' ? 'danger' : 'success'}>
                                {bill.status}
                              </Badge>
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setSelectedBill(bill)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Button>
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
              {reportError ? (
                <ErrorState message={reportError} onRetry={fetchReports} />
              ) : reportLoading && !salesOverview ? (
                <Skeleton className="h-72 w-full" />
              ) : (
                <>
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
                      <div className="h-80 w-full rounded-lg border border-slate-200 p-4">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={salesOverview.dailyTrend}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              dataKey="date"
                              tick={{ fontSize: 12, fill: '#64748b' }}
                            />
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
