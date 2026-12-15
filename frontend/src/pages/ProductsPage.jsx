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
  RotateCcw,
  Search,
  Trash2,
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
  formatDateTimeIST,
  formatINR,
  formatStock,
  getStockStatus,
  isCountUnit,
} from '../lib/format';

const FILTERS = [
  { key: 'all', label: 'Active Products' },
  { key: 'low_stock', label: 'Low Stock' },
  { key: 'out_of_stock', label: 'Out of Stock' },
  { key: 'deleted', label: 'Deleted Products' },
];

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState({
    totalProducts: 0,
    inStock: 0,
    lowStock: 0,
    outOfStock: 0,
    deletedProducts: 0,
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

  const [createOpen, setCreateOpen] = useState(false);
  const [editProduct, setEditProduct] = useState(null);
  const [restockProduct, setRestockProduct] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [restoreTarget, setRestoreTarget] = useState(null);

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
      const isDeleted = stockFilter === 'deleted';
      const res = await api.get('/products', {
        params: {
          search: debouncedSearch,
          ...(isDeleted ? { status: 'deleted' } : { stockStatus: stockFilter }),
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

  const isDeletedTab = stockFilter === 'deleted';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Products &amp; Inventory</h1>
          <p className="text-sm text-slate-500">
            Manage hardware shop catalog, categories, images, prices, and stock levels
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Create Product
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  stockFilter === f.key
                    ? f.key === 'deleted'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{f.label}</span>
                {f.key === 'deleted' && summary.deletedProducts > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      stockFilter === 'deleted'
                        ? 'bg-white/20 text-white'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {summary.deletedProducts}
                  </span>
                )}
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
            icon={isDeletedTab ? Trash2 : Package}
            title={isDeletedTab ? 'No deleted products' : 'No products match your filter'}
            description={
              isDeletedTab
                ? 'Products deleted from active inventory will appear here and can be restored anytime.'
                : 'Try adjusting your search, category, or stock filter, or create a new product.'
            }
            action={
              !isDeletedTab && (
                <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create Product
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              {isDeletedTab ? (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Product</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3 text-right">Selling Price</th>
                      <th className="px-5 py-3 text-right">Remaining Stock</th>
                      <th className="px-5 py-3">Deleted At</th>
                      <th className="px-5 py-3">Deleted By</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {products.map((product) => (
                      <tr key={product._id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={product.imageUrl || DEFAULT_PRODUCT_IMAGE}
                              alt={product.name}
                              onError={(e) => {
                                e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                              }}
                              className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5 grayscale"
                            />
                            <div>
                              <div className="font-medium text-slate-900">{product.name}</div>
                              <div className="text-xs text-slate-500">Unit: {product.unit}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <Badge variant="neutral">{product.category || 'Hand Tools'}</Badge>
                        </td>
                        <td className="px-5 py-3 text-right font-medium text-slate-900 whitespace-nowrap">
                          {formatINR(product.sellingPrice)}
                        </td>
                        <td className="px-5 py-3 text-right font-medium text-slate-700 whitespace-nowrap">
                          {formatStock(product.currentStock, product.unit)}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTimeIST(product.deletedAt)}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-700 whitespace-nowrap">
                          {product.deletedBy ? (
                            <div>
                              <div className="font-medium">{product.deletedBy.displayName}</div>
                              <div className="text-slate-500">{product.deletedBy.counterName}</div>
                            </div>
                          ) : (
                            'Not Recorded'
                          )}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => setRestoreTarget(product)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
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
                              <div>
                                <div className="font-medium text-slate-900">{product.name}</div>
                                {product.description && (
                                  <div className="line-clamp-1 max-w-xs text-xs text-slate-500">
                                    {product.description}
                                  </div>
                                )}
                              </div>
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
                              <button
                                type="button"
                                title="Delete Product"
                                aria-label={`Delete ${product.name}`}
                                onClick={() => setDeleteTarget(product)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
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

      <CreateProductModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSuccess={() => {
          setCreateOpen(false);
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

      <DeleteProductModal
        product={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSuccess={() => {
          setDeleteTarget(null);
          fetchProducts();
        }}
      />

      <RestoreProductModal
        product={restoreTarget}
        onClose={() => setRestoreTarget(null)}
        onSuccess={() => {
          setRestoreTarget(null);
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
  const [dragging, setDragging] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');

  useEffect(() => {
    setPreviewError(false);
  }, [imageUrl]);

  const processFile = async (file) => {
    if (!file) return;
    setUploadNotice('');

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Only JPG, PNG, and WebP images are supported');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image file must be 5 MB or smaller');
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
      toast.success('Image uploaded to Cloudinary');
    } catch (err) {
      const apiErr = getApiError(err);
      if (apiErr.code === 'UPLOAD_NOT_CONFIGURED') {
        setUploadNotice(apiErr.message);
        toast.info('Cloudinary not configured — use an image URL or local asset path below.');
      } else {
        toast.error(apiErr.message);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700">Product Image</label>
        <span className="text-[11px] text-slate-500">JPG, PNG, WebP (Max 5 MB)</span>
      </div>

      {/* Drag and drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex items-center gap-3 rounded-lg border-2 border-dashed p-3 transition-colors ${
          dragging ? 'border-blue-500 bg-blue-50/70' : 'border-slate-300 bg-white'
        }`}
      >
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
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

        <div className="flex-1 text-xs">
          <p className="font-medium text-slate-700">
            {uploading ? 'Uploading image...' : 'Drag & drop an image here, or'}
          </p>
          <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
            <Upload className="h-3.5 w-3.5" />
            Browse Files
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) processFile(file);
                e.target.value = '';
              }}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {uploadNotice && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
          {uploadNotice}
        </div>
      )}

      <div>
        <Input
          value={imageUrl}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/images/products/... or https://..."
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Leave default for fallback placeholder, or enter an image URL / local asset path.
        </p>
      </div>
    </div>
  );
}

function CreateProductModal({ open, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [imageUrl, setImageUrl] = useState(DEFAULT_PRODUCT_IMAGE);
  const [unit, setUnit] = useState('piece');
  const [sellingPrice, setSellingPrice] = useState('');
  const [currentStock, setCurrentStock] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setCategory(PRODUCT_CATEGORIES[0]);
      setImageUrl(DEFAULT_PRODUCT_IMAGE);
      setUnit('piece');
      setSellingPrice('');
      setCurrentStock('');
      setDescription('');
      setFieldErrors({});
      setServerError('');
    }
  }, [open]);

  const validate = () => {
    const errs = {};
    if (!name.trim()) errs.name = 'Product name is required';
    if (!PRODUCT_CATEGORIES.includes(category)) errs.category = 'Select a valid category';
    if (!ALLOWED_UNITS.includes(unit)) errs.unit = 'Select a valid unit';

    const price = Number(sellingPrice);
    if (sellingPrice === '' || !Number.isFinite(price) || price < 0) {
      errs.sellingPrice = 'Enter a valid non-negative selling price';
    }

    const stock = Number(currentStock);
    if (currentStock === '' || !Number.isFinite(stock) || stock < 0) {
      errs.currentStock = 'Enter a valid non-negative initial stock';
    } else if (isCountUnit(unit) && !Number.isInteger(stock)) {
      errs.currentStock = `Stock must be a whole number for unit "${unit}"`;
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      await api.post('/products', {
        name: name.trim(),
        description: description.trim(),
        category,
        imageUrl: imageUrl.trim() || DEFAULT_PRODUCT_IMAGE,
        unit,
        sellingPrice: Number(sellingPrice),
        currentStock: Number(currentStock),
      });
      toast.success('Product created successfully');
      onSuccess();
    } catch (err) {
      setServerError(getApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create New Product" maxWidth="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {serverError}
          </div>
        )}

        <ImageField imageUrl={imageUrl} onChange={setImageUrl} />

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Product Name *</label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Claw Hammer 500g"
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
          )}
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
            {fieldErrors.category && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.category}</p>
            )}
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
            {fieldErrors.unit && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.unit}</p>
            )}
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
            />
            {fieldErrors.sellingPrice && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.sellingPrice}</p>
            )}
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
            />
            {fieldErrors.currentStock && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.currentStock}</p>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Description (Optional)
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional size, brand, or specification notes..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create Product'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditProductModal({ product, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [imageUrl, setImageUrl] = useState(DEFAULT_PRODUCT_IMAGE);
  const [sellingPrice, setSellingPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (product) {
      setName(product.name);
      setDescription(product.description || '');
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
        description: description.trim(),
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

        <ImageField imageUrl={imageUrl} onChange={setImageUrl} />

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

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Description (Optional)
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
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

function DeleteProductModal({ product, onClose, onSuccess }) {
  const [submitting, setSubmitting] = useState(false);

  if (!product) return null;

  const handleDelete = async () => {
    setSubmitting(true);
    try {
      await api.delete(`/products/${product._id}`);
      toast.success(`"${product.name}" moved to Deleted Products`);
      onSuccess();
    } catch (err) {
      toast.error(getApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title="Delete Product"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <img
            src={product.imageUrl || DEFAULT_PRODUCT_IMAGE}
            alt={product.name}
            onError={(e) => {
              e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
            }}
            className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
          />
          <div className="min-w-0 flex-1 text-xs">
            <div className="text-sm font-semibold text-slate-900 truncate">{product.name}</div>
            <div className="mt-0.5 text-slate-500">
              {product.category} &middot; {formatINR(product.sellingPrice)} / {product.unit}
            </div>
            <div className="mt-1 font-semibold text-slate-800">
              Current Stock: {formatStock(product.currentStock, product.unit)}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="space-y-1">
            {product.currentStock > 0 && (
              <p className="font-bold">
                Warning: This product still has {formatStock(product.currentStock, product.unit)}{' '}
                in stock!
              </p>
            )}
            <p>
              Deleting this product will remove it from active inventory and the billing
              catalogue. Historical bills will remain intact, and you can restore the product later
              from the Deleted Products tab.
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={submitting}>
            {submitting ? 'Deleting...' : 'Delete Product'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function RestoreProductModal({ product, onClose, onSuccess }) {
  const [submitting, setSubmitting] = useState(false);

  if (!product) return null;

  const handleRestore = async () => {
    setSubmitting(true);
    try {
      await api.patch(`/products/${product._id}/restore`);
      toast.success(`"${product.name}" restored to active inventory`);
      onSuccess();
    } catch (err) {
      toast.error(getApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title="Restore Product"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <img
            src={product.imageUrl || DEFAULT_PRODUCT_IMAGE}
            alt={product.name}
            onError={(e) => {
              e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
            }}
            className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
          />
          <div className="min-w-0 flex-1 text-xs">
            <div className="text-sm font-semibold text-slate-900 truncate">{product.name}</div>
            <div className="mt-0.5 text-slate-500">
              {product.category} &middot; {formatINR(product.sellingPrice)} / {product.unit}
            </div>
            <div className="mt-1 font-semibold text-emerald-700">
              Preserved Stock: {formatStock(product.currentStock, product.unit)}
            </div>
          </div>
        </div>

        <p className="text-sm text-slate-600">
          Restoring this product will make it active again in inventory and available for billing at
          both counters with its preserved stock and price.
        </p>

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="success" onClick={handleRestore} disabled={submitting}>
            {submitting ? 'Restoring...' : 'Restore Product'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
