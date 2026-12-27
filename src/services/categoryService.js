import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { CORE_CATEGORIES, normalizeCategorySlug } from '../utils/catalog';
import { getTimestampMillis } from '../utils/formatters';
import { COLLECTIONS } from '../utils/roles';
import { validateCategoryForm } from '../utils/validation';
import { deleteStorageImage, uploadCategoryImage } from './imageService';

const DEFAULT_FIRESTORE_DEPS = {
  db,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  uploadCategoryImage,
  deleteStorageImage,
};

function mapCategoriesAdminSnapshot(snapshot) {
  const list = snapshot.docs.map((docSnap) => normalizeCategoryDoc(docSnap.id, docSnap.data()));
  list.sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    return a.categoryName.localeCompare(b.categoryName);
  });
  return list;
}

export function normalizeCategoryDoc(id, data = {}) {
  const categoryName =
    (typeof data.categoryName === 'string' && data.categoryName.trim()) ||
    (typeof data.name === 'string' && data.name.trim()) ||
    'Unnamed Category';

  const categorySlug =
    (typeof data.categorySlug === 'string' && data.categorySlug.trim()) ||
    (typeof data.slug === 'string' && data.slug.trim()) ||
    normalizeCategorySlug(categoryName || id);

  const isActive = data.status ? data.status === 'active' : data.isActive !== false;
  const imageUrl =
    (typeof data.imageUrl === 'string' && data.imageUrl) ||
    (typeof data.imageURL === 'string' && data.imageURL) ||
    '';

  const displayOrderNum = Number(data.displayOrder);
  const displayOrder = Number.isInteger(displayOrderNum) && displayOrderNum >= 0 ? displayOrderNum : 999;

  return {
    categoryId: typeof data.categoryId === 'string' && data.categoryId ? data.categoryId : id,
    categoryName,
    name: categoryName,
    categorySlug,
    slug: categorySlug,
    description: typeof data.description === 'string' ? data.description.trim() : '',
    imageUrl,
    storagePath: typeof data.storagePath === 'string' ? data.storagePath : '',
    isActive,
    status: isActive ? 'active' : 'inactive',
    displayOrder,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    createdAtMs: getTimestampMillis(data.createdAt),
  };
}

function buildUniqueSlug(name, existingCategories) {
  const baseSlug = normalizeCategorySlug(name) || `category-${Date.now().toString(36)}`;
  const usedSlugs = new Set(existingCategories.map((c) => c.categorySlug || c.slug));
  if (!usedSlugs.has(baseSlug)) return baseSlug;

  let suffix = 2;
  while (usedSlugs.has(`${baseSlug}-${suffix}`) && suffix < 100) {
    suffix += 1;
  }
  return `${baseSlug}-${suffix}`;
}

export async function fetchAllCategoriesAdmin(deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const snapshot = await deps.getDocs(deps.collection(deps.db, COLLECTIONS.CATEGORIES));
  return mapCategoriesAdminSnapshot(snapshot);
}

export function subscribeToAllCategoriesAdmin(onData, onError, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => {};
  }

  return deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.CATEGORIES),
    (snapshot) => {
      onData?.(mapCategoriesAdminSnapshot(snapshot));
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function seedInitialCategoriesAdmin(existingCategories = []) {
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  const existingBySlug = new Set(existingCategories.map((c) => c.categorySlug || c.slug));
  const created = [];

  for (const core of CORE_CATEGORIES) {
    if (existingBySlug.has(core.slug)) continue;
    const categoryRef = doc(db, COLLECTIONS.CATEGORIES, core.slug);
    const payload = {
      categoryId: core.slug,
      categoryName: core.name,
      categorySlug: core.slug,
      description: core.description,
      imageUrl: '',
      storagePath: '',
      isActive: true,
      displayOrder: core.displayOrder ?? 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(categoryRef, payload);
    created.push(payload);
  }

  return created;
}

export async function createCategoryAdmin(
  {
    categoryName,
    name,
    description = '',
    isActive = true,
    displayOrder = 0,
    imageFile = null,
    imageUrl: initialImageUrl = '',
  },
  existingCategories = [],
  onProgressOrOptions = null,
  deps = DEFAULT_FIRESTORE_DEPS,
) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const resolvedName = categoryName ?? name;
  const errors = validateCategoryForm(
    { categoryName: resolvedName, description, displayOrder },
    existingCategories,
    null,
  );
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const cleanName = resolvedName.trim().slice(0, 80);
  const cleanDescription = description.trim().slice(0, 500);
  const categorySlug = buildUniqueSlug(cleanName, existingCategories);
  const categoryId = categorySlug.slice(0, 64);

  const numericOrder =
    displayOrder !== '' && displayOrder !== undefined && displayOrder !== null
      ? Math.max(0, Math.floor(Number(displayOrder)))
      : existingCategories.length + 1;

  let imageUrl = typeof initialImageUrl === 'string'
    ? initialImageUrl.trim().replace(/^https?:\/\//i, (m) => m.toLowerCase()).slice(0, 2048)
    : '';
  let storagePath = '';

  if (imageFile) {
    const uploaded = await deps.uploadCategoryImage(categoryId, imageFile, onProgressOrOptions);
    imageUrl = uploaded.imageURL;
    storagePath = uploaded.storagePath || '';
  }

  const payload = {
    categoryId,
    categoryName: cleanName,
    categorySlug,
    description: cleanDescription,
    imageUrl,
    storagePath,
    isActive: Boolean(isActive),
    displayOrder: numericOrder,
    createdAt: deps.serverTimestamp(),
    updatedAt: deps.serverTimestamp(),
  };

  try {
    await deps.setDoc(deps.doc(deps.db, COLLECTIONS.CATEGORIES, categoryId), payload);
    return payload;
  } catch (err) {
    if (storagePath) {
      await deps.deleteStorageImage(storagePath).catch(() => {});
    }
    throw err;
  }
}

export async function updateCategoryAdmin(
  categoryId,
  {
    categoryName,
    name,
    description = '',
    isActive = true,
    displayOrder = 0,
    imageFile = null,
    existingImageUrl = '',
    existingStoragePath = '',
    removeImage = false,
  },
  existingCategories = [],
  onProgressOrOptions = null,
  deps = DEFAULT_FIRESTORE_DEPS,
) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const resolvedName = categoryName ?? name;
  const errors = validateCategoryForm(
    { categoryName: resolvedName, description, displayOrder },
    existingCategories,
    categoryId,
  );
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  let nextImageUrl = removeImage ? '' : existingImageUrl;
  let nextStoragePath = removeImage ? '' : existingStoragePath;
  let newlyUploadedPath = '';

  if (imageFile) {
    const uploaded = await deps.uploadCategoryImage(categoryId, imageFile, onProgressOrOptions);
    nextImageUrl = uploaded.imageURL;
    nextStoragePath = uploaded.storagePath || '';
    newlyUploadedPath = uploaded.storagePath || '';
  }

  const sanitizedImageUrl = typeof nextImageUrl === 'string'
    ? nextImageUrl.trim().replace(/^https?:\/\//i, (m) => m.toLowerCase()).slice(0, 2048)
    : '';

  const numericOrder =
    displayOrder !== '' && displayOrder !== undefined && displayOrder !== null
      ? Math.max(0, Math.floor(Number(displayOrder)))
      : 0;

  const updates = {
    categoryName: resolvedName.trim().slice(0, 80),
    description: description.trim().slice(0, 500),
    imageUrl: sanitizedImageUrl,
    storagePath: nextStoragePath,
    isActive: Boolean(isActive),
    displayOrder: numericOrder,
    updatedAt: deps.serverTimestamp(),
  };

  try {
    await deps.updateDoc(deps.doc(deps.db, COLLECTIONS.CATEGORIES, categoryId), updates);
    if ((removeImage || newlyUploadedPath) && existingStoragePath && existingStoragePath !== nextStoragePath) {
      await deps.deleteStorageImage(existingStoragePath).catch(() => {});
    }
  } catch (err) {
    if (newlyUploadedPath) {
      await deps.deleteStorageImage(newlyUploadedPath).catch(() => {});
    }
    throw err;
  }
}

export async function toggleCategoryStatusAdmin(categoryId, nextIsActive) {
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  await updateDoc(doc(db, COLLECTIONS.CATEGORIES, categoryId), {
    isActive: Boolean(nextIsActive),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCategoryAdmin(categoryRecord, deps = DEFAULT_FIRESTORE_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  // DRD 4.1 #4 & #5: Categories containing products (including soft-deleted references) cannot be deleted.
  const prodSnap = await deps.getDocs(
    deps.query(
      deps.collection(deps.db, COLLECTIONS.PRODUCTS),
      deps.where('categoryId', '==', categoryRecord.categoryId),
    ),
  );

  if (prodSnap.docs.length > 0) {
    const count = prodSnap.docs.length;
    throw new Error(
      `Cannot delete "${categoryRecord.categoryName || categoryRecord.name}" because ${count} product${count === 1 ? ' references' : 's reference'} it.`,
    );
  }

  await deps.deleteDoc(deps.doc(deps.db, COLLECTIONS.CATEGORIES, categoryRecord.categoryId));

  if (categoryRecord.storagePath) {
    await deps.deleteStorageImage(categoryRecord.storagePath).catch(() => {});
  }
}
