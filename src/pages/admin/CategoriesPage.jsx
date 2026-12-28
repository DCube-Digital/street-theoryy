import { useEffect, useMemo, useState } from 'react';
import { FolderTree, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import CategoryForm from '../../components/admin/CategoryForm';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import {
  deleteCategoryAdmin,
  seedInitialCategoriesAdmin,
  subscribeToAllCategoriesAdmin,
  toggleCategoryStatusAdmin,
} from '../../services/categoryService';
import { subscribeToAllProductsAdmin } from '../../services/productService';
import { normalizeCategorySlug } from '../../utils/catalog';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    let active = true;
    let categoriesSettled = false;
    let productsSettled = false;

    const markReady = () => {
      if (active && categoriesSettled && productsSettled) {
        setLoading(false);
      }
    };

    const unsubCategories = subscribeToAllCategoriesAdmin(
      (catList) => {
        if (!active) return;
        setCategories(catList);
        setError('');
        categoriesSettled = true;
        markReady();
      },
      (err) => {
        if (!active) return;
        setError(getReadableFirebaseError(err, 'Unable to load categories.'));
        categoriesSettled = true;
        markReady();
      },
    );

    const unsubProducts = subscribeToAllProductsAdmin(
      (prodList) => {
        if (!active) return;
        setProducts(prodList);
        productsSettled = true;
        markReady();
      },
      (err) => {
        if (!active) return;
        setError(getReadableFirebaseError(err, 'Unable to load products.'));
        productsSettled = true;
        markReady();
      },
    );

    return () => {
      active = false;
      unsubCategories();
      unsubProducts();
    };
  }, []);

  const productCountByCategory = useMemo(() => {
    const map = new Map();
    for (const cat of categories) {
      const count = products.filter((prod) => {
        const matchId = prod.categoryId && prod.categoryId === cat.categoryId;
        const matchSlug =
          prod.categorySlug &&
          (prod.categorySlug === cat.categorySlug ||
            prod.categorySlug === normalizeCategorySlug(cat.categoryName));
        return matchId || matchSlug;
      }).length;
      map.set(cat.categoryId, count);
    }
    return map;
  }, [categories, products]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) =>
      `${c.categoryName} ${c.description} ${c.categorySlug}`.toLowerCase().includes(q),
    );
  }, [categories, searchQuery]);

  const handleSeedInitial = async () => {
    setBusyAction(true);
    setError('');
    try {
      await seedInitialCategoriesAdmin(categories);
      setNotice('Initial categories (T-Shirts, Shirts, Bottomwear, Accessories) initialized.');
    } catch (err) {
      setError(err?.message || 'Failed to initialize categories.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleStatus = async (cat) => {
    setBusyAction(true);
    setError('');
    try {
      await toggleCategoryStatusAdmin(cat.categoryId, !cat.isActive);
      setNotice(`"${cat.categoryName}" is now ${!cat.isActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      setError(err?.message || 'Could not update category status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setBusyAction(true);
    setError('');
    try {
      await deleteCategoryAdmin(deleteTarget);
      setNotice(`Category "${deleteTarget.categoryName}" deleted.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err?.message || 'Cannot delete category.');
      setDeleteTarget(null);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <AdminLayout
      title="Categories"
      subtitle="Collection Structure"
      actions={
        !formOpen ? (
          <div className="flex flex-wrap gap-2">
            {categories.length < 4 ? (
              <button
                type="button"
                disabled={busyAction}
                onClick={handleSeedInitial}
                className="min-h-11 border border-black bg-black px-4 text-xs font-medium tracking-[0.14em] uppercase text-white hover:bg-neutral-900 disabled:opacity-40 cursor-pointer"
              >
                Seed Core 4
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setEditingCategory(null);
                setFormOpen(true);
                setNotice('');
              }}
              className="inline-flex items-center gap-2 min-h-11 bg-black text-white px-4 text-xs font-medium tracking-[0.14em] uppercase hover:bg-neutral-800 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Category</span>
            </button>
          </div>
        ) : null
      }
    >
      <div className="space-y-6">
        {notice ? (
          <div
            role="status"
            className="flex items-center justify-between gap-4 border border-black bg-neutral-900 p-3.5 text-xs text-white"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notification"
              className="p-1 hover:bg-neutral-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="border border-black bg-neutral-900 p-4 text-xs text-white">
            {error}
          </div>
        ) : null}

        {formOpen ? (
          <CategoryForm
            initialCategory={editingCategory}
            existingCategories={categories}
            onSaved={(msg) => {
              setFormOpen(false);
              setEditingCategory(null);
              setNotice(msg);
            }}
            onCancel={() => {
              setFormOpen(false);
              setEditingCategory(null);
            }}
          />
        ) : (
          <>
            <search>
              <div className="relative max-w-md flex items-center">
                <Search
                  className="h-4 w-4 text-neutral-500 absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="admin-category-search" className="visually-hidden">
                  Search categories
                </label>
                <input
                  id="admin-category-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search categories..."
                  className="w-full min-h-11 border border-black bg-black pl-10 pr-3 text-sm text-white placeholder:text-neutral-500"
                />
              </div>
            </search>

            {loading ? (
              <div className="border border-neutral-800 bg-black p-10 text-center text-xs text-neutral-400">
                Loading categories...
              </div>
            ) : filteredCategories.length === 0 ? (
              <div className="border border-neutral-800 bg-black p-12 text-center space-y-4">
                <FolderTree className="h-8 w-8 mx-auto text-neutral-500" aria-hidden="true" />
                <h2 className="text-sm font-medium tracking-[0.14em] uppercase text-white">
                  No Categories Found
                </h2>
                <p className="text-xs text-neutral-400 max-w-md mx-auto">
                  Initialize the four core collections (T-Shirts, Shirts, Bottomwear, Accessories)
                  or create a custom category.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleSeedInitial}
                    className="min-h-11 border border-black bg-black px-4 text-xs uppercase tracking-[0.14em] text-white hover:bg-neutral-900 cursor-pointer"
                  >
                    Seed Initial Categories
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategory(null);
                      setFormOpen(true);
                    }}
                    className="min-h-11 bg-black text-white px-4 text-xs uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Add Category
                  </button>
                </div>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label="Categories table"
                className="border border-neutral-800 bg-black overflow-x-auto"
              >
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-black bg-neutral-900 text-[11px] font-semibold tracking-[0.16em] uppercase text-white">
                      <th scope="col" className="py-3.5 px-4">Order</th>
                      <th scope="col" className="py-3.5 px-4">Category</th>
                      <th scope="col" className="py-3.5 px-4">Description</th>
                      <th scope="col" className="py-3.5 px-4">Products</th>
                      <th scope="col" className="py-3.5 px-4">Status</th>
                      <th scope="col" className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-sm text-white">
                    {filteredCategories.map((cat) => {
                      const assignedCount = productCountByCategory.get(cat.categoryId) || 0;
                      return (
                        <tr key={cat.categoryId} className="hover:bg-neutral-900 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-xs text-neutral-400">
                            {cat.displayOrder === 999 ? '—' : cat.displayOrder}
                          </td>
                          <th scope="row" className="py-3.5 px-4 font-normal text-left">
                            <div className="flex items-center gap-3">
                              {cat.imageUrl ? (
                                <img
                                  src={cat.imageUrl}
                                  alt={cat.categoryName}
                                  className="h-11 w-11 border border-neutral-800 object-cover shrink-0"
                                />
                              ) : (
                                <div className="h-11 w-11 border border-neutral-800 bg-neutral-900 flex items-center justify-center shrink-0">
                                  <FolderTree className="h-4 w-4 text-neutral-500" aria-hidden="true" />
                                </div>
                              )}
                              <div>
                                <p className="font-medium text-white">{cat.categoryName}</p>
                                <p className="text-[11px] font-mono text-neutral-500">
                                  {cat.categorySlug}
                                </p>
                              </div>
                            </div>
                          </th>
                          <td className="py-3.5 px-4 text-xs text-neutral-300 max-w-xs">
                            {cat.description || '—'}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs">{assignedCount}</td>
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleToggleStatus(cat)}
                              className={`px-2.5 py-1 text-[10px] font-medium tracking-[0.14em] uppercase border cursor-pointer ${
                                cat.isActive
                                  ? 'border-black bg-black text-white'
                                  : 'border-black bg-black text-white'
                              }`}
                            >
                              {cat.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCategory(cat);
                                  setFormOpen(true);
                                  setNotice('');
                                }}
                                aria-label={`Edit ${cat.categoryName}`}
                                className="inline-flex h-9 w-9 items-center justify-center border border-neutral-700 bg-black text-white hover:border-black cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(cat)}
                                aria-label={`Delete ${cat.categoryName}`}
                                className="inline-flex h-9 w-9 items-center justify-center border border-neutral-700 bg-black text-white hover:bg-black hover:text-white cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.categoryName}"? Deletion is blocked automatically if any products reference this category.`
            : ''
        }
        confirmLabel="Delete Category"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
        busy={busyAction}
      />
    </AdminLayout>
  );
}
