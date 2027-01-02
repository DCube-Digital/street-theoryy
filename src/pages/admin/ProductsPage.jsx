import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Shirt, X } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import ProductForm from '../../components/admin/ProductForm';
import ProductTable from '../../components/admin/ProductTable';
import { subscribeToAllCategoriesAdmin } from '../../services/categoryService';
import {
  softDeleteProductAdmin,
  subscribeToAllProductsAdmin,
  updateProductStatusAdmin,
} from '../../services/productService';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';

const PAGE_SIZE = 10;

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all-live');
  const [currentPage, setCurrentPage] = useState(1);

  const [formOpen, setFormOpen] = useState(() => searchParams.get('new') === '1');
  const [editingProduct, setEditingProduct] = useState(null);
  const [viewingProduct, setViewingProduct] = useState(null);
  const [viewingColorId, setViewingColorId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState('');

  useEffect(() => {
    let active = true;
    let productsSettled = false;
    let categoriesSettled = false;

    const markReady = () => {
      if (active && productsSettled && categoriesSettled) {
        setLoading(false);
      }
    };

    const unsubProducts = subscribeToAllProductsAdmin(
      (prodList) => {
        if (!active) return;
        setProducts(prodList);
        setError('');
        productsSettled = true;
        markReady();
      },
      (err) => {
        if (!active) return;
        setError(getReadableFirebaseError(err, 'Failed to load products.'));
        productsSettled = true;
        markReady();
      },
    );

    const unsubCategories = subscribeToAllCategoriesAdmin(
      (catList) => {
        if (!active) return;
        setCategories(catList);
        categoriesSettled = true;
        markReady();
      },
      (err) => {
        if (!active) return;
        setError(getReadableFirebaseError(err, 'Failed to load categories.'));
        categoriesSettled = true;
        markReady();
      },
    );

    return () => {
      active = false;
      unsubProducts();
      unsubCategories();
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all') {
        const matchesCat =
          p.categoryId === categoryFilter ||
          p.categorySlug === categoryFilter;
        if (!matchesCat) return false;
      }

      if (statusFilter === 'all-live') {
        if (p.status === 'deleted') return false;
      } else if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }

      if (q) {
        const variantSkus = (p.variants || []).map((v) => v.sku).join(' ');
        const text = [
          p.productName,
          p.productCode,
          p.description,
          p.categoryLabel,
          ...(p.tags || []),
          variantSkus,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }

      return true;
    });
  }, [products, searchQuery, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safePage]);

  const openAddForm = () => {
    setEditingProduct(null);
    setFormOpen(true);
    setNotice('');
  };

  const openEditForm = (product) => {
    setEditingProduct(product);
    setFormOpen(true);
    setNotice('');
  };

  const openViewModal = (product) => {
    setViewingProduct(product);
    setViewingColorId(product.colors?.[0]?.colorId || '');
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingProduct(null);
    if (searchParams.has('new')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleFormSaved = (successMessage) => {
    closeForm();
    setNotice(successMessage);
  };

  const handleSoftDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setError('');
    try {
      await softDeleteProductAdmin(deleteTarget);
      setNotice(
        `"${deleteTarget.productName}" has been soft-deleted (variants deactivated, historical order references & images preserved).`,
      );
      setDeleteTarget(null);
    } catch (err) {
      setError(err?.message || 'Unable to soft delete product.');
      setDeleteTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleRestoreAsInactive = async (product) => {
    setError('');
    try {
      await updateProductStatusAdmin(product, 'inactive');
      setViewingProduct(null);
      setNotice(`"${product.productName}" restored to Inactive status. Re-activate colors/variants when ready to publish.`);
    } catch (err) {
      setError(err?.message || 'Unable to restore product.');
    }
  };

  const handleToggleProductStatus = async (product) => {
    const nextStatus = product.status === 'active' ? 'inactive' : 'active';
    setStatusBusyId(product.productId);
    setError('');
    try {
      await updateProductStatusAdmin(product, nextStatus);
      setNotice(
        nextStatus === 'active'
          ? `"${product.productName}" is now Active and visible on customer pages.`
          : `"${product.productName}" is now Inactive and hidden from customer pages.`,
      );
    } catch (err) {
      setError(err?.message || 'Unable to update product status.');
    } finally {
      setStatusBusyId('');
    }
  };

  const viewedColor =
    viewingProduct?.colors?.find((c) => c.colorId === viewingColorId) ||
    viewingProduct?.colors?.[0] ||
    null;

  return (
    <AdminLayout
      title="Products"
      subtitle="Normalized Catalog & Inventory"
      actions={
        !formOpen ? (
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-2 min-h-11 bg-[#D4AF37] text-[#070709] px-4 text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E6C35A] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Product</span>
          </button>
        ) : null
      }
    >
      <div className="space-y-6">
        {notice ? (
          <div
            role="status"
            className="flex items-center justify-between gap-4 border border-[#D4AF37]/50 bg-[#181610] p-3.5 text-xs text-[#E6C35A]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notification"
              className="p-1 text-[#E6C35A] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="border border-red-500/60 bg-red-950/40 p-4 text-xs text-red-200">
            {error}
          </div>
        ) : null}

        {formOpen ? (
          <ProductForm
            initialProduct={editingProduct}
            existingProducts={products}
            categories={categories}
            onSaved={handleFormSaved}
            onCancel={closeForm}
          />
        ) : (
          <>
            {/* Search & Filters */}
            <search>
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1 flex items-center">
                  <Search
                    className="h-4 w-4 text-neutral-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="admin-product-search" className="visually-hidden">
                    Search products by name, code, tag, or SKU
                  </label>
                  <input
                    id="admin-product-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search by name, product code, SKU, or tag..."
                    className="w-full min-h-11 border border-[#2F2F3A] bg-[#18181F] pl-10 pr-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
                  />
                </div>

                <label htmlFor="admin-product-cat-filter" className="visually-hidden">
                  Filter by category
                </label>
                <select
                  id="admin-product-cat-filter"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="min-h-11 border border-[#2F2F3A] bg-[#18181F] px-3 text-xs uppercase tracking-[0.12em] text-white focus:border-[#D4AF37] cursor-pointer"
                >
                  <option value="all" className="bg-[#111115]">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.categoryId} value={cat.categoryId} className="bg-[#111115]">
                      {cat.categoryName}
                    </option>
                  ))}
                </select>

                <label htmlFor="admin-product-status-filter" className="visually-hidden">
                  Filter by status
                </label>
                <select
                  id="admin-product-status-filter"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="min-h-11 border border-[#2F2F3A] bg-[#18181F] px-3 text-xs uppercase tracking-[0.12em] text-white focus:border-[#D4AF37] cursor-pointer"
                >
                  <option value="all-live" className="bg-[#111115]">Live Catalog (Exclude Deleted)</option>
                  <option value="active" className="bg-[#111115]">Active</option>
                  <option value="draft" className="bg-[#111115]">Draft</option>
                  <option value="inactive" className="bg-[#111115]">Inactive</option>
                  <option value="deleted" className="bg-[#111115]">Soft-Deleted</option>
                  <option value="all" className="bg-[#111115]">All Statuses</option>
                </select>
              </div>
            </search>

            {loading ? (
              <div className="border border-[#272730] bg-[#111115] p-10 text-center text-xs text-neutral-400">
                Loading products, colors, and variants from Firestore...
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="border border-[#272730] bg-[#111115] p-12 text-center space-y-3">
                <Shirt className="h-8 w-8 mx-auto text-[#D4AF37]/70" aria-hidden="true" />
                <h2 className="text-sm font-medium tracking-[0.14em] uppercase text-white">
                  No Products Found
                </h2>
                <p className="text-xs text-neutral-400 max-w-md mx-auto">
                  {products.length === 0
                    ? 'Add your first product with color galleries, size variants, and automatic SKU generation.'
                    : 'No products match your current search or filter selection.'}
                </p>
                {products.length === 0 ? (
                  <button
                    type="button"
                    onClick={openAddForm}
                    className="inline-flex items-center gap-2 min-h-11 bg-[#D4AF37] text-[#070709] px-5 text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E6C35A] transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Product</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <ProductTable
                  products={paginatedProducts}
                  onView={openViewModal}
                  onEdit={openEditForm}
                  onToggleStatus={handleToggleProductStatus}
                  onDelete={setDeleteTarget}
                  statusBusyId={statusBusyId}
                />

                {totalPages > 1 ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#272730] pt-4 text-xs">
                    <span className="text-neutral-400">
                      Showing {(safePage - 1) * PAGE_SIZE + 1}–
                      {Math.min(safePage * PAGE_SIZE, filteredProducts.length)} of{' '}
                      {filteredProducts.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="min-h-10 border border-[#383846] bg-[#18181F] px-3 uppercase tracking-[0.12em] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        Previous
                      </button>
                      <span className="px-2 font-mono text-[#D4AF37]">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="min-h-10 border border-[#383846] bg-[#18181F] px-3 uppercase tracking-[0.12em] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </>
        )}
      </div>

      {/* View Product Detail Modal */}
      {viewingProduct ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-product-title"
        >
          <div className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto overscroll-contain border border-[#D4AF37]/40 bg-[#111115] p-4 sm:p-6 space-y-5 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#272730] pb-4">
              <div>
                <p className="text-[11px] tracking-[0.18em] uppercase text-[#D4AF37]">
                  {viewingProduct.categoryLabel} · {viewingProduct.productCode} · {viewingProduct.status}
                </p>
                <h2
                  id="view-product-title"
                  className="text-xl font-medium tracking-[0.08em] uppercase text-white"
                >
                  {viewingProduct.productName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                aria-label="Close product details"
                className="inline-flex h-9 w-9 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-[#272730] bg-[#18181F] p-3.5 text-xs">
              <div>
                <dt className="uppercase tracking-[0.12em] text-neutral-400">Gender</dt>
                <dd className="mt-0.5 font-medium text-white">{viewingProduct.gender || '—'}</dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.12em] text-neutral-400">Fit</dt>
                <dd className="mt-0.5 font-medium text-white">{viewingProduct.fit || '—'}</dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.12em] text-neutral-400">Material</dt>
                <dd className="mt-0.5 font-medium text-white">{viewingProduct.material || '—'}</dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.12em] text-neutral-400">Created</dt>
                <dd className="mt-0.5 font-medium text-white">{formatTimestamp(viewingProduct.createdAt)}</dd>
              </div>
            </dl>

            <p className="text-sm text-neutral-300 whitespace-pre-line leading-relaxed">
              {viewingProduct.description || 'No description provided.'}
            </p>

            {/* Color Tabs */}
            {(viewingProduct.colors || []).length > 0 ? (
              <div className="space-y-4 border-t border-[#272730] pt-4">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Product colors">
                  {viewingProduct.colors.map((col) => {
                    const active = viewedColor?.colorId === col.colorId;
                    return (
                      <button
                        key={col.colorId}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setViewingColorId(col.colorId)}
                        className={`inline-flex items-center gap-2 min-h-9 px-3 border text-xs uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                          active
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37] font-semibold'
                            : 'border-[#383846] bg-[#18181F] text-neutral-300 hover:border-white hover:text-white'
                        }`}
                      >
                        <span
                          className="h-3 w-3 border border-neutral-400 shrink-0"
                          style={{ backgroundColor: col.colorCode }}
                          aria-hidden="true"
                        />
                        <span>{col.colorName}</span>
                        {!col.isActive ? <span>(Inactive)</span> : null}
                      </button>
                    );
                  })}
                </div>

                {viewedColor ? (
                  <div className="space-y-4">
                    {viewedColor.images.length > 0 ? (
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                        {viewedColor.images.map((img, idx) => (
                          <div
                            key={img.imageId || idx}
                            className="aspect-[3/4] border border-[#272730] bg-[#18181F] overflow-hidden"
                          >
                            <img
                              src={img.imageUrl || img.imageURL}
                              alt={img.altText || `${viewingProduct.productName} ${viewedColor.colorName}`}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <div className="border border-[#272730] bg-[#16161C] overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#272730] bg-[#18181F] text-[10px] uppercase tracking-[0.14em] text-neutral-300">
                            <th scope="col" className="py-2 px-3">Size</th>
                            <th scope="col" className="py-2 px-3">SKU</th>
                            <th scope="col" className="py-2 px-3">Original</th>
                            <th scope="col" className="py-2 px-3">Selling</th>
                            <th scope="col" className="py-2 px-3">Stock</th>
                            <th scope="col" className="py-2 px-3">Active</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#24242C]">
                          {viewedColor.variants.map((v) => (
                            <tr key={v.variantId}>
                              <th scope="row" className="py-2 px-3 font-semibold text-left text-white">{v.size}</th>
                              <td className="py-2 px-3 font-mono text-[#D4AF37]">{v.sku || '—'}</td>
                              <td className="py-2 px-3 text-neutral-300">{formatCurrency(v.originalPrice)}</td>
                              <td className="py-2 px-3 font-semibold text-white">{formatCurrency(v.sellingPrice)}</td>
                              <td className="py-2 px-3 font-mono text-white">{v.stockQuantity}</td>
                              <td className="py-2 px-3 text-neutral-300">{v.isActive ? 'Yes' : 'No'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#272730] pt-4">
              {viewingProduct.status === 'deleted' ? (
                <button
                  type="button"
                  onClick={() => handleRestoreAsInactive(viewingProduct)}
                  className="min-h-10 border border-[#383846] bg-[#18181F] text-white px-5 text-xs tracking-[0.14em] uppercase hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  Restore as Inactive
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  const prod = viewingProduct;
                  setViewingProduct(null);
                  openEditForm(prod);
                }}
                className="min-h-10 bg-[#D4AF37] text-[#070709] px-5 text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E6C35A] transition-colors cursor-pointer"
              >
                Edit Product
              </button>
              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                className="min-h-10 border border-[#383846] bg-[#18181F] text-white px-5 text-xs tracking-[0.14em] uppercase hover:border-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Soft Delete Confirmation Dialog (DRD 4.2 #10 & 8.3) */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Soft Delete Product"
        message={
          deleteTarget
            ? `Soft-delete "${deleteTarget.productName}"? This sets status to Deleted, records deletedAt, deactivates all variants from customer checkout, and preserves SKU history, Cloudinary images, and historical order records.`
            : ''
        }
        confirmLabel="Soft Delete Product"
        onConfirm={handleSoftDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        busy={deleteBusy}
      />
    </AdminLayout>
  );
}
