import { useCallback, useMemo, useRef, useState } from 'react';
import { Layers, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { auth, db } from '../../config/firebase';
import {
  FIT_OPTIONS,
  GENDER_OPTIONS,
  PRESET_COLOR_SWATCHES,
  PRODUCT_STATUS_OPTIONS,
  STANDARD_SIZES,
  lookupPresetColorHex,
} from '../../utils/catalog';
import { buildBaseSku, normalizeProductCode, toSlug } from '../../utils/sku';
import {
  generateNewColorId,
  generateNewProductId,
  generateNewVariantId,
  saveProductCatalogAdmin,
} from '../../services/productService';
import { validateProductForm } from '../../utils/validation';
import ImageUploader from './ImageUploader';

function buildInitialColors(initialProduct) {
  if (!initialProduct || !Array.isArray(initialProduct.colors) || initialProduct.colors.length === 0) {
    return [
      {
        colorId: generateNewColorId(),
        colorName: 'Black',
        colorCode: '#000000',
        isActive: true,
        images: [],
        variants: [
          {
            variantId: generateNewVariantId(),
            size: 'M',
            originalPrice: '',
            sellingPrice: '',
            stockQuantity: '10',
            isActive: true,
            sku: '',
            isPersisted: false,
          },
        ],
      },
    ];
  }

  return initialProduct.colors.map((c) => ({
    colorId: c.__isLegacy ? generateNewColorId() : c.colorId,
    colorName: c.colorName || 'Default',
    colorCode: c.colorCode || '#000000',
    isActive: c.isActive !== false,
    images: (c.images || []).map((img, idx) => ({
      imageId: img.imageId || `img-${idx}`,
      imageUrl: img.imageUrl || img.imageURL || '',
      imageURL: img.imageUrl || img.imageURL || '',
      publicId: img.publicId || '',
      storagePath: img.publicId || '',
      altText: img.altText || '',
      displayOrder: img.displayOrder ?? idx + 1,
      isPrimary: Boolean(img.isPrimary) || idx === 0,
    })),
    variants: (c.variants || []).map((v) => ({
      variantId: v.__isLegacy ? generateNewVariantId() : v.variantId,
      size: v.size,
      originalPrice: v.originalPrice ? String(v.originalPrice) : '',
      sellingPrice: v.sellingPrice ? String(v.sellingPrice) : '',
      stockQuantity: v.stockQuantity !== undefined ? String(v.stockQuantity) : '0',
      isActive: v.isActive !== false,
      sku: v.__isLegacy ? '' : v.sku || '',
      isPersisted: Boolean(!v.__isLegacy && v.sku),
    })),
  }));
}

export default function ProductForm({
  initialProduct = null,
  existingProducts = [],
  categories = [],
  onSaved,
  onCancel,
}) {
  const { firebaseUser } = useAuth();
  const isEditing = Boolean(initialProduct);
  const [productId] = useState(() => initialProduct?.productId || generateNewProductId());
  const codeManuallyEditedRef = useRef(Boolean(initialProduct?.productCode));
  const slugManuallyEditedRef = useRef(Boolean(initialProduct?.productSlug));

  const selectableCategories = useMemo(() => {
    const activeOnes = categories.filter((c) => c.isActive);
    if (
      isEditing &&
      initialProduct?.categoryId &&
      !activeOnes.some((c) => c.categoryId === initialProduct.categoryId)
    ) {
      const current = categories.find((c) => c.categoryId === initialProduct.categoryId);
      if (current) return [current, ...activeOnes];
    }
    return activeOnes;
  }, [categories, isEditing, initialProduct]);

  const hasPersistedVariants = useMemo(
    () =>
      Boolean(
        isEditing &&
        initialProduct?.variants?.some((v) => !v.__isLegacy && Boolean(v.sku)),
      ),
    [isEditing, initialProduct],
  );

  const [productName, setProductName] = useState(
    initialProduct?.productName || initialProduct?.name || '',
  );
  const [productSlug, setProductSlug] = useState(initialProduct?.productSlug || '');
  const [productCode, setProductCode] = useState(initialProduct?.productCode || '');
  const [selectedCategoryId, setSelectedCategoryId] = useState(() => {
    if (initialProduct?.categoryId) return initialProduct.categoryId;
    if (initialProduct?.categorySlug) {
      const match = categories.find((c) => c.categorySlug === initialProduct.categorySlug);
      if (match) return match.categoryId;
    }
    return '';
  });
  const [gender, setGender] = useState(initialProduct?.gender || 'Men');
  const [material, setMaterial] = useState(initialProduct?.material || '');
  const [fit, setFit] = useState(initialProduct?.fit || '');
  const [careInstructions, setCareInstructions] = useState(
    initialProduct?.careInstructions || '',
  );
  const [tagsInput, setTagsInput] = useState((initialProduct?.tags || []).join(', '));
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [status, setStatus] = useState(
    initialProduct?.status && ['draft', 'active', 'inactive'].includes(initialProduct.status)
      ? initialProduct.status
      : 'active',
  );

  const [colors, setColors] = useState(() => buildInitialColors(initialProduct));
  const [customColorName, setCustomColorName] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#111111');
  const [bulkInputs, setBulkInputs] = useState({});

  const [uploadStatesByColor, setUploadStatesByColor] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const anyColorUploading = Object.values(uploadStatesByColor).some((s) => s?.isUploading);
  const selectedCategory = categories.find((c) => c.categoryId === selectedCategoryId) || null;

  const handleColorUploadStateChange = useCallback((state, targetColorId) => {
    if (!targetColorId) return;
    setUploadStatesByColor((prev) => {
      const existing = prev[targetColorId];
      if (
        existing &&
        existing.isUploading === state.isUploading &&
        existing.hasFailedUploads === state.hasFailedUploads &&
        existing.activeCount === state.activeCount &&
        existing.failedCount === state.failedCount
      ) {
        return prev;
      }
      return {
        ...prev,
        [targetColorId]: state,
      };
    });
  }, []);

  const handleProductNameChange = (nextName) => {
    setProductName(nextName);
    if (!slugManuallyEditedRef.current) {
      setProductSlug(toSlug(nextName, ''));
    }
    if (!codeManuallyEditedRef.current && !hasPersistedVariants) {
      setProductCode(nextName.trim() ? normalizeProductCode('', nextName) : '');
    }
    if (fieldErrors.productName) {
      setFieldErrors((p) => ({ ...p, productName: '' }));
    }
  };

  const handleAddColor = (presetName = '', presetHex = '#111111') => {
    const cleanName = (presetName || customColorName).trim().slice(0, 50);
    if (!cleanName) return;

    if (colors.some((c) => c.colorName.toLowerCase() === cleanName.toLowerCase())) {
      setSubmitError(`Color "${cleanName}" is already added to this product.`);
      return;
    }

    const resolvedHex = presetName ? presetHex : customColorHex || lookupPresetColorHex(cleanName);
    const defaultOrig = colors[0]?.variants?.[0]?.originalPrice || '';
    const defaultSell = colors[0]?.variants?.[0]?.sellingPrice || '';

    setSubmitError('');
    setColors((prev) => [
      ...prev,
      {
        colorId: generateNewColorId(),
        colorName: cleanName,
        colorCode: resolvedHex.toUpperCase(),
        isActive: true,
        images: [],
        variants: [
          {
            variantId: generateNewVariantId(),
            size: 'M',
            originalPrice: defaultOrig,
            sellingPrice: defaultSell,
            stockQuantity: '10',
            isActive: true,
            sku: '',
            isPersisted: false,
          },
        ],
      },
    ]);

    if (!presetName) {
      setCustomColorName('');
      setCustomColorHex('#111111');
    }
  };

  const handleRemoveColor = (colorId) => {
    if (colors.length <= 1) {
      setSubmitError('A product must retain at least one color section.');
      return;
    }
    setColors((prev) => prev.filter((c) => c.colorId !== colorId));
    setUploadStatesByColor((prev) => {
      if (!(colorId in prev)) return prev;
      const next = { ...prev };
      delete next[colorId];
      return next;
    });
  };

  const updateColorField = (colorId, patch) => {
    setColors((prev) =>
      prev.map((c) => (c.colorId === colorId ? { ...c, ...patch } : c)),
    );
  };

  const toggleVariantSize = (colorId, size) => {
    setColors((prev) =>
      prev.map((c) => {
        if (c.colorId !== colorId) return c;
        const exists = c.variants.some((v) => v.size === size);
        if (exists) {
          return {
            ...c,
            variants: c.variants.filter((v) => v.size !== size),
          };
        }
        const template = c.variants[0] || {};
        return {
          ...c,
          variants: [
            ...c.variants,
            {
              variantId: generateNewVariantId(),
              size,
              originalPrice: template.originalPrice || '',
              sellingPrice: template.sellingPrice || '',
              stockQuantity: template.stockQuantity || '10',
              isActive: true,
              sku: '',
              isPersisted: false,
            },
          ],
        };
      }),
    );
  };

  const updateVariantField = (colorId, variantId, patch) => {
    setColors((prev) =>
      prev.map((c) => {
        if (c.colorId !== colorId) return c;
        return {
          ...c,
          variants: c.variants.map((v) =>
            v.variantId === variantId ? { ...v, ...patch } : v,
          ),
        };
      }),
    );
  };

  const handleApplyBulkToColor = (colorId) => {
    const bulk = bulkInputs[colorId] || {};
    setColors((prev) =>
      prev.map((c) => {
        if (c.colorId !== colorId) return c;
        return {
          ...c,
          variants: c.variants.map((v) => ({
            ...v,
            originalPrice: bulk.originalPrice !== undefined && bulk.originalPrice !== '' ? bulk.originalPrice : v.originalPrice,
            sellingPrice: bulk.sellingPrice !== undefined && bulk.sellingPrice !== '' ? bulk.sellingPrice : v.sellingPrice,
            stockQuantity: bulk.stockQuantity !== undefined && bulk.stockQuantity !== '' ? bulk.stockQuantity : v.stockQuantity,
          })),
        };
      }),
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || anyColorUploading) return;

    setSubmitError('');

    const failedUpload = Object.values(uploadStatesByColor).some((s) => s?.hasFailedUploads);
    if (failedUpload && colors.some((c) => c.images.length === 0)) {
      setSubmitError('Resolve or dismiss failed image uploads before saving.');
      return;
    }

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payloadToValidate = {
      productName,
      productSlug: productSlug || toSlug(productName, productId),
      productCode: normalizeProductCode(productCode, productName),
      categoryId: selectedCategoryId,
      gender,
      material,
      fit,
      careInstructions,
      tags: parsedTags,
      description,
      status,
      colors,
    };

    const errors = validateProductForm(
      payloadToValidate,
      existingProducts,
      isEditing ? productId : null,
    );

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError(
        errors.status ||
        errors.productName ||
        errors.productCode ||
        errors.categoryId ||
        errors.description ||
        errors.colors ||
        'Please resolve the highlighted validation errors in product details, colors, images, or variants.',
      );
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      await saveProductCatalogAdmin({
        productId,
        values: payloadToValidate,
        isCreate: !isEditing,
        existingProduct: initialProduct,
        existingProducts,
        categories,
        adminUid: firebaseUser?.uid || auth?.currentUser?.uid || 'admin',
      });
      onSaved?.(
        isEditing
          ? `Product "${productName.trim()}" and its color variants updated.`
          : `Product "${productName.trim()}" created with auto-generated SKUs.`,
      );
    } catch (err) {
      if (err?.code === 'permission-denied') {
        const projectId = db?.app?.options?.projectId || 'unknown';
        const uid = auth?.currentUser?.uid || 'none';
        setSubmitError(
          `Missing or insufficient permissions for project "${projectId}" (uid=${uid}). Ensure the latest firestore.rules and firestore.indexes.json are published.`,
        );
      } else {
        setSubmitError(err?.message || 'Unable to save product catalog.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="product-form-heading"
      className="border border-[#272730] bg-[#111115] p-6 space-y-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#272730] pb-4">
        <div>
          <p className="text-[11px] tracking-[0.2em] uppercase text-[#D4AF37]">
            {isEditing ? `Editing Product #${productId}` : 'New Normalized Product Entry'}
          </p>
          <h2 id="product-form-heading" className="text-lg font-medium tracking-[0.1em] uppercase text-white">
            {isEditing ? 'Edit Product, Colors & Variants' : 'Add Product'}
          </h2>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="inline-flex h-10 w-10 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-white transition-colors cursor-pointer"
          aria-label="Close product form"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {submitError ? (
        <div role="alert" className="border border-red-500/60 bg-red-950/40 p-3.5 text-xs text-red-200 font-medium">
          {submitError}
        </div>
      ) : null}

      {/* Section 1: Common Product Information */}
      <section aria-labelledby="section-common-info" className="space-y-5">
        <div className="border-b border-[#272730] pb-2">
          <h3 id="section-common-info" className="text-xs font-semibold tracking-[0.18em] uppercase text-[#D4AF37]">
            1. Common Product Information
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5 md:col-span-2">
            <label
              htmlFor="product-name"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Product Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="product-name"
              name="productName"
              type="text"
              required
              maxLength={120}
              aria-invalid={Boolean(fieldErrors.productName)}
              aria-describedby={fieldErrors.productName ? 'err-prod-name' : undefined}
              value={productName}
              onChange={(e) => handleProductNameChange(e.target.value)}
              placeholder="Oversized Cotton T-Shirt"
              className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
            />
            {fieldErrors.productName ? (
              <p id="err-prod-name" className="text-xs text-red-300 font-medium">
                {fieldErrors.productName}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="product-code"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Product Code <span aria-hidden="true">*</span>
            </label>
            <input
              id="product-code"
              name="productCode"
              type="text"
              required
              disabled={hasPersistedVariants}
              maxLength={12}
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={Boolean(fieldErrors.productCode)}
              aria-describedby="help-prod-code"
              value={productCode}
              onChange={(e) => {
                codeManuallyEditedRef.current = true;
                setProductCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                if (fieldErrors.productCode) setFieldErrors((p) => ({ ...p, productCode: '' }));
              }}
              placeholder="OVC"
              className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm font-mono uppercase text-white placeholder:text-neutral-500 focus:border-[#D4AF37] disabled:bg-[#131318] disabled:text-neutral-400"
            />
            <p id="help-prod-code" className="text-[11px] text-neutral-400">
              {hasPersistedVariants
                ? 'Locked because SKUs have already been generated.'
                : '2–12 uppercase chars used in SKU (e.g. ST-TSH-OVC-BLK-M).'}
            </p>
            {fieldErrors.productCode ? (
              <p className="text-xs text-red-300 font-medium">{fieldErrors.productCode}</p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <label
              htmlFor="product-slug"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Product Slug
            </label>
            <input
              id="product-slug"
              name="productSlug"
              type="text"
              maxLength={120}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={productSlug}
              onChange={(e) => {
                slugManuallyEditedRef.current = true;
                setProductSlug(toSlug(e.target.value, ''));
              }}
              placeholder="oversized-cotton-t-shirt"
              className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-xs font-mono text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="product-category"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Category <span aria-hidden="true">*</span>
            </label>
            <select
              id="product-category"
              name="categoryId"
              required
              aria-invalid={Boolean(fieldErrors.categoryId)}
              value={selectedCategoryId}
              onChange={(e) => {
                setSelectedCategoryId(e.target.value);
                if (fieldErrors.categoryId) setFieldErrors((p) => ({ ...p, categoryId: '' }));
              }}
              className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white focus:border-[#D4AF37] cursor-pointer"
            >
              <option value="" className="bg-[#111115]">Select category...</option>
              {selectableCategories.map((cat) => (
                <option key={cat.categoryId} value={cat.categoryId} className="bg-[#111115]">
                  {cat.categoryName}
                  {!cat.isActive ? ' (Inactive)' : ''}
                </option>
              ))}
            </select>
            {fieldErrors.categoryId ? (
              <p className="text-xs text-red-300 font-medium">{fieldErrors.categoryId}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="product-fit"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Fit
            </label>
            <input
              id="product-fit"
              name="fit"
              list="product-fit-options"
              maxLength={60}
              value={fit}
              onChange={(e) => setFit(e.target.value)}
              placeholder="Oversized, Regular, Slim..."
              className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
            />
            <datalist id="product-fit-options">
              {FIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium tracking-[0.16em] uppercase text-white">
              Gender <span aria-hidden="true">*</span>
            </legend>
            <div className="flex flex-wrap gap-3 pt-1">
              {GENDER_OPTIONS.map((opt) => {
                const inputId = `gender-${opt.toLowerCase()}`;
                return (
                  <label
                    key={opt}
                    htmlFor={inputId}
                    className={`inline-flex items-center gap-2 min-h-11 px-4 border cursor-pointer text-xs uppercase tracking-[0.12em] transition-colors ${gender === opt
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37] font-semibold'
                      : 'border-[#383846] bg-[#18181F] text-neutral-300 hover:border-white hover:text-white'
                      }`}
                  >
                    <input
                      id={inputId}
                      type="radio"
                      name="gender"
                      value={opt}
                      checked={gender === opt}
                      onChange={() => setGender(opt)}
                      className="visually-hidden"
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium tracking-[0.16em] uppercase text-white">
              Publication Status <span aria-hidden="true">*</span>
            </legend>
            <div className="flex flex-wrap gap-3 pt-1">
              {PRODUCT_STATUS_OPTIONS.map((opt) => {
                const inputId = `status-${opt.value}`;
                return (
                  <label
                    key={opt.value}
                    htmlFor={inputId}
                    className={`inline-flex items-center gap-2 min-h-11 px-4 border cursor-pointer text-xs uppercase tracking-[0.12em] transition-colors ${status === opt.value
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37] font-semibold'
                      : 'border-[#383846] bg-[#18181F] text-neutral-300 hover:border-white hover:text-white'
                      }`}
                  >
                    <input
                      id={inputId}
                      type="radio"
                      name="status"
                      value={opt.value}
                      checked={status === opt.value}
                      onChange={() => {
                        setStatus(opt.value);
                        if (fieldErrors.status) setFieldErrors((p) => ({ ...p, status: '' }));
                      }}
                      className="visually-hidden"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.status ? (
              <p className="text-xs text-red-300 font-medium">{fieldErrors.status}</p>
            ) : (
              <p className="text-[11px] text-neutral-400">
                Only products with status &quot;Active&quot; appear on customer Home &amp; Shop pages.
              </p>
            )}
          </fieldset>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label
              htmlFor="product-material"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Material
            </label>
            <input
              id="product-material"
              name="material"
              type="text"
              maxLength={100}
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              placeholder="e.g. 100% Heavyweight Combed Cotton (240 GSM)"
              className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="product-tags"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Search Tags (comma-separated)
            </label>
            <input
              id="product-tags"
              name="tags"
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="oversized, cotton, casual"
              className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label
              htmlFor="product-description"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Product Description <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="product-description"
              name="description"
              required
              rows={4}
              maxLength={5000}
              aria-invalid={Boolean(fieldErrors.description)}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (fieldErrors.description) setFieldErrors((p) => ({ ...p, description: '' }));
              }}
              placeholder="Fabric weight, silhouette, stitching details..."
              className="w-full border border-[#2F2F3A] bg-[#18181F] p-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
            />
            {fieldErrors.description ? (
              <p className="text-xs text-red-300 font-medium">{fieldErrors.description}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="product-care"
              className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
            >
              Care Instructions
            </label>
            <textarea
              id="product-care"
              name="careInstructions"
              rows={4}
              maxLength={500}
              value={careInstructions}
              onChange={(e) => setCareInstructions(e.target.value)}
              placeholder="Machine wash cold with similar colors. Do not bleach."
              className="w-full border border-[#2F2F3A] bg-[#18181F] p-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Colors, Color-Specific Images & Variant SKUs */}
      <section aria-labelledby="section-colors-variants" className="space-y-5 border-t border-[#272730] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="section-colors-variants" className="text-xs font-semibold tracking-[0.18em] uppercase text-[#D4AF37]">
              2. Product Colors, Images &amp; Size Variants
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Each color maintains its own gallery and size variants with automatic unique SKU generation.
            </p>
          </div>
          <span className="text-xs font-mono text-[#D4AF37]">
            {colors.length} {colors.length === 1 ? 'Color' : 'Colors'}
          </span>
        </div>

        {/* Add Preset or Custom Color Bar */}
        <div className="border border-[#272730] bg-[#16161C] p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-white mr-1">
              Quick Add Color:
            </span>
            {PRESET_COLOR_SWATCHES.map((swatch) => {
              const alreadyAdded = colors.some(
                (c) => c.colorName.toLowerCase() === swatch.colorName.toLowerCase(),
              );
              return (
                <button
                  key={swatch.colorName}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => handleAddColor(swatch.colorName, swatch.colorCode)}
                  className="inline-flex items-center gap-1.5 min-h-9 px-3 border border-[#383846] bg-[#18181F] text-[11px] uppercase tracking-[0.1em] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] disabled:opacity-35 transition-colors cursor-pointer"
                >
                  <span
                    className="h-3 w-3 border border-neutral-400 shrink-0"
                    style={{ backgroundColor: swatch.colorCode }}
                    aria-hidden="true"
                  />
                  <span>{swatch.colorName}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-[#272730]">
            <div className="space-y-1">
              <label htmlFor="custom-color-name" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-300">
                Custom Color Name
              </label>
              <input
                id="custom-color-name"
                type="text"
                maxLength={50}
                value={customColorName}
                onChange={(e) => setCustomColorName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent?.isComposing) {
                    e.preventDefault();
                    handleAddColor();
                  }
                }}
                placeholder="e.g. Washed Slate"
                className="min-h-10 border border-[#2F2F3A] bg-[#18181F] px-3 text-xs text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="custom-color-hex" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-300">
                Hex
              </label>
              <input
                id="custom-color-hex"
                type="color"
                value={customColorHex}
                onChange={(e) => setCustomColorHex(e.target.value)}
                className="h-10 w-14 border border-[#2F2F3A] bg-[#18181F] p-0.5 cursor-pointer"
              />
            </div>

            <button
              type="button"
              disabled={!customColorName.trim()}
              onClick={() => handleAddColor()}
              className="inline-flex items-center gap-1.5 min-h-10 bg-[#D4AF37] text-[#070709] px-4 text-xs font-semibold tracking-[0.12em] uppercase hover:bg-[#E6C35A] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Color</span>
            </button>
          </div>
        </div>

        {/* Color Panels */}
        <div className="space-y-6">
          {colors.map((colorEntry, colorIdx) => {
            const cErr = fieldErrors.colorErrors?.[colorEntry.colorId] || {};
            const bulk = bulkInputs[colorEntry.colorId] || {};
            const effectiveProdCode = normalizeProductCode(productCode, productName);
            const effectiveCatCode =
              selectedCategory?.categorySlug || selectedCategory?.categoryName || 'CAT';

            return (
              <div
                key={colorEntry.colorId}
                className="border border-[#383846] bg-[#14141A] p-5 space-y-5"
              >
                {/* Color Header Controls */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#272730] pb-4">
                  <div className="flex flex-wrap items-center gap-3 flex-1">
                    <span
                      className="h-7 w-7 border border-neutral-400 shrink-0"
                      style={{ backgroundColor: colorEntry.colorCode }}
                      aria-hidden="true"
                    />
                    <div className="space-y-1 min-w-44">
                      <label
                        htmlFor={`color-name-${colorEntry.colorId}`}
                        className="block text-[11px] uppercase tracking-[0.12em] text-neutral-300"
                      >
                        Color #{colorIdx + 1} Name *
                      </label>
                      <input
                        id={`color-name-${colorEntry.colorId}`}
                        type="text"
                        maxLength={50}
                        value={colorEntry.colorName}
                        onChange={(e) =>
                          updateColorField(colorEntry.colorId, { colorName: e.target.value })
                        }
                        className="w-full min-h-10 border border-[#2F2F3A] bg-[#18181F] px-2.5 text-sm font-medium text-white focus:border-[#D4AF37]"
                      />
                      {cErr.colorName ? (
                        <p className="text-xs text-red-300 font-medium">{cErr.colorName}</p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`color-hex-${colorEntry.colorId}`}
                        className="block text-[11px] uppercase tracking-[0.12em] text-neutral-300"
                      >
                        Color Hex *
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          aria-label={`Color picker for ${colorEntry.colorName}`}
                          value={
                            /^#[0-9A-Fa-f]{6}$/.test(colorEntry.colorCode)
                              ? colorEntry.colorCode
                              : '#000000'
                          }
                          onChange={(e) =>
                            updateColorField(colorEntry.colorId, {
                              colorCode: e.target.value.toUpperCase(),
                            })
                          }
                          className="h-10 w-10 border border-[#2F2F3A] bg-[#18181F] p-0.5 cursor-pointer"
                        />
                        <input
                          id={`color-hex-${colorEntry.colorId}`}
                          type="text"
                          maxLength={7}
                          value={colorEntry.colorCode}
                          onChange={(e) =>
                            updateColorField(colorEntry.colorId, {
                              colorCode: e.target.value.toUpperCase(),
                            })
                          }
                          className="w-24 min-h-10 border border-[#2F2F3A] bg-[#18181F] px-2 text-xs font-mono text-white focus:border-[#D4AF37]"
                        />
                      </div>
                      {cErr.colorCode ? (
                        <p className="text-xs text-red-300 font-medium">{cErr.colorCode}</p>
                      ) : null}
                    </div>

                    <div className="space-y-1 pt-4">
                      <label className="inline-flex items-center gap-2 min-h-10 px-3 border border-[#2F2F3A] bg-[#18181F] cursor-pointer text-xs uppercase tracking-[0.12em] text-white">
                        <input
                          type="checkbox"
                          checked={colorEntry.isActive !== false}
                          onChange={(e) =>
                            updateColorField(colorEntry.colorId, { isActive: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#D4AF37]"
                        />
                        <span>Color Active</span>
                      </label>
                    </div>
                  </div>

                  {colors.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveColor(colorEntry.colorId)}
                      className="inline-flex items-center gap-1.5 min-h-10 border border-[#383846] bg-[#18181F] px-3 text-xs uppercase tracking-[0.12em] text-neutral-300 hover:border-red-400 hover:bg-red-950/40 hover:text-red-200 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove Color</span>
                    </button>
                  ) : null}
                </div>

                {/* Color Images */}
                <ImageUploader
                  productId={productId}
                  colorId={colorEntry.colorId}
                  colorName={colorEntry.colorName || `Color ${colorIdx + 1}`}
                  images={colorEntry.images}
                  onChange={(nextImages) =>
                    updateColorField(colorEntry.colorId, { images: nextImages })
                  }
                  onUploadStateChange={handleColorUploadStateChange}
                  disabled={saving}
                  error={cErr.images || ''}
                />

                {/* Size Variants Selection & Table */}
                <div className="space-y-3 border-t border-[#272730] pt-4">
                  <div className="space-y-2">
                    <span className="block text-xs font-medium tracking-[0.16em] uppercase text-white">
                      Sizes &amp; Variants for {colorEntry.colorName || 'Color'}{' '}
                      <span aria-hidden="true">*</span>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {STANDARD_SIZES.map((sz) => {
                        const selected = colorEntry.variants.some((v) => v.size === sz);
                        return (
                          <button
                            key={sz}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleVariantSize(colorEntry.colorId, sz)}
                            className={`min-w-11 min-h-9 px-3 border text-xs uppercase tracking-[0.12em] transition-colors cursor-pointer ${selected
                              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37] font-semibold'
                              : 'border-[#383846] bg-[#18181F] text-neutral-300 hover:border-white hover:text-white'
                              }`}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                    {cErr.variants ? (
                      <p className="text-xs text-red-300 font-medium">{cErr.variants}</p>
                    ) : null}
                  </div>

                  {/* Quick Apply Pricing & Stock */}
                  {colorEntry.variants.length > 1 ? (
                    <div className="flex flex-wrap items-end gap-2 border border-[#272730] bg-[#18181F] p-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[#D4AF37] mr-2 self-center">
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Apply to all {colorEntry.colorName} sizes:</span>
                      </span>
                      <input
                        type="number"
                        min="1"
                        placeholder="Original ₹"
                        aria-label={`Bulk original price for ${colorEntry.colorName}`}
                        value={bulk.originalPrice || ''}
                        onChange={(e) =>
                          setBulkInputs((prev) => ({
                            ...prev,
                            [colorEntry.colorId]: { ...bulk, originalPrice: e.target.value },
                          }))
                        }
                        className="w-28 min-h-9 border border-[#2F2F3A] bg-[#111115] px-2 text-xs text-white focus:border-[#D4AF37]"
                      />
                      <input
                        type="number"
                        min="1"
                        placeholder="Selling ₹"
                        aria-label={`Bulk selling price for ${colorEntry.colorName}`}
                        value={bulk.sellingPrice || ''}
                        onChange={(e) =>
                          setBulkInputs((prev) => ({
                            ...prev,
                            [colorEntry.colorId]: { ...bulk, sellingPrice: e.target.value },
                          }))
                        }
                        className="w-28 min-h-9 border border-[#2F2F3A] bg-[#111115] px-2 text-xs text-white focus:border-[#D4AF37]"
                      />
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="Stock"
                        aria-label={`Bulk stock for ${colorEntry.colorName}`}
                        value={bulk.stockQuantity || ''}
                        onChange={(e) =>
                          setBulkInputs((prev) => ({
                            ...prev,
                            [colorEntry.colorId]: { ...bulk, stockQuantity: e.target.value },
                          }))
                        }
                        className="w-24 min-h-9 border border-[#2F2F3A] bg-[#111115] px-2 text-xs text-white focus:border-[#D4AF37]"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyBulkToColor(colorEntry.colorId)}
                        className="min-h-9 border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#070709] transition-colors cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  ) : null}

                  {/* Variant Cards (Mobile < md) & Table (Desktop md+) */}
                  {colorEntry.variants.length > 0 ? (
                    <>
                      <div className="md:hidden space-y-3">
                        {colorEntry.variants.map((variant) => {
                          const vErr =
                            cErr.variantErrors?.[variant.variantId] ||
                            cErr.variantErrors?.[variant.size] ||
                            {};
                          const previewSku =
                            variant.sku ||
                            buildBaseSku({
                              categorySlugOrName: effectiveCatCode,
                              productCode: effectiveProdCode,
                              colorName: colorEntry.colorName,
                              size: variant.size,
                            });

                          return (
                            <div
                              key={variant.variantId}
                              className="border border-[#272730] bg-[#111115] p-3.5 space-y-3 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 border-b border-[#24242C] pb-2">
                                <span className="font-semibold text-white uppercase tracking-wider">
                                  Size: {variant.size}
                                </span>
                                <label className="inline-flex items-center gap-2 text-neutral-300 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    aria-label={`Mobile active status for ${colorEntry.colorName} ${variant.size}`}
                                    checked={variant.isActive !== false}
                                    onChange={(e) =>
                                      updateVariantField(colorEntry.colorId, variant.variantId, {
                                        isActive: e.target.checked,
                                      })
                                    }
                                    className="h-4 w-4 accent-[#D4AF37] cursor-pointer"
                                  />
                                  <span>Active</span>
                                </label>
                              </div>

                              <p className="font-mono text-[11px] text-[#D4AF37] truncate">
                                {variant.isPersisted ? variant.sku : `Auto: ${previewSku}`}
                              </p>

                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <span className="block text-[10px] uppercase text-neutral-400 mb-1">
                                    MRP (₹)
                                  </span>
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    aria-label={`Mobile original price for ${colorEntry.colorName} ${variant.size}`}
                                    value={variant.originalPrice}
                                    onChange={(e) =>
                                      updateVariantField(colorEntry.colorId, variant.variantId, {
                                        originalPrice: e.target.value,
                                      })
                                    }
                                    placeholder="999"
                                    className="w-full min-h-10 border border-[#2F2F3A] bg-[#18181F] px-2 text-xs text-white focus:border-[#D4AF37]"
                                  />
                                </div>
                                <div>
                                  <span className="block text-[10px] uppercase text-neutral-400 mb-1">
                                    Sell (₹)
                                  </span>
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    aria-label={`Mobile selling price for ${colorEntry.colorName} ${variant.size}`}
                                    value={variant.sellingPrice}
                                    onChange={(e) =>
                                      updateVariantField(colorEntry.colorId, variant.variantId, {
                                        sellingPrice: e.target.value,
                                      })
                                    }
                                    placeholder="799"
                                    className="w-full min-h-10 border border-[#2F2F3A] bg-[#18181F] px-2 text-xs text-white focus:border-[#D4AF37]"
                                  />
                                </div>
                                <div>
                                  <span className="block text-[10px] uppercase text-neutral-400 mb-1">
                                    Stock
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    aria-label={`Mobile stock quantity for ${colorEntry.colorName} ${variant.size}`}
                                    value={variant.stockQuantity}
                                    onChange={(e) =>
                                      updateVariantField(colorEntry.colorId, variant.variantId, {
                                        stockQuantity: e.target.value,
                                      })
                                    }
                                    className="w-full min-h-10 border border-[#2F2F3A] bg-[#18181F] px-2 text-xs font-mono text-white focus:border-[#D4AF37]"
                                  />
                                </div>
                              </div>

                              {(vErr.originalPrice || vErr.sellingPrice || vErr.stockQuantity) ? (
                                <p className="text-[11px] text-red-300 font-medium">
                                  {vErr.originalPrice || vErr.sellingPrice || vErr.stockQuantity}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>

                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={`${colorEntry.colorName} variant pricing and stock`}
                        className="hidden md:block border border-[#272730] bg-[#111115] overflow-x-auto"
                      >
                        <table className="w-full text-left border-collapse min-w-[680px]">
                          <thead>
                            <tr className="border-b border-[#272730] bg-[#18181F] text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-300">
                              <th scope="col" className="py-2.5 px-3">Size</th>
                              <th scope="col" className="py-2.5 px-3">SKU</th>
                              <th scope="col" className="py-2.5 px-3">Original Price (₹) *</th>
                              <th scope="col" className="py-2.5 px-3">Selling Price (₹) *</th>
                              <th scope="col" className="py-2.5 px-3">Stock *</th>
                              <th scope="col" className="py-2.5 px-3">Active</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#24242C] text-xs text-white">
                            {colorEntry.variants.map((variant) => {
                              const vErr =
                                cErr.variantErrors?.[variant.variantId] ||
                                cErr.variantErrors?.[variant.size] ||
                                {};
                              const previewSku =
                                variant.sku ||
                                buildBaseSku({
                                  categorySlugOrName: effectiveCatCode,
                                  productCode: effectiveProdCode,
                                  colorName: colorEntry.colorName,
                                  size: variant.size,
                                });

                              return (
                                <tr key={variant.variantId}>
                                  <th scope="row" className="py-2.5 px-3 font-semibold text-left text-white">
                                    {variant.size}
                                  </th>
                                  <td className="py-2.5 px-3 font-mono text-[11px]">
                                    {variant.isPersisted ? (
                                      <span className="border border-[#D4AF37]/40 bg-[#18181F] text-[#D4AF37] px-2 py-0.5">
                                        {variant.sku}
                                      </span>
                                    ) : (
                                      <span className="text-neutral-400" title="Auto-generated atomically on save">
                                        Auto: {previewSku}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <input
                                      type="number"
                                      min="1"
                                      step="1"
                                      aria-label={`Original price for ${colorEntry.colorName} ${variant.size}`}
                                      aria-invalid={Boolean(vErr.originalPrice)}
                                      value={variant.originalPrice}
                                      onChange={(e) =>
                                        updateVariantField(colorEntry.colorId, variant.variantId, {
                                          originalPrice: e.target.value,
                                        })
                                      }
                                      placeholder="999"
                                      className="w-28 min-h-9 border border-[#2F2F3A] bg-[#18181F] px-2 text-xs text-white focus:border-[#D4AF37]"
                                    />
                                    {vErr.originalPrice ? (
                                      <p className="text-[11px] text-red-300 font-medium mt-0.5">
                                        {vErr.originalPrice}
                                      </p>
                                    ) : null}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <input
                                      type="number"
                                      min="1"
                                      step="1"
                                      aria-label={`Selling price for ${colorEntry.colorName} ${variant.size}`}
                                      aria-invalid={Boolean(vErr.sellingPrice)}
                                      value={variant.sellingPrice}
                                      onChange={(e) =>
                                        updateVariantField(colorEntry.colorId, variant.variantId, {
                                          sellingPrice: e.target.value,
                                        })
                                      }
                                      placeholder="799"
                                      className="w-28 min-h-9 border border-[#2F2F3A] bg-[#18181F] px-2 text-xs text-white focus:border-[#D4AF37]"
                                    />
                                    {vErr.sellingPrice ? (
                                      <p className="text-[11px] text-red-300 font-medium mt-0.5">
                                        {vErr.sellingPrice}
                                      </p>
                                    ) : null}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      aria-label={`Stock quantity for ${colorEntry.colorName} ${variant.size}`}
                                      aria-invalid={Boolean(vErr.stockQuantity)}
                                      value={variant.stockQuantity}
                                      onChange={(e) =>
                                        updateVariantField(colorEntry.colorId, variant.variantId, {
                                          stockQuantity: e.target.value,
                                        })
                                      }
                                      className="w-24 min-h-9 border border-[#2F2F3A] bg-[#18181F] px-2 text-xs font-mono text-white focus:border-[#D4AF37]"
                                    />
                                    {vErr.stockQuantity ? (
                                      <p className="text-[11px] text-red-300 font-medium mt-0.5">
                                        {vErr.stockQuantity}
                                      </p>
                                    ) : null}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <input
                                      type="checkbox"
                                      aria-label={`Active status for ${colorEntry.colorName} ${variant.size}`}
                                      checked={variant.isActive !== false}
                                      onChange={(e) =>
                                        updateVariantField(colorEntry.colorId, variant.variantId, {
                                          isActive: e.target.checked,
                                        })
                                      }
                                      className="h-4 w-4 accent-[#D4AF37] cursor-pointer"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#272730] pt-5">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="min-h-12 border border-[#383846] bg-[#18181F] px-5 text-xs font-medium tracking-[0.16em] uppercase text-white hover:border-white disabled:opacity-40 transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || anyColorUploading}
          className="min-h-12 bg-[#D4AF37] px-7 text-xs font-semibold tracking-[0.18em] uppercase text-[#070709] hover:bg-[#E6C35A] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {anyColorUploading
            ? 'Waiting for Uploads...'
            : saving
              ? 'Saving Catalog...'
              : isEditing
                ? 'Save Changes'
                : 'Create Product'}
        </button>
      </div>
    </form>
  );
}
