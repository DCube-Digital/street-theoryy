import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  CORE_CATEGORIES,
  PRICE_RANGES,
  STANDARD_SIZES,
  getCategoryLabel,
  lookupPresetColorHex,
  normalizeCategorySlug,
} from '../utils/catalog';
import { getTimestampMillis } from '../utils/formatters';
import { COLLECTIONS } from '../utils/roles';
import { allocateUniqueSku, buildBaseSku, normalizeProductCode, toSlug } from '../utils/sku';
import { validateProductForm } from '../utils/validation';
import { normalizeCategoryDoc } from './categoryService';

const DEFAULT_FIRESTORE_DEPS = {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
};

function generateClientId(prefix = 'id') {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  }
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeUrlList(rawImages) {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .filter((entry) => typeof entry === 'string' && /^https?:\/\//i.test(entry.trim()))
    .map((entry) => entry.trim());
}

function normalizeStringList(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((entry) => typeof entry === 'string' && entry.trim().length > 0)
    .map((entry) => entry.trim());
}

function normalizeColorImageObjects(rawImages = []) {
  if (!Array.isArray(rawImages)) return [];
  const cleaned = rawImages
    .filter((img) => {
      if (!img) return false;
      const rawUrl = typeof img === 'string' ? img : img.imageUrl || img.imageURL;
      return typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl.trim());
    })
    .map((img, idx) => {
      if (typeof img === 'string') {
        const url = img.trim().replace(/^https?:\/\//i, (m) => m.toLowerCase());
        return {
          imageId: `img-${idx}`,
          imageUrl: url,
          imageURL: url,
          publicId: '',
          altText: '',
          displayOrder: idx + 1,
          isPrimary: idx === 0,
        };
      }

      const rawUrl = (img.imageUrl || img.imageURL || '').trim().replace(/^https?:\/\//i, (m) => m.toLowerCase());
      const orderNum = Number(img.displayOrder ?? img.sortOrder);
      return {
        imageId: typeof img.imageId === 'string' && img.imageId ? img.imageId : `img-${idx}`,
        imageUrl: rawUrl,
        imageURL: rawUrl,
        publicId: typeof img.publicId === 'string' ? img.publicId : typeof img.storagePath === 'string' ? img.storagePath : '',
        altText: typeof img.altText === 'string' ? img.altText.trim() : '',
        displayOrder: Number.isFinite(orderNum) && orderNum >= 0 ? Math.floor(orderNum) : idx + 1,
        isPrimary: Boolean(img.isPrimary),
      };
    });

  if (cleaned.length > 0 && !cleaned.some((i) => i.isPrimary)) {
    cleaned[0].isPrimary = true;
  }

  cleaned.sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.displayOrder - b.displayOrder;
  });

  return cleaned.map((img, idx) => ({
    ...img,
    isPrimary: idx === 0,
    displayOrder: idx + 1,
  }));
}

export function normalizeProductColorDoc(id, data = {}) {
  const images = normalizeColorImageObjects(data.images);
  const colorName = typeof data.colorName === 'string' && data.colorName.trim()
    ? data.colorName.trim()
    : 'Default';
  const rawHex = typeof data.colorCode === 'string' ? data.colorCode.trim() : '';
  const colorCode = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(rawHex)
    ? rawHex.toUpperCase()
    : lookupPresetColorHex(colorName);

  return {
    colorId: typeof data.colorId === 'string' && data.colorId ? data.colorId : id,
    productId: typeof data.productId === 'string' ? data.productId : '',
    colorName,
    colorCode,
    images,
    primaryImage: images[0]?.imageUrl || '',
    isActive: data.isActive !== false,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    createdAtMs: getTimestampMillis(data.createdAt),
  };
}

export function normalizeProductVariantDoc(id, data = {}) {
  const orig = Number(data.originalPrice ?? data.price);
  const originalPrice = Number.isFinite(orig) && orig > 0 ? orig : 0;
  const sell = Number(data.sellingPrice ?? data.discountPrice ?? originalPrice);
  const sellingPrice =
    Number.isFinite(sell) && sell > 0 && (originalPrice === 0 || sell <= originalPrice)
      ? sell
      : originalPrice;
  const stockRaw = Number(data.stockQuantity ?? data.stock ?? 0);
  const stockQuantity = Number.isFinite(stockRaw) ? Math.max(0, Math.floor(stockRaw)) : 0;

  return {
    variantId: typeof data.variantId === 'string' && data.variantId ? data.variantId : id,
    productId: typeof data.productId === 'string' ? data.productId : '',
    colorId: typeof data.colorId === 'string' ? data.colorId : '',
    sku: typeof data.sku === 'string' ? data.sku.trim().toUpperCase() : '',
    size: typeof data.size === 'string' ? data.size.trim() : '',
    originalPrice,
    sellingPrice,
    stockQuantity,
    isActive: data.isActive !== false,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    createdAtMs: getTimestampMillis(data.createdAt),
  };
}

export function normalizeProductDoc(id, data = {}) {
  const productName =
    (typeof data.productName === 'string' && data.productName.trim()) ||
    (typeof data.name === 'string' && data.name.trim()) ||
    'Untitled Garment';

  const productSlug =
    (typeof data.productSlug === 'string' && data.productSlug.trim()) ||
    toSlug(productName, id);

  const productCode = normalizeProductCode(data.productCode || '', productName);
  const deletedAt = data.deletedAt || null;

  const rawStatus = typeof data.status === 'string' ? data.status.trim().toLowerCase() : '';
  const status = deletedAt
    ? 'deleted'
    : ['draft', 'active', 'inactive', 'deleted'].includes(rawStatus)
      ? rawStatus
      : rawStatus === 'archived'
        ? 'deleted'
        : data.isActive === false
          ? 'inactive'
          : 'active';

  const categoryRaw = typeof data.category === 'string' ? data.category.trim() : '';
  const categoryId = typeof data.categoryId === 'string' ? data.categoryId.trim() : '';
  const tags = normalizeStringList(data.tags);

  return {
    productId: typeof data.productId === 'string' && data.productId ? data.productId : id,
    productName,
    name: productName,
    productSlug,
    productCode,
    description: typeof data.description === 'string' ? data.description.trim() : '',
    categoryId,
    category: categoryRaw,
    gender: ['Men', 'Women', 'Unisex'].includes(data.gender) ? data.gender : 'Men',
    material: typeof data.material === 'string' ? data.material.trim() : '',
    fit: typeof data.fit === 'string' ? data.fit.trim() : '',
    careInstructions: typeof data.careInstructions === 'string' ? data.careInstructions.trim() : '',
    tags,
    status,
    deletedAt,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    createdAtMs: getTimestampMillis(data.createdAt),
    // Legacy flat fields preserved strictly for backwards compatibility with pre-DRD docs
    __legacy: {
      price: typeof data.price === 'number' && data.price > 0 ? data.price : 0,
      discountPrice: typeof data.discountPrice === 'number' && data.discountPrice > 0 ? data.discountPrice : null,
      sizes: normalizeStringList(data.sizes),
      colors: normalizeStringList(data.colors),
      stockQuantity: Number.isFinite(Number(data.stockQuantity ?? data.stock))
        ? Math.max(0, Math.floor(Number(data.stockQuantity ?? data.stock)))
        : null,
      images: normalizeColorImageObjects(data.images?.length ? data.images : normalizeUrlList(data.imageUrls)),
    },
  };
}

function sortVariantsBySize(variants) {
  const rankMap = new Map(STANDARD_SIZES.map((sz, idx) => [sz.toUpperCase(), idx]));
  return [...variants].sort((a, b) => {
    const rA = rankMap.get(a.size.toUpperCase()) ?? 999;
    const rB = rankMap.get(b.size.toUpperCase()) ?? 999;
    if (rA !== rB) return rA - rB;
    return a.size.localeCompare(b.size);
  });
}

function buildLegacyFallbackColorsAndVariants(baseProduct) {
  const legacy = baseProduct.__legacy;
  const hasLegacyData =
    legacy.price > 0 ||
    legacy.colors.length > 0 ||
    legacy.sizes.length > 0 ||
    legacy.images.length > 0;
  if (!hasLegacyData) {
    return { colors: [], variants: [] };
  }

  const colorNames = legacy.colors.length > 0 ? legacy.colors : ['Default'];
  const sizes = legacy.sizes.length > 0 ? legacy.sizes : ['ONE SIZE'];
  const orig = legacy.price > 0 ? legacy.price : 999;
  const sell = legacy.discountPrice && legacy.discountPrice < orig ? legacy.discountPrice : orig;
  const stockPerVariant = legacy.stockQuantity ?? 10;

  const colors = colorNames.map((cName, idx) => ({
    colorId: `${baseProduct.productId}_legacy_${idx}`,
    productId: baseProduct.productId,
    colorName: cName,
    colorCode: lookupPresetColorHex(cName),
    images: legacy.images,
    primaryImage: legacy.images[0]?.imageUrl || '',
    isActive: true,
    createdAt: baseProduct.createdAt,
    updatedAt: baseProduct.updatedAt,
    createdAtMs: baseProduct.createdAtMs,
    __isLegacy: true,
  }));

  const variants = [];
  colors.forEach((col) => {
    sizes.forEach((sz) => {
      variants.push({
        variantId: `${col.colorId}_${sz}`,
        productId: baseProduct.productId,
        colorId: col.colorId,
        sku: buildBaseSku({
          categorySlugOrName: baseProduct.category || baseProduct.categoryId,
          productCode: baseProduct.productCode,
          colorName: col.colorName,
          size: sz,
        }),
        size: sz,
        originalPrice: orig,
        sellingPrice: sell,
        stockQuantity: stockPerVariant,
        isActive: true,
        createdAt: baseProduct.createdAt,
        updatedAt: baseProduct.updatedAt,
        createdAtMs: baseProduct.createdAtMs,
        __isLegacy: true,
      });
    });
  });

  return { colors, variants };
}

export function composeCatalogProducts({
  products = [],
  colors = [],
  variants = [],
  categories = [],
  includeInactive = false,
  includeDeleted = false,
} = {}) {
  const categoryById = new Map();
  const categoryBySlug = new Map();
  categories.forEach((cat) => {
    categoryById.set(cat.categoryId, cat);
    categoryBySlug.set(cat.categorySlug || cat.slug, cat);
  });

  const colorsByProduct = new Map();
  colors.forEach((col) => {
    if (!col.productId) return;
    if (!colorsByProduct.has(col.productId)) colorsByProduct.set(col.productId, []);
    colorsByProduct.get(col.productId).push(col);
  });

  const variantsByProduct = new Map();
  variants.forEach((v) => {
    if (!v.productId) return;
    if (!variantsByProduct.has(v.productId)) variantsByProduct.set(v.productId, []);
    variantsByProduct.get(v.productId).push(v);
  });

  const composed = [];

  for (const rawProduct of products) {
    if (!includeDeleted && (rawProduct.status === 'deleted' || rawProduct.deletedAt)) {
      continue;
    }
    if (!includeInactive && rawProduct.status !== 'active') {
      continue;
    }

    const catRecord =
      categoryById.get(rawProduct.categoryId) ||
      categoryBySlug.get(normalizeCategorySlug(rawProduct.category || rawProduct.categoryId));

    const categorySlug =
      catRecord?.categorySlug ||
      normalizeCategorySlug(rawProduct.category || rawProduct.categoryId || '');
    const categoryLabel =
      catRecord?.categoryName ||
      getCategoryLabel(rawProduct.category || rawProduct.categoryId || '');

    let prodColors = colorsByProduct.get(rawProduct.productId) || [];
    let prodVariants = variantsByProduct.get(rawProduct.productId) || [];

    if (prodColors.length === 0 && prodVariants.length === 0) {
      const legacyBundle = buildLegacyFallbackColorsAndVariants(rawProduct);
      prodColors = legacyBundle.colors;
      prodVariants = legacyBundle.variants;
    }

    prodColors = [...prodColors].sort((a, b) => a.createdAtMs - b.createdAtMs);
    const activeColorIds = new Set(prodColors.filter((c) => c.isActive).map((c) => c.colorId));

    const variantsByColor = new Map();
    prodVariants.forEach((v) => {
      if (!variantsByColor.has(v.colorId)) variantsByColor.set(v.colorId, []);
      variantsByColor.get(v.colorId).push(v);
    });

    const enrichedColors = prodColors
      .filter((c) => includeInactive || c.isActive)
      .map((c) => {
        const colVariants = sortVariantsBySize(variantsByColor.get(c.colorId) || []).filter(
          (v) => includeInactive || v.isActive,
        );
        const inStockCount = colVariants.filter((v) => v.isActive && v.stockQuantity > 0).length;
        return {
          ...c,
          variants: colVariants,
          hasInStockVariant: c.isActive && inStockCount > 0,
        };
      });

    const activeVariants = prodVariants.filter(
      (v) => v.isActive && activeColorIds.has(v.colorId),
    );
    const inStockVariants = activeVariants.filter((v) => v.stockQuantity > 0);

    // DRD 4.2 #7 & #12: Storefront products only appear when active and backed by active variants
    if (!includeInactive && activeVariants.length === 0) {
      continue;
    }

    const pricingPool =
      inStockVariants.length > 0
        ? inStockVariants
        : activeVariants.length > 0
          ? activeVariants
          : prodVariants;

    let minSellingPrice = 0;
    let maxSellingPrice = 0;
    let repOriginalPrice = 0;

    if (pricingPool.length > 0) {
      const sortedBySelling = [...pricingPool].sort((a, b) => a.sellingPrice - b.sellingPrice);
      minSellingPrice = sortedBySelling[0].sellingPrice;
      repOriginalPrice = sortedBySelling[0].originalPrice;
      maxSellingPrice = sortedBySelling[sortedBySelling.length - 1].sellingPrice;
    }

    const hasDiscount = minSellingPrice > 0 && repOriginalPrice > minSellingPrice;

    const totalStock = (includeInactive ? prodVariants : activeVariants).reduce(
      (sum, v) => sum + (v.stockQuantity || 0),
      0,
    );

    const primaryColor =
      enrichedColors.find((c) => c.hasInStockVariant && c.primaryImage) ||
      enrichedColors.find((c) => c.isActive && c.primaryImage) ||
      enrichedColors[0] ||
      null;

    const imageUrls = primaryColor
      ? primaryColor.images.map((img) => img.imageUrl)
      : rawProduct.__legacy.images.map((img) => img.imageUrl);

    const availableColors = enrichedColors.filter((c) => c.hasInStockVariant);
    const availableSizes = sortVariantsBySize(inStockVariants).reduce((acc, v) => {
      if (!acc.includes(v.size)) acc.push(v.size);
      return acc;
    }, []);

    const allSizes = sortVariantsBySize(activeVariants.length > 0 ? activeVariants : prodVariants).reduce(
      (acc, v) => {
        if (v.size && !acc.includes(v.size)) acc.push(v.size);
        return acc;
      },
      [],
    );

    const colorNames = enrichedColors.map((c) => c.colorName);

    const { __legacy: _ignoredLegacy, ...cleanProduct } = rawProduct;

    composed.push({
      ...cleanProduct,
      categorySlug,
      categoryLabel,
      colors: enrichedColors,
      variants: sortVariantsBySize(includeInactive ? prodVariants : activeVariants),
      activeVariants,
      inStockVariants,
      availableColors,
      availableSizes,
      sizes: availableSizes.length > 0 ? availableSizes : allSizes,
      colorNames,
      price: repOriginalPrice,
      originalPrice: repOriginalPrice,
      sellingPrice: minSellingPrice,
      effectivePrice: minSellingPrice,
      minSellingPrice,
      maxSellingPrice,
      hasPriceRange: maxSellingPrice > minSellingPrice,
      discountPrice: hasDiscount ? minSellingPrice : null,
      hasDiscount,
      stock: totalStock,
      stockQuantity: totalStock,
      isActive: cleanProduct.status === 'active' && !cleanProduct.deletedAt,
      isAvailable: cleanProduct.status === 'active' && !cleanProduct.deletedAt && inStockVariants.length > 0,
      primaryColorId: primaryColor?.colorId || '',
      primaryImage: primaryColor?.primaryImage || imageUrls[0] || '',
      imageUrls,
    });
  }

  composed.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return composed;
}

function mapActiveCategoriesSnapshot(snapshot) {
  const firestoreMap = new Map();

  snapshot.forEach((docSnap) => {
    const normalized = normalizeCategoryDoc(docSnap.id, docSnap.data());
    if (!normalized.categorySlug) return;
    firestoreMap.set(normalized.categorySlug, normalized);
  });

  if (firestoreMap.size === 0) {
    return CORE_CATEGORIES.map((core) => ({
      categoryId: core.slug,
      categoryName: core.name,
      name: core.name,
      categorySlug: core.slug,
      slug: core.slug,
      description: core.description,
      imageUrl: '',
      isActive: true,
      displayOrder: core.displayOrder,
    }));
  }

  return Array.from(firestoreMap.values()).sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    return a.categoryName.localeCompare(b.categoryName);
  });
}

export async function fetchActiveCategories(deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) return CORE_CATEGORIES;

  try {
    const q = deps.query(
      deps.collection(deps.db, COLLECTIONS.CATEGORIES),
      deps.where('isActive', '==', true),
    );
    const snapshot = await deps.getDocs(q);
    return mapActiveCategoriesSnapshot(snapshot);
  } catch {
    return CORE_CATEGORIES.map((core) => ({
      ...core,
      categoryId: core.slug,
      categoryName: core.name,
      categorySlug: core.slug,
      imageUrl: '',
    }));
  }
}

export function subscribeToActiveCategories(onData, onError, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    onData?.(CORE_CATEGORIES.map((core) => ({ ...core, imageUrl: '' })));
    return () => { };
  }

  const q = deps.query(
    deps.collection(deps.db, COLLECTIONS.CATEGORIES),
    deps.where('isActive', '==', true),
  );

  return deps.onSnapshot(
    q,
    (snapshot) => {
      onData?.(mapActiveCategoriesSnapshot(snapshot));
    },
    (err) => {
      onData?.(CORE_CATEGORIES.map((core) => ({ ...core, imageUrl: '' })));
      onError?.(err);
    },
  );
}

export async function fetchActiveProducts(deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const [catSnap, prodSnap, colorSnap, varSnap] = await Promise.all([
    deps.getDocs(deps.query(deps.collection(deps.db, COLLECTIONS.CATEGORIES), deps.where('isActive', '==', true))),
    deps.getDocs(deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCTS), deps.where('status', '==', 'active'))),
    deps.getDocs(deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCT_COLORS), deps.where('isActive', '==', true))),
    deps.getDocs(deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCT_VARIANTS), deps.where('isActive', '==', true))),
  ]);

  return composeCatalogProducts({
    categories: catSnap.docs.map((d) => normalizeCategoryDoc(d.id, d.data())),
    products: prodSnap.docs.map((d) => normalizeProductDoc(d.id, d.data())),
    colors: colorSnap.docs.map((d) => normalizeProductColorDoc(d.id, d.data())),
    variants: varSnap.docs.map((d) => normalizeProductVariantDoc(d.id, d.data())),
    includeInactive: false,
    includeDeleted: false,
  });
}

export function subscribeToActiveProducts(onData, onError, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => { };
  }

  const state = {
    categories: [],
    products: [],
    colors: [],
    variants: [],
    productsReady: false,
    colorsReady: false,
    variantsReady: false,
  };

  const emitIfReady = () => {
    if (!state.productsReady || !state.colorsReady || !state.variantsReady) return;
    onData?.(
      composeCatalogProducts({
        categories: state.categories,
        products: state.products,
        colors: state.colors,
        variants: state.variants,
        includeInactive: false,
        includeDeleted: false,
      }),
    );
  };

  const unsubCats = deps.onSnapshot(
    deps.query(deps.collection(deps.db, COLLECTIONS.CATEGORIES), deps.where('isActive', '==', true)),
    (snap) => {
      state.categories = snap.docs.map((d) => normalizeCategoryDoc(d.id, d.data()));
      emitIfReady();
    },
    () => {
      // Categories are optional enrichment; fall back gracefully
    },
  );

  const unsubProds = deps.onSnapshot(
    deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCTS), deps.where('status', '==', 'active')),
    (snap) => {
      state.products = snap.docs.map((d) => normalizeProductDoc(d.id, d.data()));
      state.productsReady = true;
      emitIfReady();
    },
    (err) => {
      onError?.(err);
    },
  );

  const unsubColors = deps.onSnapshot(
    deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCT_COLORS), deps.where('isActive', '==', true)),
    (snap) => {
      state.colors = snap.docs.map((d) => normalizeProductColorDoc(d.id, d.data()));
      state.colorsReady = true;
      emitIfReady();
    },
    (err) => {
      onError?.(err);
    },
  );

  const unsubVariants = deps.onSnapshot(
    deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCT_VARIANTS), deps.where('isActive', '==', true)),
    (snap) => {
      state.variants = snap.docs.map((d) => normalizeProductVariantDoc(d.id, d.data()));
      state.variantsReady = true;
      emitIfReady();
    },
    (err) => {
      onError?.(err);
    },
  );

  return () => {
    unsubCats();
    unsubProds();
    unsubColors();
    unsubVariants();
  };
}

export async function fetchProductById(productId, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }
  if (!productId) return null;

  try {
    const prodSnap = await deps.getDoc(deps.doc(deps.db, COLLECTIONS.PRODUCTS, productId));
    if (!prodSnap.exists()) return null;
    const prod = normalizeProductDoc(prodSnap.id, prodSnap.data());
    if (prod.status !== 'active' || prod.deletedAt) return null;

    const [colorSnap, varSnap, catSnap] = await Promise.all([
      deps.getDocs(
        deps.query(
          deps.collection(deps.db, COLLECTIONS.PRODUCT_COLORS),
          deps.where('productId', '==', productId),
          deps.where('isActive', '==', true),
        ),
      ),
      deps.getDocs(
        deps.query(
          deps.collection(deps.db, COLLECTIONS.PRODUCT_VARIANTS),
          deps.where('productId', '==', productId),
          deps.where('isActive', '==', true),
        ),
      ),
      prod.categoryId
        ? deps.getDoc(deps.doc(deps.db, COLLECTIONS.CATEGORIES, prod.categoryId)).catch(() => null)
        : Promise.resolve(null),
    ]);

    const categories =
      catSnap && catSnap.exists() ? [normalizeCategoryDoc(catSnap.id, catSnap.data())] : [];

    const composed = composeCatalogProducts({
      categories,
      products: [prod],
      colors: colorSnap.docs.map((d) => normalizeProductColorDoc(d.id, d.data())),
      variants: varSnap.docs.map((d) => normalizeProductVariantDoc(d.id, d.data())),
      includeInactive: false,
      includeDeleted: false,
    });

    return composed[0] || null;
  } catch (err) {
    if (err?.code === 'permission-denied') {
      return null;
    }
    throw err;
  }
}

export function subscribeToProductById(
  productId,
  onData,
  onError,
  deps = DEFAULT_FIRESTORE_DEPS,
) {
  if (!deps.db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => { };
  }
  if (!productId) {
    onData?.(null);
    return () => { };
  }

  const state = {
    product: undefined,
    colors: [],
    variants: [],
    categories: [],
    productReady: false,
    colorsReady: false,
    variantsReady: false,
  };

  const emitIfReady = () => {
    if (!state.productReady || !state.colorsReady || !state.variantsReady) return;
    if (!state.product || state.product.status !== 'active' || state.product.deletedAt) {
      onData?.(null);
      return;
    }
    const composed = composeCatalogProducts({
      categories: state.categories,
      products: [state.product],
      colors: state.colors,
      variants: state.variants,
      includeInactive: false,
      includeDeleted: false,
    });
    onData?.(composed[0] || null);
  };

  const unsubProd = deps.onSnapshot(
    deps.doc(deps.db, COLLECTIONS.PRODUCTS, productId),
    (snap) => {
      state.product = snap.exists() ? normalizeProductDoc(snap.id, snap.data()) : null;
      state.productReady = true;
      emitIfReady();
    },
    (err) => {
      if (err?.code === 'permission-denied') {
        onData?.(null);
        return;
      }
      onError?.(err);
    },
  );

  const unsubColors = deps.onSnapshot(
    deps.query(
      deps.collection(deps.db, COLLECTIONS.PRODUCT_COLORS),
      deps.where('productId', '==', productId),
      deps.where('isActive', '==', true),
    ),
    (snap) => {
      state.colors = snap.docs.map((d) => normalizeProductColorDoc(d.id, d.data()));
      state.colorsReady = true;
      emitIfReady();
    },
    (err) => {
      if (err?.code !== 'permission-denied') onError?.(err);
    },
  );

  const unsubVariants = deps.onSnapshot(
    deps.query(
      deps.collection(deps.db, COLLECTIONS.PRODUCT_VARIANTS),
      deps.where('productId', '==', productId),
      deps.where('isActive', '==', true),
    ),
    (snap) => {
      state.variants = snap.docs.map((d) => normalizeProductVariantDoc(d.id, d.data()));
      state.variantsReady = true;
      emitIfReady();
    },
    (err) => {
      if (err?.code !== 'permission-denied') onError?.(err);
    },
  );

  const unsubCats = deps.onSnapshot(
    deps.query(deps.collection(deps.db, COLLECTIONS.CATEGORIES), deps.where('isActive', '==', true)),
    (snap) => {
      state.categories = snap.docs.map((d) => normalizeCategoryDoc(d.id, d.data()));
      emitIfReady();
    },
    () => { },
  );

  return () => {
    unsubProd();
    unsubColors();
    unsubVariants();
    unsubCats();
  };
}

export function filterAndSortProducts(
  products,
  {
    category = 'all',
    exactCategory = false,
    color = 'all',
    size = 'all',
    priceRange = 'all',
    gender = 'all',
    search = '',
    sort = 'newest',
  } = {},
) {
  const rawCategory =
    typeof category === 'string' && category !== 'all'
      ? category.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'all'
      : 'all';
  const normalizedCategory = rawCategory !== 'all' ? normalizeCategorySlug(rawCategory) : 'all';
  const normalizedColor = typeof color === 'string' && color !== 'all' ? color.trim().toLowerCase() : 'all';
  const normalizedSize = typeof size === 'string' && size !== 'all' ? size.trim().toLowerCase() : 'all';
  const normalizedGender = typeof gender === 'string' && gender !== 'all' ? gender.trim().toLowerCase() : 'all';
  const normalizedSearch = typeof search === 'string' ? search.trim().toLowerCase() : '';
  const selectedRange = PRICE_RANGES.find((range) => range.value === priceRange) || PRICE_RANGES[0];

  const filtered = products.filter((product) => {
    if (rawCategory !== 'all') {
      const prodSlug = String(product.categorySlug || '').trim().toLowerCase();
      const prodCatId = String(product.categoryId || '').trim().toLowerCase();
      const exactHit = prodSlug === rawCategory || prodCatId === rawCategory;
      if (exactCategory) {
        if (!exactHit) return false;
      } else if (!exactHit && prodSlug !== normalizedCategory) {
        return false;
      }
    }

    if (normalizedGender !== 'all' && String(product.gender || '').toLowerCase() !== normalizedGender) {
      return false;
    }

    // DRD Section 9: Color & size filters only match when at least one active matching variant has stock > 0
    const inStock = product.inStockVariants || [];

    if (normalizedColor !== 'all') {
      const matchingColorIds = new Set(
        (product.colors || [])
          .filter(
            (c) =>
              c.isActive &&
              (c.colorName.toLowerCase() === normalizedColor ||
                c.colorId.toLowerCase() === normalizedColor),
          )
          .map((c) => c.colorId),
      );
      if (matchingColorIds.size === 0) return false;
      const hasInStockInColor = inStock.some((v) => matchingColorIds.has(v.colorId));
      if (!hasInStockInColor) return false;
    }

    if (normalizedSize !== 'all') {
      const hasInStockInSize = inStock.some((v) => {
        if (v.size.toLowerCase() !== normalizedSize) return false;
        if (normalizedColor === 'all') return true;
        const col = (product.colors || []).find((c) => c.colorId === v.colorId);
        return col && col.colorName.toLowerCase() === normalizedColor;
      });
      if (!hasInStockInSize) return false;
    }

    if (selectedRange.value !== 'all') {
      const pricePool = inStock.length > 0 ? inStock : product.variants || [];
      if (pricePool.length > 0) {
        const matchesRange = pricePool.some(
          (v) => v.sellingPrice >= selectedRange.min && v.sellingPrice <= selectedRange.max,
        );
        if (!matchesRange) return false;
      } else if (
        product.effectivePrice < selectedRange.min ||
        product.effectivePrice > selectedRange.max
      ) {
        return false;
      }
    }

    if (normalizedSearch) {
      const haystack = [
        product.productName,
        product.productCode,
        product.categoryLabel,
        product.material,
        product.fit,
        ...(product.tags || []),
        product.description,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedSearch)) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  switch (sort) {
    case 'price-asc':
      sorted.sort((a, b) => a.effectivePrice - b.effectivePrice);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.effectivePrice - a.effectivePrice);
      break;
    case 'name-asc':
      sorted.sort((a, b) => a.productName.localeCompare(b.productName));
      break;
    case 'newest':
    default:
      sorted.sort((a, b) => b.createdAtMs - a.createdAtMs);
      break;
  }

  return sorted;
}

// ============================================================================
// Admin Product, Color & Variant CRUD Operations (Spark-Plan Transactional)
// ============================================================================

export function generateNewProductId() {
  if (!db) {
    return generateClientId('prod');
  }
  return doc(collection(db, COLLECTIONS.PRODUCTS)).id;
}

export function generateNewColorId() {
  if (!db) {
    return generateClientId('clr');
  }
  return doc(collection(db, COLLECTIONS.PRODUCT_COLORS)).id;
}

export function generateNewVariantId() {
  if (!db) {
    return generateClientId('var');
  }
  return doc(collection(db, COLLECTIONS.PRODUCT_VARIANTS)).id;
}

export async function fetchAllProductsAdmin(deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const [catSnap, prodSnap, colorSnap, varSnap] = await Promise.all([
    deps.getDocs(deps.collection(deps.db, COLLECTIONS.CATEGORIES)),
    deps.getDocs(deps.collection(deps.db, COLLECTIONS.PRODUCTS)),
    deps.getDocs(deps.collection(deps.db, COLLECTIONS.PRODUCT_COLORS)),
    deps.getDocs(deps.collection(deps.db, COLLECTIONS.PRODUCT_VARIANTS)),
  ]);

  return composeCatalogProducts({
    categories: catSnap.docs.map((d) => normalizeCategoryDoc(d.id, d.data())),
    products: prodSnap.docs.map((d) => normalizeProductDoc(d.id, d.data())),
    colors: colorSnap.docs.map((d) => normalizeProductColorDoc(d.id, d.data())),
    variants: varSnap.docs.map((d) => normalizeProductVariantDoc(d.id, d.data())),
    includeInactive: true,
    includeDeleted: true,
  });
}

export function subscribeToAllProductsAdmin(onData, onError, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => { };
  }

  const state = {
    categories: [],
    products: [],
    colors: [],
    variants: [],
    categoriesReady: false,
    productsReady: false,
    colorsReady: false,
    variantsReady: false,
  };

  const emitIfReady = () => {
    if (!state.productsReady || !state.colorsReady || !state.variantsReady) return;
    onData?.(
      composeCatalogProducts({
        categories: state.categories,
        products: state.products,
        colors: state.colors,
        variants: state.variants,
        includeInactive: true,
        includeDeleted: true,
      }),
    );
  };

  const unsubCats = deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.CATEGORIES),
    (snap) => {
      state.categories = snap.docs.map((d) => normalizeCategoryDoc(d.id, d.data()));
      state.categoriesReady = true;
      emitIfReady();
    },
    (err) => onError?.(err),
  );

  const unsubProds = deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.PRODUCTS),
    (snap) => {
      state.products = snap.docs.map((d) => normalizeProductDoc(d.id, d.data()));
      state.productsReady = true;
      emitIfReady();
    },
    (err) => onError?.(err),
  );

  const unsubColors = deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.PRODUCT_COLORS),
    (snap) => {
      state.colors = snap.docs.map((d) => normalizeProductColorDoc(d.id, d.data()));
      state.colorsReady = true;
      emitIfReady();
    },
    (err) => onError?.(err),
  );

  const unsubVariants = deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.PRODUCT_VARIANTS),
    (snap) => {
      state.variants = snap.docs.map((d) => normalizeProductVariantDoc(d.id, d.data()));
      state.variantsReady = true;
      emitIfReady();
    },
    (err) => onError?.(err),
  );

  return () => {
    unsubCats();
    unsubProds();
    unsubColors();
    unsubVariants();
  };
}

function normalizeTagsInput(rawTags) {
  const arr = Array.isArray(rawTags)
    ? rawTags
    : typeof rawTags === 'string'
      ? rawTags.split(',')
      : [];

  const seen = new Set();
  const clean = [];
  for (const raw of arr) {
    const t = String(raw || '').trim().toLowerCase().slice(0, 40);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    clean.push(t);
    if (clean.length >= 20) break;
  }
  return clean;
}

function sanitizeColorImagesForWrite(rawImages, colorName) {
  return [...(rawImages || [])]
    .slice(0, 10)
    .sort((a, b) => {
      if (Boolean(a.isPrimary) !== Boolean(b.isPrimary)) {
        return a.isPrimary ? -1 : 1;
      }
      return (a.displayOrder ?? a.sortOrder ?? 0) - (b.displayOrder ?? b.sortOrder ?? 0);
    })
    .map((img, idx) => ({
      imageId: String(img.imageId || `img-${idx}`).slice(0, 64),
      imageUrl: String(img.imageUrl || img.imageURL || '')
        .trim()
        .replace(/^https?:\/\//i, (m) => m.toLowerCase())
        .slice(0, 2048),
      publicId: String(img.publicId || img.storagePath || '').trim().slice(0, 300),
      altText: String(img.altText || `${colorName} view ${idx + 1}`).trim().slice(0, 200),
      displayOrder: idx + 1,
      isPrimary: idx === 0,
    }));
}

/**
 * Atomically creates or updates a product together with its `productColors`, `productVariants`,
 * immutable `skuLocks`, `productCodeLocks`, and `inventoryLogs` in a single Firestore transaction.
 */
export async function saveProductCatalogAdmin({
  productId,
  values,
  isCreate = false,
  existingProduct = null,
  existingProducts = [],
  categories = [],
  adminUid = 'admin',
  deps = DEFAULT_FIRESTORE_DEPS,
}) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const errors = validateProductForm(values, existingProducts, isCreate ? null : productId);
  if (Object.keys(errors).length > 0) {
    const firstMsg =
      errors.productName ||
      errors.productCode ||
      errors.categoryId ||
      errors.gender ||
      errors.description ||
      errors.status ||
      errors.colors ||
      'Please fix the highlighted product validation errors.';
    throw new Error(firstMsg);
  }

  const matchedCategory = categories.find((c) => c.categoryId === values.categoryId);
  if (!matchedCategory) {
    throw new Error('Selected category does not exist.');
  }

  const cleanName = String(values.productName ?? values.name).trim().slice(0, 120);
  const cleanSlug = toSlug(values.productSlug || cleanName, productId).slice(0, 120);
  const cleanCode = normalizeProductCode(values.productCode, cleanName);
  const cleanTags = normalizeTagsInput(values.tags);
  const cleanStatus = ['draft', 'active', 'inactive'].includes(values.status)
    ? values.status
    : 'draft';

  const existingColorList = existingProduct?.colors || [];
  const existingVariantList = existingProduct?.variants || [];
  const existingVariantMap = new Map(existingVariantList.map((v) => [v.variantId, v]));

  const desiredColorIds = new Set(values.colors.map((c) => c.colorId));
  const desiredVariantIds = new Set();
  values.colors.forEach((c) => {
    (c.variants || []).forEach((v) => desiredVariantIds.add(v.variantId));
  });

  const removedColorIds = existingColorList
    .filter((c) => !c.__isLegacy && !desiredColorIds.has(c.colorId))
    .map((c) => c.colorId);
  const removedVariantIds = existingVariantList
    .filter((v) => !v.__isLegacy && !desiredVariantIds.has(v.variantId))
    .map((v) => v.variantId);

  return deps.runTransaction(deps.db, async (tx) => {
    const productRef = deps.doc(deps.db, COLLECTIONS.PRODUCTS, productId);
    const categoryRef = deps.doc(deps.db, COLLECTIONS.CATEGORIES, matchedCategory.categoryId);
    const newCodeLockRef = deps.doc(deps.db, COLLECTIONS.PRODUCT_CODE_LOCKS, cleanCode);

    // Phase 1: ALL Transaction Reads
    const [prodSnap, catSnap, newCodeLockSnap] = await Promise.all([
      tx.get(productRef),
      tx.get(categoryRef),
      tx.get(newCodeLockRef),
    ]);

    if (!catSnap.exists()) {
      throw new Error('Selected category no longer exists in Firestore.');
    }

    if (isCreate && prodSnap.exists()) {
      throw new Error(`Product "${productId}" already exists.`);
    }
    if (!isCreate && !prodSnap.exists()) {
      throw new Error(`Product "${productId}" could not be found.`);
    }

    if (newCodeLockSnap.exists() && newCodeLockSnap.data()?.productId !== productId) {
      throw new Error(`Product code "${cleanCode}" is already assigned to another product.`);
    }

    const prevProductData = prodSnap.exists() ? prodSnap.data() : null;
    const prevCode = prevProductData?.productCode
      ? String(prevProductData.productCode).trim().toUpperCase()
      : '';
    const isCodeChanging = Boolean(prevCode && prevCode !== cleanCode);
    const prevCodeLockRef = isCodeChanging
      ? deps.doc(deps.db, COLLECTIONS.PRODUCT_CODE_LOCKS, prevCode)
      : null;

    if (prevCodeLockRef) {
      await tx.get(prevCodeLockRef);
    }

    // Read existing variant snapshots so immutable SKUs and stock deltas are authoritative
    const variantServerSnaps = new Map();
    for (const colorEntry of values.colors) {
      for (const variant of colorEntry.variants) {
        const varRef = deps.doc(deps.db, COLLECTIONS.PRODUCT_VARIANTS, variant.variantId);
        const vSnap = await tx.get(varRef);
        if (vSnap.exists()) {
          variantServerSnaps.set(variant.variantId, vSnap.data());
        }
      }
    }

    if (isCodeChanging && variantServerSnaps.size > 0) {
      throw new Error(
        'Product code cannot be changed once variants exist, because SKUs must remain immutable.',
      );
    }

    // Reserve globally unique, never-reused SKUs for any newly created variants
    const reservedSkus = new Set();
    const assignedSkusByVariantId = new Map();

    for (const colorEntry of values.colors) {
      for (const variant of colorEntry.variants) {
        const existingServerVariant = variantServerSnaps.get(variant.variantId);
        if (existingServerVariant?.sku) {
          // DRD 5.2 #4: Immutable SKU on existing variants
          assignedSkusByVariantId.set(variant.variantId, existingServerVariant.sku);
          reservedSkus.add(existingServerVariant.sku);
          continue;
        }

        const baseSku = buildBaseSku({
          categorySlugOrName: matchedCategory.categorySlug || matchedCategory.categoryName,
          productCode: cleanCode,
          colorName: colorEntry.colorName,
          size: variant.size,
        });

        let candidate = baseSku;
        let suffix = 2;
        while (true) {
          if (!reservedSkus.has(candidate)) {
            const lockRef = deps.doc(deps.db, COLLECTIONS.SKU_LOCKS, candidate);
            const lockSnap = await tx.get(lockRef);
            if (!lockSnap.exists()) {
              reservedSkus.add(candidate);
              assignedSkusByVariantId.set(variant.variantId, candidate);
              break;
            }
          }
          candidate = `${baseSku}-${suffix}`;
          suffix += 1;
          if (suffix > 9999) {
            throw new Error(`Unable to allocate unique SKU for ${baseSku}.`);
          }
        }
      }
    }

    // Phase 2: ALL Transaction Writes
    const ts = deps.serverTimestamp();

    const productPayload = {
      productId,
      productName: cleanName,
      productSlug: cleanSlug,
      productCode: cleanCode,
      description: String(values.description || '').trim().slice(0, 5000),
      categoryId: matchedCategory.categoryId,
      gender: values.gender,
      material: String(values.material || '').trim().slice(0, 100),
      fit: String(values.fit || '').trim().slice(0, 60),
      careInstructions: String(values.careInstructions || '').trim().slice(0, 500),
      tags: cleanTags,
      status: cleanStatus,
      deletedAt: null,
      updatedAt: ts,
      createdAt: isCreate ? ts : prevProductData?.createdAt || ts,
    };

    tx.set(productRef, productPayload);

    if (!newCodeLockSnap.exists()) {
      tx.set(newCodeLockRef, {
        productCode: cleanCode,
        productId,
        createdAt: ts,
      });
    }
    if (prevCodeLockRef) {
      tx.delete(prevCodeLockRef);
    }

    const savedColors = [];
    const savedVariants = [];

    for (const colorEntry of values.colors) {
      const colorRef = deps.doc(deps.db, COLLECTIONS.PRODUCT_COLORS, colorEntry.colorId);
      const cleanColorName = colorEntry.colorName.trim().slice(0, 50);
      const cleanHex = colorEntry.colorCode.trim().toUpperCase();
      const sanitizedImages = sanitizeColorImagesForWrite(colorEntry.images, cleanColorName);
      const existingCol = existingColorList.find((c) => c.colorId === colorEntry.colorId);

      const colorPayload = {
        colorId: colorEntry.colorId,
        productId,
        colorName: cleanColorName,
        colorCode: cleanHex,
        images: sanitizedImages,
        isActive: colorEntry.isActive !== false,
        createdAt: existingCol?.createdAt || ts,
        updatedAt: ts,
      };

      tx.set(colorRef, colorPayload);
      savedColors.push(colorPayload);

      for (const variant of colorEntry.variants) {
        const varRef = deps.doc(deps.db, COLLECTIONS.PRODUCT_VARIANTS, variant.variantId);
        const existingServerVar = variantServerSnaps.get(variant.variantId);
        const existingClientVar = existingVariantMap.get(variant.variantId);
        const assignedSku = assignedSkusByVariantId.get(variant.variantId);
        const nextStock = Math.max(0, Math.floor(Number(variant.stockQuantity) || 0));

        const variantPayload = {
          variantId: variant.variantId,
          productId,
          colorId: colorEntry.colorId,
          sku: assignedSku,
          size: String(variant.size).trim(),
          originalPrice: Number(variant.originalPrice),
          sellingPrice: Number(variant.sellingPrice),
          stockQuantity: nextStock,
          isActive: variant.isActive !== false,
          createdAt: existingServerVar?.createdAt || existingClientVar?.createdAt || ts,
          updatedAt: ts,
        };

        tx.set(varRef, variantPayload);
        savedVariants.push(variantPayload);

        if (!existingServerVar) {
          const skuLockRef = deps.doc(deps.db, COLLECTIONS.SKU_LOCKS, assignedSku);
          tx.set(skuLockRef, {
            sku: assignedSku,
            variantId: variant.variantId,
            productId,
            colorId: colorEntry.colorId,
            size: variantPayload.size,
            createdAt: ts,
          });

          const logRef = deps.doc(deps.collection(deps.db, COLLECTIONS.INVENTORY_LOGS));
          tx.set(logRef, {
            logId: logRef.id,
            orderId: '',
            productId,
            colorId: colorEntry.colorId,
            variantId: variant.variantId,
            sku: assignedSku,
            action: 'variant_created',
            delta: nextStock,
            previousStock: 0,
            newStock: nextStock,
            performedBy: adminUid || 'admin',
            createdAt: ts,
          });
        } else if (existingServerVar.stockQuantity !== nextStock) {
          const prevStock = Number(existingServerVar.stockQuantity) || 0;
          const logRef = deps.doc(deps.collection(deps.db, COLLECTIONS.INVENTORY_LOGS));
          tx.set(logRef, {
            logId: logRef.id,
            orderId: '',
            productId,
            colorId: colorEntry.colorId,
            variantId: variant.variantId,
            sku: assignedSku,
            action: 'admin_adjustment',
            delta: nextStock - prevStock,
            previousStock: prevStock,
            newStock: nextStock,
            performedBy: adminUid || 'admin',
            createdAt: ts,
          });
        }
      }
    }

    // Delete removed color/variant records; skuLocks stays permanent so SKUs are never reused
    removedVariantIds.forEach((vId) => {
      tx.delete(deps.doc(deps.db, COLLECTIONS.PRODUCT_VARIANTS, vId));
    });
    removedColorIds.forEach((cId) => {
      tx.delete(deps.doc(deps.db, COLLECTIONS.PRODUCT_COLORS, cId));
    });

    return {
      product: productPayload,
      colors: savedColors,
      variants: savedVariants,
    };
  });
}

export async function softDeleteProductAdmin(product, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const productId = typeof product === 'string' ? product : product.productId;
  const batch = deps.writeBatch(deps.db);
  const ts = deps.serverTimestamp();

  batch.update(deps.doc(deps.db, COLLECTIONS.PRODUCTS, productId), {
    status: 'deleted',
    deletedAt: ts,
    updatedAt: ts,
  });

  const colorDocs = await deps.getDocs(
    deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCT_COLORS), deps.where('productId', '==', productId)),
  );
  colorDocs.docs.forEach((d) => {
    batch.update(d.ref, { isActive: false, updatedAt: ts });
  });

  const variantDocs = await deps.getDocs(
    deps.query(deps.collection(deps.db, COLLECTIONS.PRODUCT_VARIANTS), deps.where('productId', '==', productId)),
  );
  variantDocs.docs.forEach((d) => {
    batch.update(d.ref, { isActive: false, updatedAt: ts });
  });

  await batch.commit();
}

export async function updateProductStatusAdmin(product, nextStatus, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  if (!['draft', 'active', 'inactive'].includes(nextStatus)) {
    throw new Error('Invalid product status.');
  }

  if (nextStatus === 'active') {
    const activeColors = (product.colors || []).filter((c) => c.isActive);
    const activeColorIds = new Set(activeColors.map((c) => c.colorId));
    const hasActiveVariant = (product.variants || []).some(
      (v) => v.isActive && activeColorIds.has(v.colorId),
    );
    if (!hasActiveVariant) {
      throw new Error(
        'Cannot publish product as Active without at least one active color and active variant.',
      );
    }
  }

  const ts = deps.serverTimestamp();
  const batch = deps.writeBatch(deps.db);
  batch.update(deps.doc(deps.db, COLLECTIONS.PRODUCTS, product.productId), {
    status: nextStatus,
    deletedAt: null,
    updatedAt: ts,
  });
  await batch.commit();
}

// Re-export allocateUniqueSku for deterministic testing convenience
export { allocateUniqueSku };
