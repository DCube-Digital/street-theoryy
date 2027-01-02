import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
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
  PRICE_RANGES,
  SORT_OPTIONS,
  STANDARD_SIZES,
  getCategoryBySlug,
  normalizeCategorySlug,
} from '../../utils/catalog';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

const SIZE_RANK = new Map(STANDARD_SIZES.map((size, idx) => [size, idx]));

function FilterSidebarGroups({
  categories,
  activeCategory,
  isCategoryRoute,
  onCategoryChange,
  availableColors,
  selectedColor,
  onToggleColor,
  availableSizes,
  selectedSize,
  onToggleSize,
  selectedPriceRange,
  onSelectPriceRange,
  productsLoading,
}) {
  return (
    <div className="space-y-6">
      {!isCategoryRoute && (
        <fieldset className="space-y-2.5 border-b border-[#272730] pb-6">
          <legend className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4B4BE] mb-2">
            Category
          </legend>
          <div className="space-y-1.5">
            <button
              type="button"
              aria-pressed={activeCategory === 'all'}
              onClick={() => onCategoryChange('all')}
              className={`w-full flex items-center justify-between min-h-[40px] px-3.5 py-2 rounded-xl border text-left text-xs font-medium tracking-wide transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 ${activeCategory === 'all'
                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/12 text-[#E6C35A] font-semibold'
                : 'border-transparent bg-transparent text-[#B4B4BE] hover:bg-[#18181F] hover:text-white'
                }`}
            >
              <span>All Apparel</span>
              {activeCategory === 'all' && (
                <Check className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" aria-hidden="true" />
              )}
            </button>

            {categories.map((cat) => {
              const slug = cat.categorySlug || cat.slug;
              const label = cat.categoryName || cat.name;
              const isSelected = activeCategory === slug;
              return (
                <button
                  key={slug}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onCategoryChange(slug)}
                  className={`w-full flex items-center justify-between min-h-[40px] px-3.5 py-2 rounded-xl border text-left text-xs font-medium tracking-wide transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 ${isSelected
                    ? 'border-[#D4AF37]/60 bg-[#D4AF37]/12 text-[#E6C35A] font-semibold'
                    : 'border-transparent bg-transparent text-[#B4B4BE] hover:bg-[#18181F] hover:text-white'
                    }`}
                >
                  <span>{label}</span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-3 border-b border-[#272730] pb-6">
        <div className="flex items-center justify-between gap-2 mb-1">
          <legend className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4B4BE]">
            Color
          </legend>
          {selectedColor !== 'all' && (
            <button
              type="button"
              onClick={() => onToggleColor('all')}
              className="text-[11px] font-medium text-[#D4AF37] hover:text-[#E6C35A] transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 rounded"
            >
              Clear
            </button>
          )}
        </div>

        {availableColors.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {availableColors.map((col) => {
              const isSelected = selectedColor.toLowerCase() === col.colorName.toLowerCase();
              return (
                <button
                  key={col.colorName}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggleColor(isSelected ? 'all' : col.colorName)}
                  className={`inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-full border text-xs transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 ${isSelected
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-white font-semibold shadow-[0_0_0_1px_rgba(212,175,55,0.35)]'
                    : 'border-[#272730] bg-[#18181F] text-[#B4B4BE] hover:border-white/30 hover:text-white'
                    }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-full border border-white/25 shrink-0"
                    style={{ backgroundColor: col.colorCode || '#71717A' }}
                  />
                  <span>{col.colorName}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#71717A]">
            {productsLoading ? 'Loading colors…' : 'No in-stock color options.'}
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-3 border-b border-[#272730] pb-6">
        <div className="flex items-center justify-between gap-2 mb-1">
          <legend className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4B4BE]">
            Size
          </legend>
          {selectedSize !== 'all' && (
            <button
              type="button"
              onClick={() => onToggleSize('all')}
              className="text-[11px] font-medium text-[#D4AF37] hover:text-[#E6C35A] transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 rounded"
            >
              Clear
            </button>
          )}
        </div>

        {availableSizes.length > 0 ? (
          <div className="grid grid-cols-3 gap-2">
            {availableSizes.map((size) => {
              const isSelected = selectedSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggleSize(isSelected ? 'all' : size)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-xs font-semibold uppercase tracking-wider transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 ${isSelected
                    ? 'border-[#D4AF37] bg-[#D4AF37] text-[#070709]'
                    : 'border-[#272730] bg-[#18181F] text-[#B4B4BE] hover:border-white/30 hover:text-white'
                    }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#71717A]">
            {productsLoading ? 'Loading sizes…' : 'No in-stock sizes available.'}
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 mb-1">
          <legend className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4B4BE]">
            Price
          </legend>
          {selectedPriceRange !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectPriceRange('all')}
              className="text-[11px] font-medium text-[#D4AF37] hover:text-[#E6C35A] transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 rounded"
            >
              Clear
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          {PRICE_RANGES.map((range) => {
            const isSelected = selectedPriceRange === range.value;
            return (
              <button
                key={range.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  onSelectPriceRange(
                    isSelected && range.value !== 'all' ? 'all' : range.value,
                  )
                }
                className={`w-full flex items-center justify-between min-h-[38px] px-3.5 py-2 rounded-xl border text-left text-xs transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 ${isSelected
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/12 text-[#E6C35A] font-semibold'
                  : 'border-[#272730]/70 bg-[#18181F]/60 text-[#B4B4BE] hover:border-white/25 hover:text-white'
                  }`}
              >
                <span>{range.label}</span>
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 rounded-full border transition ${isSelected
                    ? 'border-[#D4AF37] bg-[#D4AF37]'
                    : 'border-[#52525B] bg-transparent'
                    }`}
                />
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

function ShopCatalogContent({
  categorySlug,
  rawCategoryParam,
  categories,
  products,
  loading,
  error,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const searchInputId = useId();
  const sortSelectId = useId();
  const mobileDrawerId = useId();
  const mobileDialogTitleId = useId();

  const mobileDialogRef = useRef(null);
  const mobileSheetRef = useRef(null);

  const isCategoryRoute = Boolean(categorySlug && rawCategoryParam !== 'all');
  const searchInput = searchParams.get('q') || '';
  const selectedSort = searchParams.get('sort') || 'newest';

  const [selectedColor, setSelectedColor] = useState('all');
  const [selectedSize, setSelectedSize] = useState('all');
  const [selectedPriceRange, setSelectedPriceRange] = useState('all');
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
    if (!isCategoryRoute) return null;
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
  }, [categories, categorySlug, activeCategory, isCategoryRoute]);

  const pageTitle = matchedCategory ? matchedCategory.name : 'Shop';
  const headingText = matchedCategory ? matchedCategory.name : 'All Menswear';
  useDocumentTitle(pageTitle);

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    if (mobileFiltersOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileFiltersOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileFiltersOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia('(min-width: 1024px)');
    const handleViewportChange = (event) => {
      if (event.matches && mobileDialogRef.current?.open) {
        mobileDialogRef.current.close();
      }
    };
    media.addEventListener('change', handleViewportChange);
    return () => media.removeEventListener('change', handleViewportChange);
  }, []);

  // Isolate products to the active category before computing attribute options
  const categoryScopedProducts = useMemo(
    () =>
      filterAndSortProducts(products, {
        category: activeCategory,
        exactCategory: hasExactCategory,
      }),
    [products, activeCategory, hasExactCategory],
  );

  const availableColors = useMemo(() => {
    const colorMap = new Map();
    categoryScopedProducts.forEach((product) => {
      (product.availableColors || []).forEach((col) => {
        const key = String(col.colorName || '').trim().toLowerCase();
        if (key && !colorMap.has(key)) {
          colorMap.set(key, { colorName: col.colorName, colorCode: col.colorCode });
        }
      });
    });
    return Array.from(colorMap.values()).sort((a, b) => a.colorName.localeCompare(b.colorName));
  }, [categoryScopedProducts]);

  const availableSizes = useMemo(() => {
    const discovered = new Set();
    categoryScopedProducts.forEach((product) => {
      (product.availableSizes || product.sizes || []).forEach((sz) => {
        if (sz) discovered.add(sz);
      });
    });
    return Array.from(discovered).sort((a, b) => {
      const rankA = SIZE_RANK.get(a) ?? 999;
      const rankB = SIZE_RANK.get(b) ?? 999;
      if (rankA !== rankB) return rankA - rankB;
      return String(a).localeCompare(String(b));
    });
  }, [categoryScopedProducts]);

  const filteredProducts = useMemo(
    () =>
      filterAndSortProducts(categoryScopedProducts, {
        category: 'all',
        color: selectedColor,
        size: selectedSize,
        priceRange: selectedPriceRange,
        search: searchInput,
        sort: selectedSort,
      }),
    [
      categoryScopedProducts,
      selectedColor,
      selectedSize,
      selectedPriceRange,
      searchInput,
      selectedSort,
    ],
  );

  const selectedPriceLabel = useMemo(
    () => PRICE_RANGES.find((r) => r.value === selectedPriceRange)?.label || '',
    [selectedPriceRange],
  );

  const activeAttributeCount =
    (selectedColor !== 'all' ? 1 : 0) +
    (selectedSize !== 'all' ? 1 : 0) +
    (selectedPriceRange !== 'all' ? 1 : 0);

  const hasActiveAttributeOrSearch =
    activeAttributeCount > 0 || Boolean(searchInput.trim()) || selectedSort !== 'newest';

  const handleCategoryChange = (slug) => {
    const next = new URLSearchParams();
    if (searchInput.trim()) next.set('q', searchInput.trim());
    if (selectedSort && selectedSort !== 'newest') next.set('sort', selectedSort);
    const qs = next.toString();
    const suffix = qs ? `?${qs}` : '';
    if (slug === 'all') {
      navigate(`/shop${suffix}`);
    } else {
      navigate(`/category/${slug}${suffix}`);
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

  const handleSortChange = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== 'newest') {
      next.set('sort', value);
    } else {
      next.delete('sort');
    }
    setSearchParams(next, { replace: true });
  };

  const handleResetFilters = () => {
    setSelectedColor('all');
    setSelectedSize('all');
    setSelectedPriceRange('all');
    setSearchParams({}, { replace: true });
  };

  const handleMobileBackdropClick = (event) => {
    if (mobileSheetRef.current && !mobileSheetRef.current.contains(event.target)) {
      setMobileFiltersOpen(false);
    }
  };

  const activeCategoryLabel = matchedCategory
    ? matchedCategory.name
    : 'Menswear Catalog';

  return (
    <div className="min-h-dvh flex flex-col bg-[#070709] text-white">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1">
        {/* Main Sidebar + 3-Column Product Grid */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              {isCategoryRoute && (
                <nav aria-label="Breadcrumb">
                  <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[#8E8E9A]">
                    <li>
                      <Link
                        to="/"
                        className="hover:text-[#D4AF37] transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 rounded"
                      >
                        Home
                      </Link>
                    </li>
                    <li aria-hidden="true">
                      <ChevronRight className="h-3.5 w-3.5 text-[#52525B]" />
                    </li>
                    <li>
                      <Link
                        to="/shop"
                        className="hover:text-[#D4AF37] transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 rounded"
                      >
                        Shop
                      </Link>
                    </li>
                    <li aria-hidden="true">
                      <ChevronRight className="h-3.5 w-3.5 text-[#52525B]" />
                    </li>
                    <li aria-current="page" className="font-medium text-[#D4AF37]">
                      {activeCategoryLabel}
                    </li>
                  </ol>
                </nav>
              )}

              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white uppercase">
                {headingText}
              </h1>
            </div>

            {!loading && (
              <p className="text-xs font-medium text-[#B4B4BE]">
                <span className="font-semibold text-[#D4AF37] tabular-nums">
                  {filteredProducts.length}
                </span>{' '}
                {filteredProducts.length === 1 ? 'Piece' : 'Pieces'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* Desktop Left Filter Sidebar */}
            <aside
              aria-label="Product filters"
              className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20"
            >
              <div className="rounded-2xl border border-[#272730] bg-[#111115] p-5 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)]">
                <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-[#272730]">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal
                      className="h-4 w-4 text-[#D4AF37]"
                      aria-hidden="true"
                    />
                    <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-white">
                      Filters
                    </h2>
                    {activeAttributeCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#D4AF37] text-[#070709] text-[10px] font-bold">
                        {activeAttributeCount}
                      </span>
                    )}
                  </div>

                  {activeAttributeCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D4AF37] hover:text-[#E6C35A] transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2 rounded"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <div className="lg:max-h-[calc(100dvh-13rem)] lg:overflow-y-auto overscroll-contain pr-1">
                  <FilterSidebarGroups
                    categories={categories}
                    activeCategory={activeCategory}
                    isCategoryRoute={isCategoryRoute}
                    onCategoryChange={handleCategoryChange}
                    availableColors={availableColors}
                    selectedColor={selectedColor}
                    onToggleColor={setSelectedColor}
                    availableSizes={availableSizes}
                    selectedSize={selectedSize}
                    onToggleSize={setSelectedSize}
                    selectedPriceRange={selectedPriceRange}
                    onSelectPriceRange={setSelectedPriceRange}
                    productsLoading={loading}
                  />
                </div>
              </div>
            </aside>

            {/* Main Product Catalog Column */}
            <div className="lg:col-span-9 min-w-0 space-y-6">
              {/* Search, Mobile Filters Trigger & Sort Toolbar */}
              <search
                aria-label="Search and sort products"
                className="flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="relative flex-1">
                  <label htmlFor={searchInputId} className="sr-only">
                    Search products
                  </label>
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#71717A]"
                  />
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchInput}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder={
                      isCategoryRoute
                        ? `Search ${activeCategoryLabel.toLowerCase()} by name, color, or SKU…`
                        : 'Search menswear by name, category, color, or SKU…'
                    }
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-[#272730] bg-[#111115] text-sm text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:border-[#D4AF37] focus-visible:ring-1 focus-visible:ring-[#D4AF37]/50 transition"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => handleSearchChange('')}
                      aria-label="Clear search query"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center h-8 w-8 rounded-lg text-[#8E8E9A] hover:text-white hover:bg-[#18181F] transition focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(true)}
                    aria-expanded={mobileFiltersOpen}
                    aria-controls={mobileDrawerId}
                    className="lg:hidden inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#272730] bg-[#111115] text-xs font-semibold uppercase tracking-[0.14em] text-white hover:border-[#D4AF37]/60 transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                    <span>Filters</span>
                    {activeAttributeCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#D4AF37] text-[#070709] text-[10px] font-bold">
                        {activeAttributeCount}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-2.5">
                    <label
                      htmlFor={sortSelectId}
                      className="hidden sm:inline text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8E8E9A]"
                    >
                      Sort
                    </label>
                    <select
                      id={sortSelectId}
                      value={selectedSort}
                      onChange={(e) => handleSortChange(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-[#272730] bg-[#111115] px-3.5 py-2 text-xs sm:text-sm font-medium text-white focus-visible:outline-none focus-visible:border-[#D4AF37] focus-visible:ring-1 focus-visible:ring-[#D4AF37]/50 transition"
                    >
                      {SORT_OPTIONS.map((opt) => (
                        <option
                          key={opt.value}
                          value={opt.value}
                          className="bg-[#111115] text-white"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </search>

              {/* Active Filter Summary Chips */}
              {hasActiveAttributeOrSearch && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#71717A] mr-1">
                    Active:
                  </span>

                  {selectedColor !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedColor('all')}
                      className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs font-medium text-[#E6C35A] hover:bg-[#D4AF37]/20 transition focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                    >
                      <span>Color: {selectedColor}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {selectedSize !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedSize('all')}
                      className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs font-medium text-[#E6C35A] hover:bg-[#D4AF37]/20 transition focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                    >
                      <span>Size: {selectedSize}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {selectedPriceRange !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedPriceRange('all')}
                      className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs font-medium text-[#E6C35A] hover:bg-[#D4AF37]/20 transition focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                    >
                      <span>Price: {selectedPriceLabel}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {searchInput.trim() && (
                    <button
                      type="button"
                      onClick={() => handleSearchChange('')}
                      className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs font-medium text-[#E6C35A] hover:bg-[#D4AF37]/20 transition focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                    >
                      <span>Search: &ldquo;{searchInput.trim()}&rdquo;</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="ml-auto text-xs font-medium text-[#8E8E9A] hover:text-white underline underline-offset-4 transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] rounded"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {/* Error Alert */}
              {error && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-500/40 bg-red-950/35 px-5 py-4 text-sm text-red-200"
                >
                  {error}
                </div>
              )}

              {/* Product Grid (2 per Row Mobile, 3 per Row Desktop) */}
              {loading ? (
                <div
                  aria-label="Loading catalog"
                  aria-busy="true"
                  className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 min-h-[24rem]"
                />
              ) : filteredProducts.length > 0 ? (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
                  {filteredProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-[#272730] bg-[#111115] px-6 py-16 text-center space-y-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#D4AF37]">
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                      {hasActiveAttributeOrSearch
                        ? 'No matching pieces found'
                        : isCategoryRoute
                          ? `No in-stock pieces in ${activeCategoryLabel}`
                          : 'Catalog currently empty'}
                    </h2>
                    <p className="text-sm text-[#B4B4BE]">
                      {hasActiveAttributeOrSearch
                        ? 'Try removing a color, size, or price filter to reveal more silhouettes.'
                        : isCategoryRoute
                          ? 'New menswear drops in this category will appear here as soon as stock is live.'
                          : 'Check back soon for new Street Theory releases.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {hasActiveAttributeOrSearch && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="inline-flex items-center gap-2 min-h-[44px] px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E6C35A] text-xs font-bold uppercase tracking-[0.16em] text-[#070709] transition focus-visible:outline-2 focus-visible:outline-[#E6C35A] focus-visible:outline-offset-2"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset Filters</span>
                      </button>
                    )}

                    {isCategoryRoute && (
                      <Link
                        to="/shop"
                        className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-xl border border-[#272730] bg-[#18181F] hover:border-[#D4AF37]/60 text-xs font-semibold uppercase tracking-[0.16em] text-white transition focus-visible:outline-2 focus-visible:outline-[#D4AF37] focus-visible:outline-offset-2"
                      >
                        Browse All Menswear
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Filter Drawer Modal (< lg) */}
      <dialog
        ref={mobileDialogRef}
        id={mobileDrawerId}
        aria-labelledby={mobileDialogTitleId}
        onCancel={() => setMobileFiltersOpen(false)}
        onClose={() => setMobileFiltersOpen(false)}
        onClick={handleMobileBackdropClick}
        className="drawer-dialog-left fixed inset-0 lg:hidden"
      >
        <div
          ref={mobileSheetRef}
          className="flex h-dvh w-[min(22rem,88dvw)] flex-col border-r border-[#272730] bg-[#111115] text-white shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#272730] px-5 py-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
              <h2
                id={mobileDialogTitleId}
                className="text-xs font-semibold uppercase tracking-[0.2em] text-white"
              >
                {isCategoryRoute ? `Filter ${activeCategoryLabel}` : 'Filter Menswear'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              aria-label="Close filters"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#272730] bg-[#18181F] text-[#B4B4BE] hover:text-white hover:border-[#D4AF37]/50 transition focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-5">
            <FilterSidebarGroups
              categories={categories}
              activeCategory={activeCategory}
              isCategoryRoute={isCategoryRoute}
              onCategoryChange={(slug) => {
                setMobileFiltersOpen(false);
                handleCategoryChange(slug);
              }}
              availableColors={availableColors}
              selectedColor={selectedColor}
              onToggleColor={setSelectedColor}
              availableSizes={availableSizes}
              selectedSize={selectedSize}
              onToggleSize={setSelectedSize}
              selectedPriceRange={selectedPriceRange}
              onSelectPriceRange={setSelectedPriceRange}
              productsLoading={loading}
            />
          </div>

          <div className="flex items-center gap-3 border-t border-[#272730] bg-[#111115] p-4">
            {hasActiveAttributeOrSearch && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[44px] px-4 rounded-xl border border-[#272730] bg-[#18181F] text-xs font-semibold uppercase tracking-[0.14em] text-[#B4B4BE] hover:text-white transition focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="flex-1 min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C35A] text-xs font-bold uppercase tracking-[0.16em] text-[#070709] transition focus-visible:outline-2 focus-visible:outline-[#E6C35A] focus-visible:outline-offset-2"
            >
              View {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'Piece' : 'Pieces'}
            </button>
          </div>
        </div>
      </dialog>

      <Footer />
    </div>
  );
}

export default function Shop() {
  const { categorySlug } = useParams();

  const rawCategoryParam = categorySlug
    ? categorySlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
    : 'all';

  const [categories, setCategories] = useState(
    CORE_CATEGORIES.map((c) => ({ ...c, categorySlug: c.slug, categoryName: c.name })),
  );
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const unsubCats = subscribeToActiveCategories(
      (catList) => {
        if (!active) return;
        setCategories(catList);
      },
      () => { },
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

  return (
    <ShopCatalogContent
      key={rawCategoryParam}
      categorySlug={categorySlug}
      rawCategoryParam={rawCategoryParam}
      categories={categories}
      products={products}
      loading={loading}
      error={error}
    />
  );
}
