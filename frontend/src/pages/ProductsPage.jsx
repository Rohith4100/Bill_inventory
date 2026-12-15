import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Image as ImageIcon,
  Package,
  PackagePlus,
  PackageX,
  Plus,
  Search,
  Upload,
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
  DEFAULT_PRODUCT_IMAGE,
  PRODUCT_CATEGORIES,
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
  const [categoryFilter, setCategoryFilter] = useState('All Products');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
          category: categoryFilter,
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
  }, [debouncedSearch, stockFilter, categoryFilter, page]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleFilterChange = (key) => {
    setStockFilter(key);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Products &amp; Inventory</h1>
          <p className="text-sm text-slate-500">
            Manage hardware shop catalog, categories, images, prices, and stock levels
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
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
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

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="sm:w-48"
              aria-label="Filter by category"
            >
              <option value="All Products">All Categories</option>
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products..."
                className="pl-9"
              />
            </div>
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
            description="Try adjusting your search, category, or stock filter, or add a new product."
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
                    <th className="px-5 py-3">Product</th>
                    <th className="px-5 py-3">Category</th>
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
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={product.imageUrl || DEFAULT_PRODUCT_IMAGE}
                              alt={product.name}
                              onError={(e) => {
                                e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                              }}
                              className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                            />
                            <span className="font-medium text-slate-900">{product.name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <Badge variant="info">{product.category || 'Hand Tools'}</Badge>
                        </td>
                        <td className="px-5 py-3 text-slate-600">{product.unit}</td>
                        <td className="px-5 py-3 text-right font-medium text-slate-900 whitespace-nowrap">
                          {formatINR(product.sellingPrice)}
                        </td>
                        <td className="px-5 py-3 text-right font-medium text-slate-700 whitespace-nowrap">
                          {formatStock(product.currentStock, product.unit)}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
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

function ImageField({ imageUrl, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    setPreviewError(false);
  }, [imageUrl]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (PNG, JPG, WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image file must be under 5 MB');
      return;
    }

    const formData = new FormData();
    formData.append('image', file);

    setUploading(true);
    try {
      const res = await api.post('/products/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onChange(res.data.data.imageUrl);
      toast.success('Image uploaded to cloud storage');
    } catch (err) {
      toast.error(getApiError(err).message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-slate-700">Product Image</label>
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
          <Upload className="h-3 w-3" />
          {uploading ? 'Uploading...' : 'Upload Image'}
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
          {previewError ? (
            <ImageIcon className="h-6 w-6 text-slate-300" />
          ) : (
            <img
              src={imageUrl || DEFAULT_PRODUCT_IMAGE}
              alt="Product preview"
              onError={() => setPreviewError(true)}
              className="h-full w-full object-contain p-1"
            />
          )}
        </div>
        <div className="flex-1 space-y-1">
          <Input
            value={imageUrl}
            onChange={(e) => onChange(e.target.value)}
            placeholder="/images/products/... or https://..."
          />
          <p className="text-[11px] text-slate-500">
            Enter a valid image URL or local asset path. File upload requires Cloudinary config.
          </p>
        </div>
      </div>
    </div>
  );
}

function AddProductModal({ open, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [imageUrl, setImageUrl] = useState(DEFAULT_PRODUCT_IMAGE);
  const [unit, setUnit] = useState('piece');
  const [sellingPrice, setSellingPrice] = useState('');
  const [currentStock, setCurrentStock] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setCategory(PRODUCT_CATEGORIES[0]);
      setImageUrl(DEFAULT_PRODUCT_IMAGE);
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
        category,
        imageUrl: imageUrl.trim() || DEFAULT_PRODUCT_IMAGE,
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
    <Modal open={open} onClose={onClose} title="Add New Product" maxWidth="max-w-lg">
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
            <label className="mb-1 block text-xs font-medium text-slate-700">Category *</label>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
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
        </div>

        <div className="grid grid-cols-2 gap-3">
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
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Initial Stock *
            </label>
            <Input
              type="number"
              min="0"
              step={isCountUnit(unit) ? '1' : '0.001'}
              value={currentStock}
              onChange={(e) => setCurrentStock(e.target.value)}
              placeholder="0"
              required
            />
          </div>
        </div>

        <ImageField imageUrl={imageUrl} onChange={setImageUrl} />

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
  const [category, setCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [imageUrl, setImageUrl] = useState(DEFAULT_PRODUCT_IMAGE);
  const [sellingPrice, setSellingPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (product) {
      setName(product.name);
      setCategory(product.category || PRODUCT_CATEGORIES[0]);
      setImageUrl(product.imageUrl || DEFAULT_PRODUCT_IMAGE);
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
        category,
        imageUrl: imageUrl.trim() || DEFAULT_PRODUCT_IMAGE,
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
      maxWidth="max-w-lg"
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

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Category *</label>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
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
        </div>

        <ImageField imageUrl={imageUrl} onChange={setImageUrl} />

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
