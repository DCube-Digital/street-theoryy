import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  buildCloudinaryUploadEndpoint,
  calculateDeliveryCharge,
  validateCloudinaryConfig,
} from '../src/config/store.js';
import { verifyTrustedAdminRole } from '../src/services/authService.js';
import { buildCartItemKey, getCartItemUnitPrice, subscribeToUserCart } from '../src/services/cartService.js';
import {
  createCategoryAdmin,
  deleteCategoryAdmin,
  subscribeToAllCategoriesAdmin,
} from '../src/services/categoryService.js';
import { subscribeToAllCustomersAdmin } from '../src/services/customerService.js';
import {
  getActiveUploadCount,
  uploadCategoryImage,
  uploadColorImage,
  uploadToCloudinary,
} from '../src/services/imageService.js';
import {
  createWhatsAppOrder,
  subscribeToAllOrdersAdmin,
  subscribeToCustomerOrders,
  updateOrderStatusAdmin,
  updatePaymentStatusAdmin,
} from '../src/services/orderService.js';
import {
  composeCatalogProducts,
  filterAndSortProducts,
  normalizeProductColorDoc,
  normalizeProductDoc,
  normalizeProductVariantDoc,
  saveProductCatalogAdmin,
  softDeleteProductAdmin,
  subscribeToActiveCategories,
  subscribeToActiveProducts,
  subscribeToAllProductsAdmin,
  subscribeToProductById,
} from '../src/services/productService.js';
import { saveCustomerDefaultAddress, syncOrCreateUserProfile } from '../src/services/userService.js';
import { subscribeToUserWishlist } from '../src/services/wishlistService.js';
import { getReadableFirebaseError } from '../src/utils/firebaseErrors.js';
import { getTimestampMillis } from '../src/utils/formatters.js';
import { ROLES, normalizeRole } from '../src/utils/roles.js';
import { allocateUniqueSku, buildBaseSku } from '../src/utils/sku.js';
import {
  validateCategoryForm,
  validateDeliveryAddressForm,
  validateProductForm,
} from '../src/utils/validation.js';

function createMockFile({
  name = 'garment.jpg',
  type = 'image/jpeg',
  size = 1024 * 200,
  lastModified = 1735000000000,
} = {}) {
  return { name, type, size, lastModified };
}

function makeDocSnapshot(id, data) {
  return {
    id,
    exists: () => data !== null && data !== undefined,
    data: () => data,
  };
}

function makeQuerySnapshot(entries) {
  const docs = entries.map(([id, data]) => ({
    id,
    ref: { path: `col/${id}`, id },
    data: () => data,
  }));
  return {
    docs,
    forEach: (cb) => docs.forEach(cb),
  };
}

function createInMemoryFirestore(initialData = {}) {
  const store = new Map();
  let autoIdCounter = 1;
  let txQueue = Promise.resolve();

  Object.entries(initialData).forEach(([col, docsObj]) => {
    const colMap = new Map();
    Object.entries(docsObj || {}).forEach(([id, data]) => {
      colMap.set(id, structuredClone(data));
    });
    store.set(col, colMap);
  });

  const ensureCol = (col) => {
    if (!store.has(col)) store.set(col, new Map());
    return store.get(col);
  };

  const applyFilter = (colMap, constraints = []) => {
    const entries = Array.from(colMap.entries()).filter(([, data]) =>
      constraints.every((c) => {
        if (c.op === '==') return data?.[c.field] === c.value;
        return true;
      }),
    );
    return entries;
  };

  const env = {
    db: { __inMemory: true },
    store,
    collection: (_db, name) => ({ type: 'collection', path: name }),
    doc: (targetOrDb, colOrUndefined, idOrUndefined) => {
      if (targetOrDb?.type === 'collection') {
        const id = `auto_${autoIdCounter++}`;
        return { type: 'doc', col: targetOrDb.path, id, path: `${targetOrDb.path}/${id}` };
      }
      return { type: 'doc', col: colOrUndefined, id: idOrUndefined, path: `${colOrUndefined}/${idOrUndefined}` };
    },
    query: (target, ...constraints) => ({
      type: 'query',
      path: target.path,
      constraints,
    }),
    where: (field, op, value) => ({ field, op, value }),
    serverTimestamp: () => ({ seconds: Math.floor(Date.now() / 1000) }),
    getDoc: async (ref) => {
      const data = ensureCol(ref.col).get(ref.id);
      return makeDocSnapshot(ref.id, data ? structuredClone(data) : null);
    },
    getDocs: async (target) => {
      const colName = target.path;
      const colMap = ensureCol(colName);
      const entries = target.type === 'query' ? applyFilter(colMap, target.constraints) : Array.from(colMap.entries());
      return {
        docs: entries.map(([id, data]) => ({
          id,
          ref: { type: 'doc', col: colName, id, path: `${colName}/${id}` },
          data: () => structuredClone(data),
        })),
      };
    },
    setDoc: async (ref, payload) => {
      ensureCol(ref.col).set(ref.id, structuredClone(payload));
    },
    updateDoc: async (ref, patch) => {
      const colMap = ensureCol(ref.col);
      const prev = colMap.get(ref.id);
      if (!prev) {
        throw new Error(`Document not found: ${ref.path}`);
      }
      colMap.set(ref.id, { ...prev, ...structuredClone(patch) });
    },
    deleteDoc: async (ref) => {
      ensureCol(ref.col).delete(ref.id);
    },
    writeBatch: () => {
      const ops = [];
      return {
        update: (ref, patch) => ops.push({ type: 'update', ref, patch }),
        set: (ref, data) => ops.push({ type: 'set', ref, data }),
        delete: (ref) => ops.push({ type: 'delete', ref }),
        commit: async () => {
          for (const op of ops) {
            const colMap = ensureCol(op.ref.col);
            if (op.type === 'set') colMap.set(op.ref.id, structuredClone(op.data));
            if (op.type === 'update') {
              const prev = colMap.get(op.ref.id) || {};
              colMap.set(op.ref.id, { ...prev, ...structuredClone(op.patch) });
            }
            if (op.type === 'delete') colMap.delete(op.ref.id);
          }
        },
      };
    },
    runTransaction: (_db, fn) => {
      const runSerialized = async () => {
        const pendingWrites = [];
        let didWrite = false;
        const tx = {
          get: async (ref) => {
            if (didWrite) {
              throw new Error('Firestore transactions require all reads before writes!');
            }
            const data = ensureCol(ref.col).get(ref.id);
            return makeDocSnapshot(ref.id, data ? structuredClone(data) : null);
          },
          set: (ref, data) => {
            didWrite = true;
            pendingWrites.push({ type: 'set', ref, data });
          },
          update: (ref, patch) => {
            didWrite = true;
            pendingWrites.push({ type: 'update', ref, patch });
          },
          delete: (ref) => {
            didWrite = true;
            pendingWrites.push({ type: 'delete', ref });
          },
        };

        const result = await fn(tx);
        for (const op of pendingWrites) {
          const colMap = ensureCol(op.ref.col);
          if (op.type === 'set') colMap.set(op.ref.id, structuredClone(op.data));
          if (op.type === 'update') {
            const prev = colMap.get(op.ref.id) || {};
            colMap.set(op.ref.id, { ...prev, ...structuredClone(op.patch) });
          }
          if (op.type === 'delete') colMap.delete(op.ref.id);
        }
        return result;
      };

      const next = txQueue.then(runSerialized, runSerialized);
      txQueue = next.catch(() => {});
      return next;
    },
  };

  return env;
}

function createFakeListenerEnv() {
  const listeners = new Map();

  return {
    db: { __fake: true },
    collection: (_db, name) => ({ type: 'collection', path: name }),
    doc: (_db, name, id) => ({ type: 'doc', path: `${name}/${id}`, id }),
    query: (target, ...constraints) => ({
      type: 'query',
      path: target.path,
      constraints,
    }),
    where: (field, op, value) => ({ field, op, value }),
    serverTimestamp: () => ({ __serverTimestamp: true }),
    onSnapshot: (target, onNext, onError) => {
      const key = `${target.type}:${target.path}`;
      const record = { target, onNext, onError, active: true };
      listeners.set(key, record);
      return () => {
        record.active = false;
        listeners.delete(key);
      };
    },
    emitSnapshot: (key, docsOrSnap) => {
      const record = listeners.get(key);
      if (!record || !record.active) return false;
      record.onNext(docsOrSnap);
      return true;
    },
    emitError: (key, err) => {
      const record = listeners.get(key);
      if (!record || !record.active) return false;
      record.onError(err);
      return true;
    },
    hasListener: (key) => listeners.has(key),
  };
}

// ============================================================================
// 1. DRD SKU Generation & Non-Reuse Rules
// ============================================================================

test('SKU generation follows ST-CATEGORY-PRODUCT-COLOR-SIZE and never reuses retired SKUs', () => {
  assert.equal(
    buildBaseSku({
      categorySlugOrName: 't-shirts',
      productCode: 'OVC',
      colorName: 'Black',
      size: 'M',
    }),
    'ST-TSH-OVC-BLK-M',
  );

  const reserved = new Set(['ST-TSH-OVC-BLK-M']);
  const first = allocateUniqueSku(
    { categorySlugOrName: 't-shirts', productCode: 'OVC', colorName: 'Black', size: 'M' },
    reserved,
  );
  assert.equal(first, 'ST-TSH-OVC-BLK-M-2');
  const second = allocateUniqueSku(
    { categorySlugOrName: 't-shirts', productCode: 'OVC', colorName: 'Black', size: 'M' },
    reserved,
  );
  assert.equal(second, 'ST-TSH-OVC-BLK-M-3');
});

// ============================================================================
// 2. Normalized Product, Color, Variant CRUD, Immutable SKUs & Soft Delete
// ============================================================================

test('saveProductCatalogAdmin creates normalized product, colors, variants, skuLocks, and preserves immutable SKUs on update + soft delete', async () => {
  const categories = [
    { categoryId: 't-shirts', categoryName: 'T-Shirts', categorySlug: 't-shirts', isActive: true },
  ];

  const env = createInMemoryFirestore({
    categories: {
      't-shirts': categories[0],
    },
    // Pre-populate a retired SKU lock so ST-TSH-OVC-BLK-M cannot be reused
    skuLocks: {
      'ST-TSH-OVC-BLK-M': { sku: 'ST-TSH-OVC-BLK-M', variantId: 'retired_var', productId: 'old' },
    },
  });

  const productValues = {
    productName: 'Oversized Cotton T-Shirt',
    productSlug: 'oversized-cotton-t-shirt',
    productCode: 'OVC',
    categoryId: 't-shirts',
    gender: 'Men',
    material: '100% Cotton',
    fit: 'Oversized',
    careInstructions: 'Machine wash cold.',
    tags: ['oversized', 'cotton', 'casual'],
    description: 'Premium heavyweight cotton T-Shirt.',
    status: 'active',
    colors: [
      {
        colorId: 'clr_blk',
        colorName: 'Black',
        colorCode: '#000000',
        isActive: true,
        images: [
          {
            imageId: 'img-front',
            imageUrl: 'https://res.cloudinary.com/streettheoryy/image/upload/blk-front.jpg',
            publicId: 'streettheory/blk-front',
            altText: 'Black Front',
            displayOrder: 1,
            isPrimary: true,
          },
        ],
        variants: [
          {
            variantId: 'var_blk_m',
            size: 'M',
            originalPrice: '999',
            sellingPrice: '799',
            stockQuantity: '15',
            isActive: true,
          },
          {
            variantId: 'var_blk_xl',
            size: 'XL',
            originalPrice: '1099',
            sellingPrice: '899',
            stockQuantity: '8',
            isActive: true,
          },
        ],
      },
    ],
  };

  assert.deepEqual(validateProductForm(productValues, [], null), {});

  const saved = await saveProductCatalogAdmin({
    productId: 'prod_1',
    values: productValues,
    isCreate: true,
    categories,
    adminUid: 'admin_1',
    deps: env,
  });

  assert.equal(saved.product.productCode, 'OVC');
  assert.equal(saved.colors.length, 1);
  assert.equal(saved.variants.length, 2);
  // Black-M skipped retired lock and got -2; Black-XL got clean base SKU
  assert.equal(saved.variants[0].sku, 'ST-TSH-OVC-BLK-M-2');
  assert.equal(saved.variants[1].sku, 'ST-TSH-OVC-BLK-XL');
  assert.equal(env.store.get('skuLocks').has('ST-TSH-OVC-BLK-M-2'), true);
  assert.equal(env.store.get('productCodeLocks').get('OVC').productId, 'prod_1');
  assert.equal(env.store.get('inventoryLogs').size, 2);

  // Updating price/description keeps SKU strictly unchanged and records stock adjustment log
  const updatedValues = {
    ...productValues,
    description: 'Updated heavyweight cotton description.',
    colors: [
      {
        ...productValues.colors[0],
        variants: [
          {
            ...productValues.colors[0].variants[0],
            sellingPrice: '749',
            stockQuantity: '20',
          },
          productValues.colors[0].variants[1],
        ],
      },
    ],
  };

  const existingComposed = {
    ...saved.product,
    colors: saved.colors.map((c) => ({ ...c, variants: saved.variants })),
    variants: saved.variants,
  };

  const updated = await saveProductCatalogAdmin({
    productId: 'prod_1',
    values: updatedValues,
    isCreate: false,
    existingProduct: existingComposed,
    categories,
    adminUid: 'admin_1',
    deps: env,
  });

  assert.equal(updated.variants[0].sku, 'ST-TSH-OVC-BLK-M-2');
  assert.equal(updated.variants[0].sellingPrice, 749);
  assert.equal(updated.variants[0].stockQuantity, 20);
  assert.equal(env.store.get('inventoryLogs').size, 3);

  // Cannot publish active without an active variant
  const invalidPublishErrors = validateProductForm({
    ...productValues,
    status: 'active',
    colors: [{ ...productValues.colors[0], isActive: false }],
  });
  assert.match(invalidPublishErrors.status, /active color and active variant/i);

  // Soft delete preserves documents, sets deletedAt & status=deleted, and deactivates colors/variants
  await softDeleteProductAdmin('prod_1', env);
  assert.equal(env.store.get('products').get('prod_1').status, 'deleted');
  assert.ok(env.store.get('products').get('prod_1').deletedAt);
  assert.equal(env.store.get('productColors').get('clr_blk').isActive, false);
  assert.equal(env.store.get('productVariants').get('var_blk_m').isActive, false);
});

// ============================================================================
// 3. DRD Category Creation, Duplicate Prevention & Delete Protection
// ============================================================================

test('createCategoryAdmin creates DRD category and deleteCategoryAdmin blocks deletion if products reference it', async () => {
  const existing = [{ categoryId: 'bottomwear', categorySlug: 'bottomwear', categoryName: 'Bottomwear' }];
  const dupErrors = validateCategoryForm({ categoryName: 'bottomwear', description: '' }, existing, null);
  assert.match(dupErrors.categoryName, /already exists/i);

  const env = createInMemoryFirestore({
    products: {
      p_ref: { productId: 'p_ref', categoryId: 'overshirts', status: 'deleted' },
    },
  });

  const created = await createCategoryAdmin(
    {
      categoryName: 'Overshirts',
      description: 'Structured heavyweight shirting.',
      displayOrder: 2,
      isActive: true,
      imageFile: createMockFile({ name: 'overshirt.png', type: 'image/png' }),
    },
    existing,
    () => {},
    {
      ...env,
      uploadCategoryImage: async (categoryId) => ({
        imageURL: `https://res.cloudinary.com/streettheoryy/image/upload/${categoryId}.png`,
        storagePath: '',
      }),
      deleteStorageImage: async () => {},
    },
  );

  assert.equal(created.categoryId, 'overshirts');
  assert.equal(created.categoryName, 'Overshirts');
  assert.equal(created.categorySlug, 'overshirts');
  assert.equal(created.displayOrder, 2);

  await assert.rejects(
    () => deleteCategoryAdmin({ categoryId: 'overshirts', categoryName: 'Overshirts' }, env),
    /Cannot delete "Overshirts"/,
  );
});

// ============================================================================
// 4. Customer Catalog Composition & DRD Section 9 Filtering
// ============================================================================

test('composeCatalogProducts & filterAndSortProducts enforce active status, variant stock filtering, and variant pricing', () => {
  const categories = [
    { categoryId: 't-shirts', categoryName: 'T-Shirts', categorySlug: 't-shirts', isActive: true },
  ];
  const products = [
    normalizeProductDoc('p1', {
      productId: 'p1',
      productName: 'Heavy Boxy Tee',
      productCode: 'HBT',
      categoryId: 't-shirts',
      gender: 'Men',
      tags: ['boxy', 'cotton'],
      status: 'active',
      createdAt: { seconds: 200 },
    }),
    normalizeProductDoc('p2', {
      productId: 'p2',
      productName: 'Draft Tee',
      productCode: 'DFT',
      categoryId: 't-shirts',
      status: 'draft',
      createdAt: { seconds: 300 },
    }),
  ];
  const colors = [
    normalizeProductColorDoc('c_blk', {
      colorId: 'c_blk',
      productId: 'p1',
      colorName: 'Black',
      colorCode: '#000000',
      images: [{ imageId: 'i1', imageUrl: 'https://example.com/blk.jpg', isPrimary: true, displayOrder: 1 }],
      isActive: true,
    }),
    normalizeProductColorDoc('c_wht', {
      colorId: 'c_wht',
      productId: 'p1',
      colorName: 'White',
      colorCode: '#FFFFFF',
      images: [{ imageId: 'i2', imageUrl: 'https://example.com/wht.jpg', isPrimary: true, displayOrder: 1 }],
      isActive: true,
    }),
  ];
  const variants = [
    normalizeProductVariantDoc('v1', {
      variantId: 'v1',
      productId: 'p1',
      colorId: 'c_blk',
      sku: 'ST-TSH-HBT-BLK-M',
      size: 'M',
      originalPrice: 1299,
      sellingPrice: 999,
      stockQuantity: 5,
      isActive: true,
    }),
    normalizeProductVariantDoc('v2', {
      variantId: 'v2',
      productId: 'p1',
      colorId: 'c_wht',
      sku: 'ST-TSH-HBT-WHT-L',
      size: 'L',
      originalPrice: 1299,
      sellingPrice: 1099,
      stockQuantity: 0, // out of stock in White L
      isActive: true,
    }),
  ];

  const catalog = composeCatalogProducts({
    categories,
    products,
    colors,
    variants,
    includeInactive: false,
    includeDeleted: false,
  });

  // Draft p2 excluded
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0].minSellingPrice, 999);
  assert.equal(catalog[0].availableColors.map((c) => c.colorName).join(','), 'Black');

  // Filtering by White or Size L must exclude p1 because White-L has stockQuantity === 0
  assert.equal(filterAndSortProducts(catalog, { color: 'White' }).length, 0);
  assert.equal(filterAndSortProducts(catalog, { size: 'L' }).length, 0);
  assert.equal(filterAndSortProducts(catalog, { color: 'Black', size: 'M' }).length, 1);
  assert.equal(filterAndSortProducts(catalog, { search: 'boxy' }).length, 1);

  // Exact custom category slugs (e.g. "pants") must not collide with "bottomwear" alias
  const pantsProduct = { ...catalog[0], productId: 'p_pants', categoryId: 'pants', categorySlug: 'pants' };
  const bottomProduct = { ...catalog[0], productId: 'p_btm', categoryId: 'bottomwear', categorySlug: 'bottomwear' };
  const exactPantsOnly = filterAndSortProducts([pantsProduct, bottomProduct], {
    category: 'pants',
    exactCategory: true,
  });
  assert.deepEqual(exactPantsOnly.map((p) => p.productId), ['p_pants']);
  assert.equal(getTimestampMillis(1735000000000), 1735000000000);
});

// ============================================================================
// 5. Checkout Revalidation & Atomic Inventory Deduction / Restoration
// ============================================================================

test('createWhatsAppOrder revalidates variant stock/price without deducting, and updateOrderStatusAdmin deducts on confirm & restores on cancel', async () => {
  const env = createInMemoryFirestore({
    products: {
      p1: { productId: 'p1', productName: 'Boxy Tee', status: 'active', deletedAt: null },
    },
    productColors: {
      c1: { colorId: 'c1', productId: 'p1', colorName: 'Black', isActive: true },
    },
    productVariants: {
      v1: {
        variantId: 'v1',
        productId: 'p1',
        colorId: 'c1',
        sku: 'ST-TSH-BXY-BLK-M',
        size: 'M',
        originalPrice: 999,
        sellingPrice: 799,
        stockQuantity: 3,
        isActive: true,
      },
    },
  });

  const cartItem = {
    productId: 'p1',
    colorId: 'c1',
    variantId: 'v1',
    sku: 'ST-TSH-BXY-BLK-M',
    name: 'Boxy Tee',
    size: 'M',
    color: 'Black',
    price: 100, // tampered client price — must be overridden by Firestore variant sellingPrice (799)
    quantity: 2,
    imageUrl: 'https://example.com/tee.jpg',
  };

  assert.equal(buildCartItemKey('p1', 'M', 'Black', 'v1', 'c1'), 'p1__v1');
  assert.equal(getCartItemUnitPrice({ originalPrice: 999, sellingPrice: 799 }), 799);

  // Checkout revalidates price & stock but does NOT deduct stock yet (DRD 13.3)
  const orderResult = await createWhatsAppOrder(
    {
      uid: 'cust_1',
      customerId: 'ST-CUST-1',
      customerInfo: {
        fullName: 'Arjun Kumar',
        phone: '9876543210',
        address: '12 Street',
        city: 'Chennai',
        state: 'TN',
        pincode: '600001',
      },
      items: [cartItem],
      subtotal: 200,
      totalAmount: 200,
    },
    env,
  );

  assert.equal(orderResult.order.subtotal, 1598);
  assert.equal(orderResult.order.inventoryDeducted, false);
  assert.equal(env.store.get('productVariants').get('v1').stockQuantity, 3);
  assert.match(orderResult.whatsappMessage, /ST-TSH-BXY-BLK-M/);

  // Confirming order deducts stock atomically and writes inventoryLogs (DRD 13.4–13.8)
  await updateOrderStatusAdmin(orderResult.orderId, 'Confirmed', { adminUid: 'admin_1', deps: env });
  assert.equal(env.store.get('productVariants').get('v1').stockQuantity, 1);
  assert.equal(env.store.get('orders').get(orderResult.orderId).inventoryDeducted, true);
  assert.equal(env.store.get('inventoryLogs').size, 1);

  // Second order requesting 2 units when only 1 left passes pending checkout? No, checkout rejects insufficient stock
  await assert.rejects(
    () =>
      createWhatsAppOrder(
        {
          uid: 'cust_2',
          customerInfo: {
            fullName: 'Ravi',
            phone: '9876543211',
            address: '15 Street',
            city: 'Chennai',
            state: 'TN',
            pincode: '600001',
          },
          items: [{ ...cartItem, quantity: 2 }],
        },
        env,
      ),
    /Only 1 unit/,
  );

  // Cancelling confirmed order restores stock safely
  await updateOrderStatusAdmin(orderResult.orderId, 'Cancelled', { adminUid: 'admin_1', deps: env });
  assert.equal(env.store.get('productVariants').get('v1').stockQuantity, 3);
  assert.equal(env.store.get('orders').get(orderResult.orderId).inventoryDeducted, false);
  assert.equal(env.store.get('inventoryLogs').size, 2);

  // Insufficient stock rejection on admin confirm (DRD 13.6)
  env.store.get('orders').set('ord_too_big', {
    orderId: 'ord_too_big',
    orderStatus: 'placed',
    inventoryDeducted: false,
    products: [{ ...cartItem, productName: 'Boxy Tee', unitPrice: 799, subtotal: 3995, quantity: 5 }],
  });
  await assert.rejects(
    () => updateOrderStatusAdmin('ord_too_big', 'Confirmed', { adminUid: 'admin_1', deps: env }),
    /Insufficient stock/,
  );
  assert.equal(env.store.get('productVariants').get('v1').stockQuantity, 3);

  // Inactive/deleted catalog item during checkout read surfaces clear item unavailability instead of raw permission-denied
  await assert.rejects(
    () =>
      createWhatsAppOrder(
        {
          uid: 'cust_3',
          customerInfo: {
            fullName: 'Ravi',
            phone: '9876543211',
            address: '15 Street',
            city: 'Chennai',
            state: 'TN',
            pincode: '600001',
          },
          items: [cartItem],
        },
        {
          ...env,
          runTransaction: async (_db, fn) =>
            fn({
              get: async (ref) => {
                if (ref.col === 'products') {
                  const err = new Error('Missing or insufficient permissions.');
                  err.code = 'permission-denied';
                  throw err;
                }
                return makeDocSnapshot(ref.id, env.store.get(ref.col)?.get(ref.id) ?? null);
              },
              set() {},
              update() {},
            }),
        },
      ),
    /no longer available/i,
  );
});

// ============================================================================
// 6. Cloudinary Upload Config, Failures, Timeouts, Deduplication & Retries
// ============================================================================

test('Cloudinary config validation accepts valid cloudName and preset and rejects malformed values', () => {
  assert.equal(
    validateCloudinaryConfig({ cloudName: 'streettheoryy', uploadPreset: 'streettheory_unsigned' }),
    null,
  );
  assert.match(
    validateCloudinaryConfig({
      cloudName: 'https://api.cloudinary.com/v1_1/demo',
      uploadPreset: 'preset',
    }),
    /Invalid Cloudinary cloud name/i,
  );
  assert.match(
    validateCloudinaryConfig({ cloudName: 'demo', uploadPreset: 'bad preset' }),
    /Remove spaces/i,
  );
  assert.equal(
    buildCloudinaryUploadEndpoint(' "streettheoryy" '),
    'https://api.cloudinary.com/v1_1/streettheoryy/image/upload',
  );
});

test('uploadToCloudinary handles timeouts, retries, network errors, HTTP errors, offline, and duplicate prevention', async () => {
  const sampleFile = createMockFile({ name: 'tee-front.jpg', size: 512000, lastModified: 100 });

  let timeoutValueSeen = 0;
  await assert.rejects(
    () =>
      uploadToCloudinary('street-theoryy/products/p1', sampleFile, {
        cloudName: 'streettheoryy',
        uploadPreset: 'streettheory_unsigned',
        timeoutMs: 12000,
        isOnline: true,
        xhrFactory: () => ({
          upload: {},
          open() {},
          send() {
            timeoutValueSeen = this.timeout;
            queueMicrotask(() => this.ontimeout?.());
          },
        }),
      }),
    (err) => err.code === 'upload/timeout' && err.isRetryable === true && /ERR_CONNECTION_TIMED_OUT/.test(err.message),
  );
  assert.equal(timeoutValueSeen, 12000);

  await assert.rejects(
    () =>
      uploadToCloudinary('street-theoryy/products/p1', sampleFile, {
        cloudName: 'streettheoryy',
        uploadPreset: 'streettheory_unsigned',
        isOnline: true,
        xhrFactory: () => ({
          upload: {},
          open() {},
          send() {
            queueMicrotask(() => this.onerror?.());
          },
        }),
      }),
    (err) => err.code === 'upload/network-error' && err.isRetryable === true,
  );

  await assert.rejects(
    () =>
      uploadToCloudinary('street-theoryy/products/p1', sampleFile, {
        cloudName: 'streettheoryy',
        uploadPreset: 'bad_preset',
        isOnline: true,
        xhrFactory: () => ({
          upload: {},
          status: 400,
          responseText: JSON.stringify({ error: { message: 'Upload preset not found' } }),
          open() {},
          send() {
            queueMicrotask(() => this.onload?.());
          },
        }),
      }),
    (err) => err.code === 'upload/invalid-config' && err.isRetryable === false,
  );

  await assert.rejects(
    () =>
      uploadToCloudinary('street-theoryy/products/p1', sampleFile, {
        cloudName: 'streettheoryy',
        uploadPreset: 'streettheory_unsigned',
        isOnline: false,
      }),
    (err) => err.code === 'upload/offline' && err.isRetryable === true,
  );

  let attempt = 0;
  let releaseFirst;
  const firstPending = new Promise((res) => {
    releaseFirst = res;
  });
  let xhrCalls = 0;

  const mockOptions = {
    useCloudinary: true,
    cloudName: 'streettheoryy',
    uploadPreset: 'streettheory_unsigned',
    isOnline: true,
    xhrFactory: () => {
      xhrCalls += 1;
      const currentAttempt = ++attempt;
      return {
        upload: {},
        status: currentAttempt === 1 ? 0 : 200,
        responseText:
          currentAttempt === 1
            ? ''
            : JSON.stringify({
                secure_url: 'https://res.cloudinary.com/streettheoryy/image/upload/retried.jpg',
                public_id: 'streettheory/retried',
              }),
        open() {},
        async send() {
          if (currentAttempt === 1) {
            await firstPending;
            this.ontimeout?.();
          } else {
            queueMicrotask(() => {
              this.upload.onprogress?.({ lengthComputable: true, loaded: 512000, total: 512000 });
              this.onload?.();
            });
          }
        },
      };
    },
  };

  const firstUpload = uploadColorImage('prod_retry', 'clr_1', sampleFile, mockOptions);
  assert.equal(getActiveUploadCount(), 1);

  await assert.rejects(
    () => uploadColorImage('prod_retry', 'clr_1', sampleFile, mockOptions),
    (err) => err.code === 'upload/duplicate-in-flight',
  );
  assert.equal(xhrCalls, 1);

  releaseFirst();
  await assert.rejects(() => firstUpload, (err) => err.code === 'upload/timeout');
  assert.equal(getActiveUploadCount(), 0);

  const retried = await uploadColorImage('prod_retry', 'clr_1', sampleFile, mockOptions);
  assert.equal(retried.imageUrl, 'https://res.cloudinary.com/streettheoryy/image/upload/retried.jpg');
  assert.equal(retried.publicId, 'streettheory/retried');
  assert.equal(getActiveUploadCount(), 0);
});

test('uploadCategoryImage rejects oversized files and respects AbortSignal cancellation', async () => {
  const oversized = createMockFile({ name: 'huge.jpg', size: 6 * 1024 * 1024 });
  await assert.rejects(
    () => uploadCategoryImage('cat_1', oversized),
    (err) => err.code === 'upload/validation-error' && /5 MB/i.test(err.message),
  );

  const controller = new AbortController();
  const validFile = createMockFile({ name: 'banner.webp', type: 'image/webp' });
  let abortedFlag = false;

  const pending = uploadCategoryImage('cat_1', validFile, {
    useCloudinary: true,
    cloudName: 'streettheoryy',
    uploadPreset: 'streettheory_unsigned',
    isOnline: true,
    signal: controller.signal,
    xhrFactory: () => ({
      upload: {},
      open() {},
      abort() {
        abortedFlag = true;
      },
      send() {},
    }),
  });

  controller.abort();
  await assert.rejects(() => pending, (err) => err.code === 'upload/aborted' && err.isRetryable === false);
  assert.equal(abortedFlag, true);
});

// ============================================================================
// 7. Firestore Real-Time Listeners & Unsubscribe Lifecycle
// ============================================================================

test('Firestore real-time listeners stream normalized catalog updates and unsubscribe completely', () => {
  const env = createFakeListenerEnv();

  const activeUpdates = [];
  const activeErrors = [];
  const unsubProducts = subscribeToActiveProducts(
    (list) => activeUpdates.push(list),
    (err) => activeErrors.push(err),
    env,
  );

  assert.equal(env.hasListener('query:products'), true);
  assert.equal(env.hasListener('query:productColors'), true);
  assert.equal(env.hasListener('query:productVariants'), true);

  env.emitSnapshot(
    'query:categories',
    makeQuerySnapshot([
      ['t-shirts', { categoryId: 't-shirts', categoryName: 'T-Shirts', categorySlug: 't-shirts', isActive: true }],
    ]),
  );
  env.emitSnapshot(
    'query:products',
    makeQuerySnapshot([
      ['p1', { productName: 'Boxy Tee', productCode: 'BXY', categoryId: 't-shirts', status: 'active', createdAt: { seconds: 100 } }],
    ]),
  );
  env.emitSnapshot(
    'query:productColors',
    makeQuerySnapshot([
      ['c1', { colorId: 'c1', productId: 'p1', colorName: 'Black', colorCode: '#000000', images: [{ imageId: 'i1', imageUrl: 'https://example.com/1.jpg', isPrimary: true, displayOrder: 1 }], isActive: true }],
    ]),
  );
  env.emitSnapshot(
    'query:productVariants',
    makeQuerySnapshot([
      ['v1', { variantId: 'v1', productId: 'p1', colorId: 'c1', sku: 'ST-TSH-BXY-BLK-M', size: 'M', originalPrice: 999, sellingPrice: 799, stockQuantity: 10, isActive: true }],
    ]),
  );

  assert.equal(activeUpdates.length, 1);
  assert.equal(activeUpdates[0][0].productId, 'p1');
  assert.equal(activeUpdates[0][0].effectivePrice, 799);

  env.emitError('query:products', { code: 'unavailable', message: 'net::ERR_BLOCKED_BY_CLIENT' });
  assert.match(getReadableFirebaseError(activeErrors[0]), /ERR_BLOCKED_BY_CLIENT/);

  unsubProducts();
  assert.equal(env.hasListener('query:products'), false);
  assert.equal(env.hasListener('query:productColors'), false);
  assert.equal(env.hasListener('query:productVariants'), false);

  // Single product real-time listener hides draft/inactive products
  const detailUpdates = [];
  const unsubDetail = subscribeToProductById('p1', (p) => detailUpdates.push(p), () => {}, env);
  env.emitSnapshot('doc:products/p1', makeDocSnapshot('p1', { productName: 'Tee', categoryId: 't-shirts', status: 'active' }));
  env.emitSnapshot('query:productColors', makeQuerySnapshot([['c1', { productId: 'p1', colorName: 'Black', colorCode: '#000000', images: [], isActive: true }]]));
  env.emitSnapshot('query:productVariants', makeQuerySnapshot([['v1', { productId: 'p1', colorId: 'c1', sku: 'ST-TSH-TEE-BLK-M', size: 'M', originalPrice: 999, sellingPrice: 999, stockQuantity: 5, isActive: true }]]));
  env.emitSnapshot('doc:products/p1', makeDocSnapshot('p1', { productName: 'Tee', categoryId: 't-shirts', status: 'inactive' }));
  assert.equal(detailUpdates[0]?.productId, 'p1');
  assert.equal(detailUpdates[1], null);
  unsubDetail();

  // Categories, Admin Products, Orders, Customers, Cart, Wishlist listeners
  const catSnapshots = [];
  const unsubCats = subscribeToActiveCategories((c) => catSnapshots.push(c), () => {}, env);
  env.emitSnapshot('query:categories', makeQuerySnapshot([]));
  assert.equal(catSnapshots[0].length, 4);
  unsubCats();

  const adminCats = [];
  const unsubAdminCats = subscribeToAllCategoriesAdmin((c) => adminCats.push(c), () => {}, env);
  env.emitSnapshot(
    'collection:categories',
    makeQuerySnapshot([
      ['b', { categoryName: 'Bottomwear', displayOrder: 2, isActive: true }],
      ['a', { categoryName: 'Accessories', displayOrder: 1, isActive: true }],
    ]),
  );
  assert.deepEqual(adminCats[0].map((c) => c.categoryName), ['Accessories', 'Bottomwear']);
  unsubAdminCats();

  const adminProds = [];
  const unsubAdminProds = subscribeToAllProductsAdmin((p) => adminProds.push(p), () => {}, env);
  env.emitSnapshot('collection:categories', makeQuerySnapshot([]));
  env.emitSnapshot('collection:products', makeQuerySnapshot([['p9', { productName: 'Cap', productCode: 'CAP', status: 'draft' }]]));
  env.emitSnapshot('collection:productColors', makeQuerySnapshot([]));
  env.emitSnapshot('collection:productVariants', makeQuerySnapshot([]));
  assert.equal(adminProds[0].length, 1);
  unsubAdminProds();

  const adminOrders = [];
  const unsubAdminOrders = subscribeToAllOrdersAdmin((o) => adminOrders.push(o), () => {}, env);
  env.emitSnapshot('collection:orders', makeQuerySnapshot([['o1', { orderStatus: 'pending', subtotal: 999 }]]));
  assert.equal(adminOrders[0][0].statusLabel, 'Placed');
  unsubAdminOrders();

  const custOrders = [];
  const unsubCustOrders = subscribeToCustomerOrders('u1', (o) => custOrders.push(o), () => {}, env);
  env.emitSnapshot('query:orders', makeQuerySnapshot([['o1', { orderStatus: 'shipped' }]]));
  assert.equal(custOrders[0][0].statusLabel, 'Shipped');
  unsubCustOrders();

  const customers = [];
  const unsubCusts = subscribeToAllCustomersAdmin((c) => customers.push(c), () => {}, env);
  env.emitSnapshot(
    'collection:users',
    makeQuerySnapshot([
      ['u_admin', { role: 'admin', name: 'Admin' }],
      ['u_cust', { role: 'customer', name: 'Arjun' }],
    ]),
  );
  assert.deepEqual(customers[0].map((c) => c.uid), ['u_cust']);
  unsubCusts();

  const cartSnapshots = [];
  const unsubCart = subscribeToUserCart('u1', (items) => cartSnapshots.push(items), () => {}, env);
  env.emitSnapshot('doc:carts/u1', makeDocSnapshot('u1', { items: [{ productId: 'p1', price: 999, quantity: 2 }] }));
  assert.equal(cartSnapshots[0][0].quantity, 2);
  unsubCart();

  const wishSnapshots = [];
  const unsubWish = subscribeToUserWishlist('u1', (ids) => wishSnapshots.push(ids), () => {}, env);
  env.emitSnapshot('doc:wishlists/u1', makeDocSnapshot('u1', { productIds: ['p1', 'p2', 'p1'] }));
  assert.deepEqual(wishSnapshots[0], ['p1', 'p2']);
  unsubWish();
});

// ============================================================================
// 8. Authentication & Admin Role Verification Unchanged
// ============================================================================

test('verifyTrustedAdminRole preserves admin/customer boundaries and revokes inactive admins', async () => {
  assert.equal(normalizeRole('ADMIN'), ROLES.ADMIN);
  assert.equal(normalizeRole('customer'), ROLES.CUSTOMER);
  assert.equal(normalizeRole('superadmin'), null);

  const makeMockDeps = (adminDocData, throwPermDenied = false) => ({
    db: { __fake: true },
    doc: (_db, col, id) => ({ col, id }),
    getDoc: async () => {
      if (throwPermDenied) {
        const err = new Error('permission-denied');
        err.code = 'permission-denied';
        throw err;
      }
      return makeDocSnapshot('uid1', adminDocData);
    },
  });

  const activeDocAdmin = await verifyTrustedAdminRole(
    { uid: 'uid1', getIdTokenResult: async () => ({ claims: {} }) },
    { deps: makeMockDeps({ role: 'admin', isActive: true }) },
  );
  assert.deepEqual(activeDocAdmin, { isVerifiedAdmin: true, isInactiveAdmin: false });

  const revokedAdmin = await verifyTrustedAdminRole(
    { uid: 'uid1', getIdTokenResult: async () => ({ claims: { admin: true } }) },
    { deps: makeMockDeps({ role: 'admin', isActive: false }) },
  );
  assert.deepEqual(revokedAdmin, { isVerifiedAdmin: false, isInactiveAdmin: true });

  const customerUser = await verifyTrustedAdminRole(
    { uid: 'uid2', getIdTokenResult: async () => ({ claims: { role: 'customer' } }) },
    { deps: makeMockDeps(null) },
  );
  assert.deepEqual(customerUser, { isVerifiedAdmin: false, isInactiveAdmin: false });

  const claimOnlyAdmin = await verifyTrustedAdminRole(
    { uid: 'uid3', getIdTokenResult: async () => ({ claims: { role: 'admin' } }) },
    { deps: makeMockDeps(null, true) },
  );
  assert.deepEqual(claimOnlyAdmin, { isVerifiedAdmin: true, isInactiveAdmin: false });
});

// ============================================================================
// 9. Complete Checkout & Order Management Module (Customer IDs, Address, Idempotency,
//    Sequential Order IDs, Delivery Charges, Independent Payment & Order Workflows)
// ============================================================================

test('Sequential customer IDs ST-CUS-000001 prevent duplicates and preserve existing customer data', async () => {
  const env = createInMemoryFirestore();
  const nonAdmin = { isVerifiedAdmin: false, isInactiveAdmin: false };

  const [p1, p2, p1Duplicate] = await Promise.all([
    syncOrCreateUserProfile(
      { uid: 'uid_c1', displayName: 'Aarav', email: 'aarav@example.com' },
      nonAdmin,
      env,
    ),
    syncOrCreateUserProfile(
      { uid: 'uid_c2', displayName: 'Vikram', email: 'vikram@example.com' },
      nonAdmin,
      env,
    ),
    syncOrCreateUserProfile(
      { uid: 'uid_c1', displayName: 'Changed Name Should Not Overwrite', email: 'aarav@example.com' },
      nonAdmin,
      env,
    ),
  ]);

  assert.equal(p1.customerId, 'ST-CUS-000001');
  assert.equal(p2.customerId, 'ST-CUS-000002');
  assert.equal(p1Duplicate.customerId, 'ST-CUS-000001');
  assert.equal(p1Duplicate.name, 'Aarav');

  // Existing customer with legacy ST-XXXX-XXXX keeps original ID untouched
  env.store.get('users').set('uid_legacy', {
    uid: 'uid_legacy',
    name: 'Legacy Member',
    email: 'legacy@example.com',
    phone: '9876500001',
    role: 'customer',
    customerId: 'ST-ABCD-1234',
    isActive: true,
  });
  const legacyLogin = await syncOrCreateUserProfile(
    { uid: 'uid_legacy', displayName: 'Google New Name', email: 'legacy@example.com' },
    nonAdmin,
    env,
  );
  assert.equal(legacyLogin.customerId, 'ST-ABCD-1234');
  assert.equal(legacyLogin.name, 'Legacy Member');
});

test('Delivery address validation, persistence, and editing work cleanly for Indian addresses', async () => {
  const invalidErrors = validateDeliveryAddressForm({
    fullName: 'A',
    mobileNumber: '1234567890',
    houseAddress: '1',
    city: '',
    state: 'T',
    pincode: '60001',
  });
  assert.ok(invalidErrors.fullName);
  assert.ok(invalidErrors.mobileNumber);
  assert.ok(invalidErrors.houseAddress);
  assert.ok(invalidErrors.city);
  assert.ok(invalidErrors.state);
  assert.ok(invalidErrors.pincode);

  const validErrors = validateDeliveryAddressForm({
    fullName: 'Karthik Subramanian',
    mobileNumber: '+91 98765-43210',
    houseAddress: '24B Besant Avenue',
    area: '',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600020',
  });
  assert.deepEqual(validErrors, {});

  const env = createInMemoryFirestore({
    users: {
      uid_addr: {
        uid: 'uid_addr',
        name: 'Karthik',
        email: 'k@example.com',
        phone: '',
        mobileNumber: '',
        role: 'customer',
        customerId: 'ST-CUS-000001',
        defaultAddress: null,
        isActive: true,
      },
    },
  });

  const saved = await saveCustomerDefaultAddress(
    'uid_addr',
    {
      fullName: 'Karthik Subramanian',
      mobileNumber: '+91 98765 43210',
      houseAddress: '24B Besant Avenue',
      area: 'Adyar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600020',
    },
    env,
  );
  assert.equal(saved.mobileNumber, '9876543210');
  assert.equal(saved.defaultAddress.pincode, '600020');
  assert.equal(saved.defaultAddress.area, 'Adyar');

  // Re-logging in preserves saved address and customerId
  const reloaded = await syncOrCreateUserProfile(
    { uid: 'uid_addr', displayName: 'New Google Name', email: 'k@example.com' },
    { isVerifiedAdmin: false, isInactiveAdmin: false },
    env,
  );
  assert.equal(reloaded.customerId, 'ST-CUS-000001');
  assert.equal(reloaded.defaultAddress.city, 'Chennai');
  assert.equal(reloaded.mobileNumber, '9876543210');
});

test('Order creation enforces sequential ST-ORD IDs, idempotency, delivery charges, independent payment/order transitions, and rules constraints', async () => {
  const env = createInMemoryFirestore({
    users: {
      u1: { uid: 'u1', customerId: 'ST-CUS-000001', email: 'u1@example.com', isActive: true },
      u2: { uid: 'u2', customerId: 'ST-CUS-000002', email: 'u2@example.com', isActive: true },
    },
    products: {
      p1: { productId: 'p1', productName: 'Architectural Tee', status: 'active', deletedAt: null },
    },
    productColors: {
      c1: {
        colorId: 'c1',
        productId: 'p1',
        colorName: 'Obsidian Black',
        images: [{ imageUrl: 'https://res.cloudinary.com/demo/image/upload/tee.jpg', isPrimary: true }],
        isActive: true,
      },
    },
    productVariants: {
      v1: {
        variantId: 'v1',
        productId: 'p1',
        colorId: 'c1',
        sku: 'ST-TSH-ARC-BLK-M',
        size: 'M',
        originalPrice: 1299,
        sellingPrice: 999,
        stockQuantity: 10,
        isActive: true,
      },
    },
  });

  const item = {
    productId: 'p1',
    colorId: 'c1',
    variantId: 'v1',
    sku: 'ST-TSH-ARC-BLK-M',
    name: 'Architectural Tee',
    size: 'M',
    color: 'Obsidian Black',
    price: 1, // tampered client price must be overridden
    quantity: 1,
  };

  assert.equal(calculateDeliveryCharge(999, { deliveryCharge: 79, freeThreshold: 1500 }), 79);
  assert.equal(calculateDeliveryCharge(1998, { deliveryCharge: 79, freeThreshold: 1500 }), 0);

  // Concurrent order submissions receive unique sequential IDs ST-ORD-000001 & ST-ORD-000002
  const [ord1, ord2, ord1Retry] = await Promise.all([
    createWhatsAppOrder(
      {
        uid: 'u1',
        idempotencyKey: 'checkout_key_u1_01',
        deliveryConfig: { deliveryCharge: 79, freeThreshold: 1500 },
        customerInfo: {
          fullName: 'Aarav',
          mobileNumber: '9876543210',
          houseAddress: '10 Anna Salai',
          area: 'Teynampet',
          city: 'Chennai',
          state: 'Tamil Nadu',
          pincode: '600018',
        },
        items: [item],
      },
      env,
    ),
    createWhatsAppOrder(
      {
        uid: 'u2',
        idempotencyKey: 'checkout_key_u2_01',
        deliveryConfig: { deliveryCharge: 79, freeThreshold: 1500 },
        customerInfo: {
          fullName: 'Vikram',
          mobileNumber: '9876543211',
          houseAddress: '20 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560001',
        },
        items: [{ ...item, quantity: 2 }],
      },
      env,
    ),
    createWhatsAppOrder(
      {
        uid: 'u1',
        idempotencyKey: 'checkout_key_u1_01',
        deliveryConfig: { deliveryCharge: 79, freeThreshold: 1500 },
        customerInfo: {
          fullName: 'Aarav',
          mobileNumber: '9876543210',
          houseAddress: '10 Anna Salai',
          area: 'Teynampet',
          city: 'Chennai',
          state: 'Tamil Nadu',
          pincode: '600018',
        },
        items: [item],
      },
      env,
    ),
  ]);

  assert.equal(ord1.orderId, 'ST-ORD-000001');
  assert.equal(ord2.orderId, 'ST-ORD-000002');
  assert.equal(ord1Retry.orderId, 'ST-ORD-000001');
  assert.equal(ord1Retry.deduplicated, true);
  assert.equal(env.store.get('orders').size, 2);

  assert.equal(ord1.order.subtotal, 999);
  assert.equal(ord1.order.deliveryCharge, 79);
  assert.equal(ord1.order.totalAmount, 1078);
  assert.equal(ord1.order.paymentMethod, 'MANUAL UPI PAYMENT');
  assert.equal(ord1.order.paymentStatus, 'pending');
  assert.equal(ord1.order.orderStatus, 'placed');
  assert.equal(ord1.order.products[0].productImage, 'https://res.cloudinary.com/demo/image/upload/tee.jpg');
  assert.equal(ord2.order.deliveryCharge, 0); // crossed 1500 threshold (2 * 999 = 1998)
  assert.match(ord1.whatsappMessage, /STREET THEORY – NEW ORDER/);
  assert.match(ord1.whatsappMessage, /Order ID: ST-ORD-000001/);
  assert.match(ord1.whatsappMessage, /Customer ID: ST-CUS-000001/);
  assert.match(ord1.whatsappMessage, /Thank you for shopping with Street Theory!/);

  // Payment status verified independently of orderStatus
  const paidRes = await updatePaymentStatusAdmin('ST-ORD-000001', 'paid', {
    adminUid: 'admin_uid_1',
    deps: env,
  });
  assert.equal(paidRes.paymentStatus, 'paid');
  assert.equal(env.store.get('orders').get('ST-ORD-000001').orderStatus, 'placed');
  assert.equal(env.store.get('orders').get('ST-ORD-000001').verifiedBy, 'admin_uid_1');

  // Fulfillment lifecycle progression: placed -> confirmed -> processing -> shipped -> delivered
  await updateOrderStatusAdmin('ST-ORD-000001', 'Confirmed', { adminUid: 'admin_uid_1', deps: env });
  assert.equal(env.store.get('productVariants').get('v1').stockQuantity, 9);
  await updateOrderStatusAdmin('ST-ORD-000001', 'Processing', { adminUid: 'admin_uid_1', deps: env });
  await updateOrderStatusAdmin('ST-ORD-000001', 'Shipped', { adminUid: 'admin_uid_1', deps: env });
  await updateOrderStatusAdmin('ST-ORD-000001', 'Delivered', { adminUid: 'admin_uid_1', deps: env });

  // Invalid backward transition after delivered must fail
  await assert.rejects(
    () => updateOrderStatusAdmin('ST-ORD-000001', 'Placed', { adminUid: 'admin_uid_1', deps: env }),
    /Invalid order status transition/i,
  );

  // Security Rules file assertions for Spark checkout, counters, and ownership isolation
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rulesText, /match \/counters\/\{counterId\}/);
  assert.match(rulesText, /match \/orderIdempotencyLocks\/\{lockId\}/);
  assert.match(rulesText, /match \/orders\/\{orderId\}/);
  // Ensure Firestore Rules v2 reserved type/op words are not shadowed by parameters or `let` bindings
  assert.doesNotMatch(rulesText, /\bfunction\s+[a-zA-Z0-9_]+\s*\([^)]*\b(?:list|path|map|set|int|string|bool)\b/);
  assert.doesNotMatch(rulesText, /\blet\s+(?:list|path|map|set|int|string|bool)\s*=/);
});
