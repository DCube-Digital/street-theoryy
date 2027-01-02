import { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Trash2, X } from 'lucide-react';
import { createCategoryAdmin, updateCategoryAdmin } from '../../services/categoryService';
import { isValidHttpImageUrl, validateCategoryForm, validateImageFile } from '../../utils/validation';

export default function CategoryForm({
  initialCategory = null,
  existingCategories = [],
  onSaved,
  onCancel,
}) {
  const isEditing = Boolean(initialCategory);
  const fileInputRef = useRef(null);

  const [categoryName, setCategoryName] = useState(
    initialCategory?.categoryName || initialCategory?.name || '',
  );
  const [description, setDescription] = useState(initialCategory?.description || '');
  const [displayOrder, setDisplayOrder] = useState(
    initialCategory?.displayOrder !== undefined && initialCategory.displayOrder !== 999
      ? String(initialCategory.displayOrder)
      : String(existingCategories.length + 1),
  );
  const [isActive, setIsActive] = useState(initialCategory ? initialCategory.isActive : true);

  const [imageFile, setImageFile] = useState(null);
  const [imageUrlText, setImageUrlText] = useState(initialCategory?.imageUrl || '');
  const [previewUrl, setPreviewUrl] = useState(initialCategory?.imageUrl || '');
  const [removeImage, setRemoveImage] = useState(false);

  const isMountedRef = useRef(true);
  const uploadControllerRef = useRef(null);
  const submitLockRef = useRef(false);

  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      uploadControllerRef.current?.abort();
    };
  }, []);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;

    const validationMsg = validateImageFile(file);
    if (validationMsg) {
      setFieldErrors((prev) => ({ ...prev, image: validationMsg }));
      return;
    }

    setFieldErrors((prev) => ({ ...prev, image: '' }));
    setSubmitError('');
    setUploadFailed(false);
    setImageFile(file);
    setRemoveImage(false);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleImageUrlInput = (value) => {
    setImageUrlText(value);
    setImageFile(null);
    const trimmed = value.trim();
    if (!trimmed) {
      setPreviewUrl('');
      setRemoveImage(true);
      setFieldErrors((prev) => ({ ...prev, image: '' }));
      return;
    }
    setRemoveImage(false);
    if (isValidHttpImageUrl(trimmed)) {
      setPreviewUrl(trimmed);
      setFieldErrors((prev) => ({ ...prev, image: '' }));
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImageUrlText('');
    setPreviewUrl('');
    setRemoveImage(true);
    setFieldErrors((prev) => ({ ...prev, image: '' }));
  };

  const runCategorySubmit = async () => {
    if (saving || submitLockRef.current) return;

    setSubmitError('');
    setUploadFailed(false);
    const errors = validateCategoryForm(
      { categoryName, description, displayOrder },
      existingCategories,
      initialCategory?.categoryId || null,
    );
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const trimmedUrl = imageUrlText.trim();
    if (!imageFile && trimmedUrl && !isValidHttpImageUrl(trimmedUrl)) {
      setFieldErrors({
        image: 'Enter a valid image URL starting with https:// or http:// (or leave blank).',
      });
      return;
    }

    submitLockRef.current = true;
    setSaving(true);
    setUploadProgress(0);
    uploadControllerRef.current?.abort();
    const controller = new AbortController();
    uploadControllerRef.current = controller;

    const uploadOptions = {
      signal: controller.signal,
      onProgress: (pct) => {
        if (isMountedRef.current) setUploadProgress(pct);
      },
    };

    try {
      const resolvedUrl = !imageFile ? trimmedUrl : initialCategory?.imageUrl || '';
      if (isEditing) {
        await updateCategoryAdmin(
          initialCategory.categoryId,
          {
            categoryName,
            description,
            displayOrder,
            isActive,
            imageFile,
            existingImageUrl: resolvedUrl,
            existingStoragePath: initialCategory.storagePath || '',
            removeImage: removeImage || (!imageFile && !trimmedUrl),
          },
          existingCategories,
          uploadOptions,
        );
      } else {
        await createCategoryAdmin(
          {
            categoryName,
            description,
            displayOrder,
            isActive,
            imageFile,
            imageUrl: resolvedUrl,
          },
          existingCategories,
          uploadOptions,
        );
      }

      if (isMountedRef.current) {
        onSaved?.(isEditing ? 'Category updated successfully.' : 'Category created successfully.');
      }
    } catch (err) {
      if (!isMountedRef.current || err?.code === 'upload/aborted') return;
      if (imageFile) {
        setUploadFailed(true);
      }
      setSubmitError(err?.message || 'Unable to save category.');
    } finally {
      submitLockRef.current = false;
      uploadControllerRef.current = null;
      if (isMountedRef.current) {
        setSaving(false);
        setUploadProgress(0);
      }
    }
  };

  const handleCancel = () => {
    uploadControllerRef.current?.abort();
    onCancel?.();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    await runCategorySubmit();
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="category-form-heading"
      className="border border-[#272730] bg-[#111115] p-6 space-y-5"
    >
      <div className="flex items-center justify-between border-b border-[#272730] pb-4">
        <div>
          <p className="text-[11px] tracking-[0.2em] uppercase text-[#D4AF37]">
            {isEditing ? `Editing ${initialCategory.categoryName || initialCategory.name}` : 'New Category'}
          </p>
          <h2 id="category-form-heading" className="text-lg font-medium tracking-[0.1em] uppercase text-white">
            {isEditing ? 'Edit Category' : 'Add Category'}
          </h2>
        </div>

        <button
          type="button"
          onClick={handleCancel}
          aria-label="Close category form"
          className="inline-flex h-9 w-9 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-white transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {submitError ? (
        <div
          role="alert"
          className="border border-red-500/60 bg-red-950/40 p-3 text-xs text-red-200 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{submitError}</span>
          {uploadFailed && imageFile ? (
            <button
              type="button"
              disabled={saving}
              onClick={runCategorySubmit}
              className="inline-flex items-center gap-1.5 bg-[#D4AF37] text-[#070709] px-3 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase hover:bg-[#E6C35A] cursor-pointer shrink-0"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Retry Upload</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="space-y-1.5">
          <label
            htmlFor="cat-name"
            className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
          >
            Category Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="cat-name"
            name="categoryName"
            type="text"
            required
            maxLength={80}
            aria-invalid={Boolean(fieldErrors.categoryName)}
            aria-describedby={fieldErrors.categoryName ? 'cat-name-error' : undefined}
            value={categoryName}
            onChange={(e) => {
              setCategoryName(e.target.value);
              if (fieldErrors.categoryName) setFieldErrors((p) => ({ ...p, categoryName: '' }));
            }}
            placeholder="e.g. Outerwear"
            className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
          />
          {fieldErrors.categoryName ? (
            <p id="cat-name-error" className="text-xs text-red-300 font-medium">
              {fieldErrors.categoryName}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="cat-display-order"
            className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
          >
            Display Order
          </label>
          <input
            id="cat-display-order"
            name="displayOrder"
            type="number"
            min="0"
            max="9999"
            step="1"
            aria-invalid={Boolean(fieldErrors.displayOrder)}
            aria-describedby={fieldErrors.displayOrder ? 'cat-order-error' : undefined}
            value={displayOrder}
            onChange={(e) => {
              setDisplayOrder(e.target.value);
              if (fieldErrors.displayOrder) setFieldErrors((p) => ({ ...p, displayOrder: '' }));
            }}
            className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white focus:border-[#D4AF37]"
          />
          {fieldErrors.displayOrder ? (
            <p id="cat-order-error" className="text-xs text-red-300 font-medium">
              {fieldErrors.displayOrder}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="cat-status"
            className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
          >
            Status
          </label>
          <select
            id="cat-status"
            name="isActive"
            value={isActive ? 'active' : 'inactive'}
            onChange={(e) => setIsActive(e.target.value === 'active')}
            className="w-full min-h-12 border border-[#2F2F3A] bg-[#18181F] px-3 text-sm text-white focus:border-[#D4AF37] cursor-pointer"
          >
            <option value="active" className="bg-[#111115]">Active</option>
            <option value="inactive" className="bg-[#111115]">Inactive</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="cat-description"
          className="block text-xs font-medium tracking-[0.16em] uppercase text-white"
        >
          Category Description
        </label>
        <textarea
          id="cat-description"
          name="description"
          rows={3}
          maxLength={500}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (fieldErrors.description) setFieldErrors((p) => ({ ...p, description: '' }));
          }}
          placeholder="Short description shown in storefront category navigation..."
          className="w-full border border-[#2F2F3A] bg-[#18181F] p-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
        />
        {fieldErrors.description ? (
          <p className="text-xs text-red-300 font-medium">{fieldErrors.description}</p>
        ) : null}
      </div>

      {/* Optional Category Image */}
      <div className="space-y-2.5">
        <span className="block text-xs font-medium tracking-[0.16em] uppercase text-white">
          Category Image (Optional)
        </span>
        <div className="flex flex-wrap items-center gap-4">
          {previewUrl ? (
            <div className="relative h-24 w-24 border border-[#2F2F3A] bg-[#18181F] overflow-hidden">
              <img src={previewUrl} alt="Category preview" className="h-full w-full object-cover" />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 min-h-11 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>{previewUrl ? 'Replace Image' : 'Upload Image'}</span>
            </button>

            {previewUrl ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleRemoveImage}
                className="inline-flex items-center gap-1.5 min-h-11 border border-[#383846] bg-[#18181F] px-3 text-xs uppercase tracking-[0.12em] text-neutral-300 hover:border-red-400 hover:bg-red-950/40 hover:text-red-200 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        <div className="space-y-1 max-w-md">
          <label
            htmlFor="cat-image-url"
            className="block text-[11px] tracking-[0.14em] uppercase text-neutral-400"
          >
            Or Paste Image URL (Free Plan Alternative)
          </label>
          <input
            id="cat-image-url"
            name="imageUrl"
            type="url"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={saving}
            value={imageUrlText}
            onChange={(e) => handleImageUrlInput(e.target.value)}
            placeholder="https://..."
            className="w-full min-h-11 border border-[#2F2F3A] bg-[#18181F] px-3 text-xs text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
          />
        </div>

        {saving && imageFile ? (
          <div className="border border-[#272730] bg-[#18181F] p-3 max-w-md space-y-1.5">
            <div className="flex items-center justify-between text-xs text-white">
              <span>Uploading category image...</span>
              <span className="font-mono text-[#D4AF37]">{uploadProgress}%</span>
            </div>
            <div className="h-1.5 w-full bg-[#272730]">
              <div
                className="h-full bg-[#D4AF37] transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        ) : null}
        {fieldErrors.image ? <p className="text-xs text-red-300 font-medium">{fieldErrors.image}</p> : null}
      </div>

      <div className="flex justify-end gap-3 border-t border-[#272730] pt-4">
        <button
          type="button"
          onClick={handleCancel}
          className="min-h-11 border border-[#383846] bg-[#18181F] px-5 text-xs font-medium tracking-[0.14em] uppercase text-white hover:border-white transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 bg-[#D4AF37] px-6 text-xs font-semibold tracking-[0.16em] uppercase text-[#070709] hover:bg-[#E6C35A] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {saving ? 'Saving...' : isEditing ? 'Save Category' : 'Create Category'}
        </button>
      </div>
    </form>
  );
}
