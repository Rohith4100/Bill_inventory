import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Package,
  PackagePlus,
  PackageX,
  Plus,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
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
  ALLOWED_UNITS,
  formatINR,
  formatStock,
  getStockStatus,
  isCountUnit,
} from '../lib/format';

const FILTERS = [
  { key: 'all', label: 'All Products' },
  { key: 'low_stock', label: 'Low Stock' },
  { key: 'out_of_stock', label: 'Out of Stock' },
];

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState({
    totalProducts: 0,
    inStock: 0,
    lowStock: 0,
    outOfStock: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals
  const [addOpen, setAddOpen] = useState(false);
  const [editProduct, setEditProduct] = useState(null);
  const [restockProduct, setRestockProduct] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/products', {
        params: {
          search: debouncedSearch,
          stockStatus: stockFilter,
          page,
          limit: 12,
        },
      });
      setProducts(res.data.data);
      setSummary(res.data.summary);
      setPagination(res.data.pagination);
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, stockFilter, page]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleFilterChange = (key) => {
    setStockFilter(key);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Products &amp; Inventory</h1>
          <p className="text-sm text-slate-500">
            Manage hardware shop catalog, prices, and stock levels
          </p>
        </div>
        <Button variant="primary" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Product
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading && products.length === 0 ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-7 w-16" />
            </Card>
          ))
        ) : (
          <>
            <InventorySummaryCard
              label="Total Products"
              value={summary.totalProducts}
              icon={Package}
              tone="slate"
            />
            <InventorySummaryCard
              label="In Stock"
              value={summary.inStock}
              icon={CheckCircle2}
              tone="emerald"
            />
            <InventorySummaryCard
              label="Low Stock (< 10)"
              value={summary.lowStock}
              icon={AlertTriangle}
              tone="amber"
            />
            <InventorySummaryCard
              label="Out of Stock"
              value={summary.outOfStock}
              icon={PackageX}
              tone="red"
            />
          </>
        )}
      </div>

      {/* Filters & Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => handleFilterChange(f.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  stockFilter === f.key
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="pl-9"
            />
          </div>
        </div>

        {error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={fetchProducts} />
          </div>
        ) : loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products match your filter"
            description="Try adjusting your search or stock filter, or add a new product."
            action={
              <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" />
                Add Product
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Product Name</th>
                    <th className="px-5 py-3">Unit</th>
                    <th className="px-5 py-3 text-right">Selling Price</th>
                    <th className="px-5 py-3 text-right">Available Stock</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {products.map((product) => {
                    const status = getStockStatus(product.currentStock);
                    return (
                      <tr key={product._id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3.5 font-medium text-slate-900">
                          {product.name}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">{product.unit}</td>
                        <td className="px-5 py-3.5 text-right font-medium text-slate-900 whitespace-nowrap">
                          {formatINR(product.sellingPrice)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-slate-700 whitespace-nowrap">
                          {formatStock(product.currentStock, product.unit)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setEditProduct(product)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => setRestockProduct(product)}
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              Restock
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
              <span>
                Showing page <span className="font-semibold">{pagination.page}</span> of{' '}
                <span className="font-semibold">{pagination.totalPages}</span> ({pagination.total}{' '}
                products)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Modals */}
      <AddProductModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSuccess={() => {
          setAddOpen(false);
          fetchProducts();
        }}
      />

      <EditProductModal
        product={editProduct}
        onClose={() => setEditProduct(null)}
        onSuccess={() => {
          setEditProduct(null);
          fetchProducts();
        }}
      />

      <RestockModal
        product={restockProduct}
        onClose={() => setRestockProduct(null)}
        onSuccess={() => {
          setRestockProduct(null);
          fetchProducts();
        }}
      />
    </div>
  );
}

function InventorySummaryCard({ label, value, icon: Icon, tone }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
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

function AddProductModal({ open, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('piece');
  const [sellingPrice, setSellingPrice] = useState('');
  const [currentStock, setCurrentStock] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setUnit('piece');
      setSellingPrice('');
      setCurrentStock('');
      setFormError('');
    }
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    const price = Number(sellingPrice);
    if (sellingPrice === '' || !Number.isFinite(price) || price < 0) {
      setFormError('Selling price must be a valid non-negative number.');
      return;
    }
    const stock = Number(currentStock);
    if (currentStock === '' || !Number.isFinite(stock) || stock < 0) {
      setFormError('Initial stock must be a valid non-negative number.');
      return;
    }
    if (isCountUnit(unit) && !Number.isInteger(stock)) {
      setFormError(`Initial stock must be a whole number for unit "${unit}".`);
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/products', {
        name: name.trim(),
        unit,
        sellingPrice: price,
        currentStock: stock,
      });
      toast.success('Product added successfully');
      onSuccess();
    } catch (err) {
      setFormError(getApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add New Product" maxWidth="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {formError}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Product Name *</label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Claw Hammer 500g"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Unit *</label>
            <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
              {ALLOWED_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Selling Price (₹) *
            </label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Initial Stock *</label>
          <Input
            type="number"
            min="0"
            step={isCountUnit(unit) ? '1' : '0.001'}
            value={currentStock}
            onChange={(e) => setCurrentStock(e.target.value)}
            placeholder="0"
            required
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {isCountUnit(unit)
              ? 'Whole numbers only for count-based units.'
              : 'Decimal values allowed for weight/length/volume units.'}
          </p>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Adding...' : 'Add Product'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditProductModal({ product, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (product) {
      setName(product.name);
      setSellingPrice(String(product.sellingPrice));
      setFormError('');
    }
  }, [product]);

  if (!product) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    const price = Number(sellingPrice);
    if (sellingPrice === '' || !Number.isFinite(price) || price < 0) {
      setFormError('Selling price must be a valid non-negative number.');
      return;
    }

    setSubmitting(true);
    try {
      await api.patch(`/products/${product._id}`, {
        name: name.trim(),
        sellingPrice: price,
      });
      toast.success('Product updated');
      onSuccess();
    } catch (err) {
      setFormError(getApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title="Edit Product"
      subtitle="Price changes only apply to future bills; historical bills remain unchanged."
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {formError}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Product Name *</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Selling Price (₹ per {product.unit}) *
          </label>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={sellingPrice}
            onChange={(e) => setSellingPrice(e.target.value)}
            required
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function RestockModal({ product, onClose, onSuccess }) {
  const [quantityToAdd, setQuantityToAdd] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (product) {
      setQuantityToAdd('');
      setFormError('');
    }
  }, [product]);

  if (!product) return null;

  const parsedAdd = Number(quantityToAdd);
  const validAdd = Number.isFinite(parsedAdd) && parsedAdd > 0;
  const resultingStock = validAdd
    ? Math.round((product.currentStock + parsedAdd) * 1000) / 1000
    : product.currentStock;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!validAdd) {
      setFormError('Quantity to add must be greater than zero.');
      return;
    }
    if (isCountUnit(product.unit) && !Number.isInteger(parsedAdd)) {
      setFormError(`Restock quantity must be a whole number for unit "${product.unit}".`);
      return;
    }

    setSubmitting(true);
    try {
      await api.patch(`/products/${product._id}`, {
        restockQuantity: parsedAdd,
      });
      toast.success(`Restocked ${product.name}`);
      onSuccess();
    } catch (err) {
      setFormError(getApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title={`Restock: ${product.name}`}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
          <div>
            <div className="text-xs text-slate-500">Current Stock</div>
            <div className="mt-0.5 font-semibold text-slate-900">
              {formatStock(product.currentStock, product.unit)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Resulting Stock</div>
            <div className="mt-0.5 font-bold text-emerald-600">
              {formatStock(resultingStock, product.unit)}
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Quantity to Add ({product.unit}) *
          </label>
          <Input
            type="number"
            min={isCountUnit(product.unit) ? '1' : '0.001'}
            step={isCountUnit(product.unit) ? '1' : '0.001'}
            value={quantityToAdd}
            onChange={(e) => setQuantityToAdd(e.target.value)}
            placeholder="Enter quantity to add"
            required
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Updating...' : 'Confirm Restock'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
