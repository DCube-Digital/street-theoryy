import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import ProductCard from '../../components/store/ProductCard';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  filterAndSortProducts,
  subscribeToActiveCategories,
  subscribeToActiveProducts,
} from '../../services/productService';
import {
  CORE_CATEGORIES,
  GENDER_OPTIONS,
  PRICE_RANGES,
  SORT_OPTIONS,
  STANDARD_SIZES,
  getCategoryBySlug,
  normalizeCategorySlug,
} from '../../utils/catalog';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

export default function Shop() {
  const { categorySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const rawCategoryParam = categorySlug
    ? categorySlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
    : 'all';

  const searchInput = searchParams.get('q') || '';
  const initialSort = searchParams.get('sort') || 'newest';

  const [categories, setCategories] = useState(
    CORE_CATEGORIES.map((c) => ({ ...c, categorySlug: c.slug, categoryName: c.name })),
  );
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedColor, setSelectedColor] = useState('all');
  const [selectedSize, setSelectedSize] = useState('all');
  const [selectedPriceRange, setSelectedPriceRange] = useState('all');
  const [selectedGender, setSelectedGender] = useState('all');
  const [selectedSort, setSelectedSort] = useState(initialSort);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const hasExactCategory = useMemo(
    () =>
      rawCategoryParam !== 'all' &&
      categories.some(
        (c) =>
          String(c.categorySlug || c.slug || '').toLowerCase() === rawCategoryParam ||
          String(c.categoryId || '').toLowerCase() === rawCategoryParam,
      ),
    [categories, rawCategoryParam],
  );

  const activeCategory =
    rawCategoryParam === 'all'
      ? 'all'
      : hasExactCategory
        ? rawCategoryParam
        : normalizeCategorySlug(rawCategoryParam);

  const matchedCategory = useMemo(() => {
    if (!categorySlug) return null;
    const fromDb = categories.find((c) => {
      const cSlug = String(c.categorySlug || c.slug || '').toLowerCase();
      const cId = String(c.categoryId || '').toLowerCase();
      return cSlug === activeCategory || cId === activeCategory;
    });
    if (fromDb) {
      return {
        name: fromDb.categoryName || fromDb.name,
        description: fromDb.description,
      };
    }
    return getCategoryBySlug(categorySlug);
  }, [categories, categorySlug, activeCategory]);

  const pageTitle = matchedCategory ? matchedCategory.name : 'Shop';
  useDocumentTitle(pageTitle);

  useEffect(() => {
    let active = true;

    const unsubCats = subscribeToActiveCategories(
      (catList) => {
        if (!active) return;
        setCategories(catList);
      },
      () => {},
    );

    const unsubscribe = subscribeToActiveProducts(
      (list) => {
        if (!active) return;
        setProducts(list);
        setError('');
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(
          getReadableFirebaseError(err, 'Unable to retrieve products from Firestore right now.'),
        );
        setLoading(false);
      },
    );

    return () => {
      active = false;
      unsubCats();
      unsubscribe();
    };
  }, []);

  // DRD Section 9: Only list colors & sizes backed by in-stock active variants
  const availableColors = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      (p.availableColors || []).forEach((col) => {
        const key = col.colorName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { colorName: col.colorName, colorCode: col.colorCode });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.colorName.localeCompare(b.colorName));
  }, [products]);

  const availableSizes = useMemo(() => {
    const discovered = new Set();
    products.forEach((p) => {
      (p.availableSizes || p.sizes || []).forEach((sz) => discovered.add(sz));
    });
    if (discovered.size === 0) return STANDARD_SIZES.slice(0, 6);
    const rank = new Map(STANDARD_SIZES.map((s, i) => [s, i]));
    return Array.from(discovered).sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999));
  }, [products]);

  const filteredProducts = useMemo(
    () =>
      filterAndSortProducts(products, {
        category: activeCategory,
        exactCategory: hasExactCategory,
        color: selectedColor,
        size: selectedSize,
        priceRange: selectedPriceRange,
        gender: selectedGender,
        search: searchInput,
        sort: selectedSort,
      }),
    [
      products,
      activeCategory,
      hasExactCategory,
      selectedColor,
      selectedSize,
      selectedPriceRange,
      selectedGender,
      searchInput,
      selectedSort,
    ],
  );

  const handleCategoryChange = (slug) => {
    const querySuffix = searchInput.trim() ? `?q=${encodeURIComponent(searchInput.trim())}` : '';
    if (slug === 'all') {
      navigate(`/shop${querySuffix}`);
    } else {
      navigate(`/category/${slug}${querySuffix}`);
    }
  };

  const handleSearchChange = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value.trim()) {
      next.set('q', value);
    } else {
      next.delete('q');
    }
    setSearchParams(next, { replace: true });
  };

  const handleClearSearch = () => {
    handleSearchChange('');
  };

  const handleResetAllFilters = () => {
    setSelectedColor('all');
    setSelectedSize('all');
    setSelectedPriceRange('all');
    setSelectedGender('all');
    setSelectedSort('newest');
    setSearchParams({}, { replace: true });
    if (activeCategory !== 'all') {
      navigate('/shop');
    }
  };

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    selectedColor !== 'all' ||
    selectedSize !== 'all' ||
    selectedPriceRange !== 'all' ||
    selectedGender !== 'all' ||
    activeCategory !== 'all';

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-10 space-y-8">
        {/* Page Heading */}
        <div className="border-b border-line pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] tracking-[0.22em] uppercase text-ink-muted">
              STREET.THEORYY Catalog
            </p>
            <h1 className="text-3xl sm:text-4xl font-light tracking-[0.08em] uppercase text-ink">
              {matchedCategory ? matchedCategory.name : 'All Apparel'}
            </h1>
            {matchedCategory?.description ? (
              <p className="text-sm text-ink-muted max-w-2xl">{matchedCategory.description}</p>
            ) : (
              <p className="text-sm text-ink-muted max-w-2xl">
                Explore T-Shirts, Shirts, Bottomwear, and Accessories engineered in clean monochrome.
              </p>
            )}
          </div>

          <p className="text-xs tracking-[0.14em] uppercase text-ink-muted" aria-live="polite">
            {loading
              ? 'Loading products...'
              : `${filteredProducts.length} ${filteredProducts.length === 1 ? 'Product' : 'Products'}`}
          </p>
        </div>

        {/* Search & Category Tabs Bar */}
        <search>
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1 flex items-center">
                <Search
                  className="h-4 w-4 text-ink-muted absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="shop-search-input" className="visually-hidden">
                  Search products by name, code, or tag
                </label>
                <input
                  id="shop-search-input"
                  type="search"
                  value={searchInput}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search by product name, tag, material, or code..."
                  className="w-full min-h-11 border border-line bg-surface pl-10 pr-10 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:bg-canvas"
                />
                {searchInput ? (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Clear search"
                    className="absolute right-1.5 inline-flex items-center justify-center h-8 w-8 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((prev) => !prev)}
                  aria-expanded={mobileFiltersOpen}
                  className="md:hidden inline-flex items-center gap-2 min-h-11 border border-line px-4 text-xs tracking-[0.14em] uppercase text-ink cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span>Filters</span>
                </button>

                <label htmlFor="shop-sort-select" className="visually-hidden">
                  Sort products
                </label>
                <select
                  id="shop-sort-select"
                  value={selectedSort}
                  onChange={(e) => setSelectedSort(e.target.value)}
                  className="min-h-11 border border-line bg-canvas px-3 text-xs tracking-[0.12em] uppercase text-ink focus:border-ink cursor-pointer"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Category Quick Navigation Pills */}
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
              <button
                type="button"
                onClick={() => handleCategoryChange('all')}
                className={`min-h-10 px-4 border text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                  activeCategory === 'all'
                    ? 'border-ink bg-ink text-canvas font-medium'
                    : 'border-line bg-canvas text-ink hover:border-ink'
                }`}
              >
                All
              </button>
              {categories.map((cat) => {
                const slug = cat.categorySlug || cat.slug;
                const name = cat.categoryName || cat.name;
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => handleCategoryChange(slug)}
                    className={`min-h-10 px-4 border text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                      activeCategory === slug
                        ? 'border-ink bg-ink text-canvas font-medium'
                        : 'border-line bg-canvas text-ink hover:border-ink'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>

            {/* Color, Size, Price & Gender Filters */}
            <div
              className={`${
                mobileFiltersOpen ? 'flex' : 'hidden md:flex'
              } flex-wrap items-center gap-4 pt-2 border-t border-line`}
            >
              <div className="flex items-center gap-2">
                <label
                  htmlFor="filter-color"
                  className="text-[11px] tracking-[0.16em] uppercase text-ink-muted"
                >
                  Color
                </label>
                <select
                  id="filter-color"
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="min-h-10 border border-line bg-canvas px-3 text-xs text-ink focus:border-ink cursor-pointer"
                >
                  <option value="all">All Colors</option>
                  {availableColors.map((col) => (
                    <option key={col.colorName} value={col.colorName}>
                      {col.colorName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="filter-size"
                  className="text-[11px] tracking-[0.16em] uppercase text-ink-muted"
                >
                  Size
                </label>
                <select
                  id="filter-size"
                  value={selectedSize}
                  onChange={(e) => setSelectedSize(e.target.value)}
                  className="min-h-10 border border-line bg-canvas px-3 text-xs text-ink focus:border-ink cursor-pointer"
                >
                  <option value="all">All Sizes</option>
                  {availableSizes.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="filter-price"
                  className="text-[11px] tracking-[0.16em] uppercase text-ink-muted"
                >
                  Price
                </label>
                <select
                  id="filter-price"
                  value={selectedPriceRange}
                  onChange={(e) => setSelectedPriceRange(e.target.value)}
                  className="min-h-10 border border-line bg-canvas px-3 text-xs text-ink focus:border-ink cursor-pointer"
                >
                  {PRICE_RANGES.map((range) => (
                    <option key={range.value} value={range.value}>
                      {range.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="filter-gender"
                  className="text-[11px] tracking-[0.16em] uppercase text-ink-muted"
                >
                  Gender
                </label>
                <select
                  id="filter-gender"
                  value={selectedGender}
                  onChange={(e) => setSelectedGender(e.target.value)}
                  className="min-h-10 border border-line bg-canvas px-3 text-xs text-ink focus:border-ink cursor-pointer"
                >
                  <option value="all">All</option>
                  {GENDER_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="min-h-10 px-3 text-xs tracking-[0.14em] uppercase text-ink-muted hover:text-ink underline underline-offset-4 cursor-pointer"
                >
                  Reset All Filters
                </button>
              ) : null}
            </div>
          </div>
        </search>

        {/* Product Listing Grid */}
        {error ? (
          <div role="alert" className="border border-ink bg-surface p-6 text-sm text-ink">
            {error}
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => (
              <div key={slot} className="border border-line bg-surface h-96 animate-pulse" />
            ))}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredProducts.map((product) => (
              <ProductCard key={product.productId} product={product} />
            ))}
          </div>
        ) : (
          <div className="border border-line bg-surface p-12 text-center space-y-4">
            <h2 className="text-base font-medium tracking-[0.14em] uppercase text-ink">
              No Matching Products Found
            </h2>
            <p className="text-sm text-ink-muted max-w-md mx-auto">
              {searchInput.trim()
                ? `No garments matched "${searchInput.trim()}". Try clearing your search or adjusting category, color, and size filters.`
                : 'There are currently no in-stock products matching your selected filters.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetAllFilters}
                className="inline-flex items-center min-h-11 bg-ink text-canvas px-6 text-xs font-medium tracking-[0.16em] uppercase hover:bg-neutral-800 cursor-pointer"
              >
                Clear Search &amp; Filters
              </button>
            ) : null}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
