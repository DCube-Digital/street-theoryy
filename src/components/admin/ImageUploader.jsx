import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { isCloudinaryConfigured, validateCloudinaryConfig } from '../../config/store';
import {
  deleteStorageImage,
  getFileSignature,
  uploadColorImage,
} from '../../services/imageService';
import { isValidHttpImageUrl, validateImageFile } from '../../utils/validation';

function generateUrlImageId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return `url${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function formatBytesLabel(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function ImageUploader({
  productId,
  colorId = 'default',
  colorName = 'Product',
  images = [],
  onChange,
  onUploadStateChange = null,
  disabled = false,
  error = '',
}) {
  const inputId = useId();
  const addInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const replaceTargetIdRef = useRef(null);

  const imagesRef = useRef(images);

  const isMountedRef = useRef(true);
  const uploadLockRef = useRef(false);
  const onUploadStateChangeRef = useRef(onUploadStateChange);
  const activeControllersRef = useRef(new Map());
  const uploadedSignaturesRef = useRef(new Set());
  const imageSignaturesMapRef = useRef(new Map());
  const queuePreviewUrlsRef = useRef(new Set());

  const [uploadQueue, setUploadQueue] = useState([]);
  const [busyImageId, setBusyImageId] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');

  const uploadingTasks = uploadQueue.filter(
    (item) => item.status === 'queued' || item.status === 'uploading',
  );
  const failedTasks = uploadQueue.filter((item) => item.status === 'failed');
  const isUploading = uploadingTasks.length > 0 || Boolean(busyImageId);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    onUploadStateChangeRef.current = onUploadStateChange;
  }, [onUploadStateChange]);

  useEffect(() => {
    isMountedRef.current = true;
    const controllers = activeControllersRef.current;
    const previewUrls = queuePreviewUrlsRef.current;

    return () => {
      isMountedRef.current = false;
      controllers.forEach((controller) => controller.abort());
      controllers.clear();
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.clear();
    };
  }, []);

  useEffect(() => {
    onUploadStateChangeRef.current?.(
      {
        isUploading,
        hasFailedUploads: failedTasks.length > 0,
        activeCount: uploadingTasks.length,
        failedCount: failedTasks.length,
      },
      colorId,
    );
  }, [colorId, isUploading, failedTasks.length, uploadingTasks.length]);

  const cloudinaryWarning = isCloudinaryConfigured ? validateCloudinaryConfig() : null;

  const removeQueueItem = (itemId, revokePreview = true) => {
    setUploadQueue((prev) => {
      const target = prev.find((q) => q.id === itemId);
      if (revokePreview && target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        queuePreviewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((q) => q.id !== itemId);
    });
  };

  const runQueueBatch = async (tasksToRun) => {
    if (uploadLockRef.current || tasksToRun.length === 0) return;
    uploadLockRef.current = true;

    try {
      for (const task of tasksToRun) {
        if (!isMountedRef.current) break;

        if (imagesRef.current.length >= 10) {
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.id === task.id
                ? {
                    ...q,
                    status: 'failed',
                    progress: 0,
                    error: 'Maximum 10 images reached for this color.',
                  }
                : q,
            ),
          );
          continue;
        }

        const controller = new AbortController();
        activeControllersRef.current.set(task.id, controller);

        setUploadQueue((prev) =>
          prev.map((q) =>
            q.id === task.id ? { ...q, status: 'uploading', progress: 0, error: '' } : q,
          ),
        );

        try {
          const uploaded = await uploadColorImage(productId, colorId, task.file, {
            signal: controller.signal,
            onProgress: (pct) => {
              if (!isMountedRef.current) return;
              setUploadQueue((prev) =>
                prev.map((q) => (q.id === task.id ? { ...q, progress: pct } : q)),
              );
            },
          });

          if (!isMountedRef.current) break;

          const currentImages = imagesRef.current;
          const newItem = {
            imageId: uploaded.imageId,
            imageUrl: uploaded.imageUrl || uploaded.imageURL,
            imageURL: uploaded.imageUrl || uploaded.imageURL,
            publicId: uploaded.publicId || uploaded.storagePath || '',
            storagePath: uploaded.storagePath || '',
            altText: `${colorName} view ${currentImages.length + 1}`,
            displayOrder: currentImages.length + 1,
            isPrimary: currentImages.length === 0,
          };

          const nextImages = [...currentImages, newItem];
          imagesRef.current = nextImages;
          uploadedSignaturesRef.current.add(task.fileSignature);
          imageSignaturesMapRef.current.set(newItem.imageId, task.fileSignature);

          onChange(nextImages);
          removeQueueItem(task.id);
        } catch (err) {
          if (!isMountedRef.current) break;

          if (err?.code === 'upload/aborted') {
            removeQueueItem(task.id);
            continue;
          }

          setUploadQueue((prev) =>
            prev.map((q) =>
              q.id === task.id
                ? {
                    ...q,
                    status: 'failed',
                    progress: 0,
                    error: err?.message || 'Image upload failed. Click Retry to try again.',
                  }
                : q,
            ),
          );
        } finally {
          activeControllersRef.current.delete(task.id);
        }
      }
    } finally {
      uploadLockRef.current = false;
    }
  };

  const handleFilesSelected = async (fileList) => {
    const files = Array.from(fileList || []);
    if (addInputRef.current) {
      addInputRef.current.value = '';
    }
    if (files.length === 0) return;

    if (uploadLockRef.current || isUploading) {
      setUploadError('An upload is already in progress for this color. Wait for it to finish.');
      return;
    }

    setUploadError('');

    if (cloudinaryWarning) {
      setUploadError(cloudinaryWarning);
      return;
    }

    const usedSlots = imagesRef.current.length + uploadQueue.length;
    const remainingSlots = Math.max(0, 10 - usedSlots);
    if (remainingSlots === 0) {
      setUploadError('Maximum 10 images are allowed per color.');
      return;
    }

    const candidates = files.slice(0, remainingSlots);
    const seenBatchSignatures = new Set();
    const validTasks = [];
    const skippedMessages = [];

    for (const file of candidates) {
      const validationMsg = validateImageFile(file);
      if (validationMsg) {
        skippedMessages.push(validationMsg);
        continue;
      }

      const signature = getFileSignature(file);
      const alreadyUploaded = uploadedSignaturesRef.current.has(signature);
      const alreadyInQueue = uploadQueue.some((q) => q.fileSignature === signature);

      if (seenBatchSignatures.has(signature) || alreadyUploaded || alreadyInQueue) {
        skippedMessages.push(`"${file.name}" is already uploaded or queued.`);
        continue;
      }

      seenBatchSignatures.add(signature);
      const previewUrl = URL.createObjectURL(file);
      queuePreviewUrlsRef.current.add(previewUrl);

      validTasks.push({
        id: generateUrlImageId(),
        file,
        fileSignature: signature,
        fileName: file.name,
        fileSize: file.size,
        previewUrl,
        progress: 0,
        status: 'queued',
        error: '',
      });
    }

    if (files.length > remainingSlots) {
      skippedMessages.push(`Only ${remainingSlots} more image slot(s) available (max 10 per color).`);
    }

    if (skippedMessages.length > 0) {
      setUploadError(skippedMessages.join(' '));
    }

    if (validTasks.length === 0) return;

    setUploadQueue((prev) => [...prev, ...validTasks]);
    await runQueueBatch(validTasks);
  };

  const handleRetryTask = async (taskId) => {
    if (uploadLockRef.current || isUploading) {
      setUploadError('Wait for the active upload to finish before retrying.');
      return;
    }

    const target = uploadQueue.find((q) => q.id === taskId && q.status === 'failed');
    if (!target) return;
    setUploadError('');
    await runQueueBatch([target]);
  };

  const handleRetryAllFailed = async () => {
    if (uploadLockRef.current || isUploading) {
      setUploadError('Wait for the active upload to finish before retrying.');
      return;
    }

    const failed = uploadQueue.filter((q) => q.status === 'failed');
    if (failed.length === 0) return;
    setUploadError('');
    await runQueueBatch(failed);
  };

  const handleCancelUpload = (taskId) => {
    const controller = activeControllersRef.current.get(taskId);
    if (controller) {
      controller.abort();
      activeControllersRef.current.delete(taskId);
    }
    removeQueueItem(taskId);
  };

  const handleAddImageUrl = () => {
    if (isUploading || disabled) return;
    const trimmed = imageUrlInput.trim();
    setUploadError('');

    if (images.length >= 10) {
      setUploadError('Maximum 10 images are allowed per color.');
      return;
    }

    if (!isValidHttpImageUrl(trimmed)) {
      setUploadError('Enter a valid image URL starting with https:// or http:// (max 2048 chars).');
      return;
    }

    const normalizedUrl = trimmed.replace(/^https?:\/\//i, (m) => m.toLowerCase());
    if (images.some((img) => (img.imageUrl || img.imageURL) === normalizedUrl)) {
      setUploadError('This image URL has already been added for this color.');
      return;
    }

    const newItem = {
      imageId: generateUrlImageId(),
      imageUrl: normalizedUrl,
      imageURL: normalizedUrl,
      publicId: '',
      storagePath: '',
      altText: `${colorName} view ${images.length + 1}`,
      displayOrder: images.length + 1,
      isPrimary: images.length === 0,
    };

    const nextImages = [...images, newItem];
    setImageUrlInput('');
    onChange(nextImages);
  };

  const handleTriggerReplace = (imageId) => {
    if (isUploading || disabled) return;
    replaceTargetIdRef.current = imageId;
    replaceInputRef.current?.click();
  };

  const handleReplaceFileSelected = async (event) => {
    const file = event.target.files?.[0];
    const targetId = replaceTargetIdRef.current;
    replaceTargetIdRef.current = null;
    if (replaceInputRef.current) replaceInputRef.current.value = '';
    if (!file || !targetId) return;

    if (isUploading || uploadLockRef.current) {
      setUploadError('Wait for the current upload to complete before replacing an image.');
      return;
    }

    const validationMsg = validateImageFile(file);
    if (validationMsg) {
      setUploadError(validationMsg);
      return;
    }

    const oldTarget = images.find((img) => img.imageId === targetId);
    if (!oldTarget) return;

    setUploadError('');
    setBusyImageId(targetId);

    const controller = new AbortController();
    const controllerKey = `replace-${targetId}`;
    activeControllersRef.current.set(controllerKey, controller);

    try {
      const uploaded = await uploadColorImage(productId, colorId, file, {
        signal: controller.signal,
      });

      if (!isMountedRef.current) return;

      const nextSig = getFileSignature(file);
      const oldSig = imageSignaturesMapRef.current.get(targetId);
      if (oldSig) {
        uploadedSignaturesRef.current.delete(oldSig);
        imageSignaturesMapRef.current.delete(targetId);
      }
      uploadedSignaturesRef.current.add(nextSig);
      imageSignaturesMapRef.current.set(uploaded.imageId, nextSig);

      const nextImages = images.map((img) =>
        img.imageId === targetId
          ? {
              ...img,
              imageId: uploaded.imageId,
              imageUrl: uploaded.imageUrl || uploaded.imageURL,
              imageURL: uploaded.imageUrl || uploaded.imageURL,
              publicId: uploaded.publicId || '',
              storagePath: uploaded.storagePath || '',
            }
          : img,
      );

      onChange(nextImages);

      if (oldTarget.storagePath && oldTarget.storagePath !== uploaded.storagePath) {
        await deleteStorageImage(oldTarget.storagePath).catch(() => {});
      }
    } catch (err) {
      if (err?.code !== 'upload/aborted') {
        setUploadError(err?.message || 'Unable to replace image.');
      }
    } finally {
      activeControllersRef.current.delete(controllerKey);
      if (isMountedRef.current) {
        setBusyImageId('');
      }
    }
  };

  const handleDeleteImage = (targetImg) => {
    setUploadError('');
    const oldSig = imageSignaturesMapRef.current.get(targetImg.imageId);
    if (oldSig) {
      uploadedSignaturesRef.current.delete(oldSig);
      imageSignaturesMapRef.current.delete(targetImg.imageId);
    }

    const filtered = images.filter((img) => img.imageId !== targetImg.imageId);
    const normalized = filtered.map((img, idx) => ({
      ...img,
      isPrimary: targetImg.isPrimary ? idx === 0 : img.isPrimary,
      displayOrder: idx + 1,
    }));
    onChange(normalized);
  };

  const handleSetPrimary = (imageId) => {
    if (isUploading) return;
    setUploadError('');
    const nextImages = images.map((img) => ({
      ...img,
      isPrimary: img.imageId === imageId,
    }));
    nextImages.sort((a, b) => (a.isPrimary === b.isPrimary ? a.displayOrder - b.displayOrder : a.isPrimary ? -1 : 1));
    onChange(nextImages.map((img, idx) => ({ ...img, displayOrder: idx + 1 })));
  };

  const handleAltChange = (imageId, nextAlt) => {
    const nextImages = images.map((img) =>
      img.imageId === imageId ? { ...img, altText: nextAlt.slice(0, 200) } : img,
    );
    onChange(nextImages);
  };

  const totalCountWithQueue = images.length + uploadQueue.length;
  const activeUpload = uploadingTasks.find((t) => t.status === 'uploading') || uploadingTasks[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="block text-xs font-medium tracking-[0.16em] uppercase text-white">
            {colorName} Images <span aria-hidden="true">*</span>
          </span>
          <span className="block text-[11px] text-neutral-400 mt-0.5">
            Front, back, side, or close-up photos for {colorName} (max 5 MB, up to 10 images).
          </span>
        </div>

        <button
          type="button"
          disabled={disabled || isUploading || totalCountWithQueue >= 10}
          onClick={() => addInputRef.current?.click()}
          className="inline-flex items-center gap-2 min-h-10 border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-3.5 text-xs font-semibold tracking-[0.14em] uppercase text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#070709] transition-colors disabled:opacity-40 cursor-pointer"
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {activeUpload
              ? `Uploading (${activeUpload.progress}%)`
              : busyImageId
                ? 'Updating...'
                : 'Upload Files'}
          </span>
        </button>

        <input
          ref={addInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => handleFilesSelected(e.target.files)}
        />

        <input
          ref={replaceInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleReplaceFileSelected}
        />
      </div>

      {/* Image URL Input */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 flex items-center">
          <Link2
            className="h-4 w-4 text-neutral-400 absolute left-3 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor={`${inputId}-url`} className="visually-hidden">
            Add {colorName} image by URL
          </label>
          <input
            id={`${inputId}-url`}
            type="url"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={disabled || isUploading || images.length >= 10}
            value={imageUrlInput}
            onChange={(e) => setImageUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent?.isComposing) {
                e.preventDefault();
                handleAddImageUrl();
              }
            }}
            placeholder={`Paste ${colorName} image URL (https://...)`}
            className="w-full min-h-10 border border-[#2F2F3A] bg-[#18181F] pl-9 pr-3 text-xs text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
          />
        </div>
        <button
          type="button"
          disabled={disabled || isUploading || images.length >= 10 || !imageUrlInput.trim()}
          onClick={handleAddImageUrl}
          className="min-h-10 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors disabled:opacity-40 cursor-pointer"
        >
          Add URL
        </button>
      </div>

      {cloudinaryWarning ? (
        <div role="alert" className="border border-[#D4AF37]/50 bg-[#181610] p-3 text-xs text-[#E6C35A]">
          {cloudinaryWarning}
        </div>
      ) : null}

      {/* Upload Queue */}
      {uploadQueue.length > 0 ? (
        <div className="border border-[#272730] bg-[#18181F] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-white">
              Upload Queue ({uploadingTasks.length} pending · {failedTasks.length} failed)
            </span>
            {failedTasks.length > 0 && uploadingTasks.length === 0 ? (
              <button
                type="button"
                disabled={disabled || isUploading}
                onClick={handleRetryAllFailed}
                className="inline-flex items-center gap-1.5 bg-[#D4AF37] text-[#070709] px-3 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase hover:bg-[#E6C35A] transition-colors disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Retry All Failed</span>
              </button>
            ) : null}
          </div>

          <ul className="space-y-2">
            {uploadQueue.map((task) => (
              <li
                key={task.id}
                className="border border-[#2F2F3A] bg-[#111115] p-2.5 flex items-start gap-3"
              >
                <img
                  src={task.previewUrl}
                  alt={task.fileName}
                  className="h-12 w-10 border border-[#2F2F3A] object-cover shrink-0 bg-[#18181F]"
                />

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-white truncate">{task.fileName}</span>
                    <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                      {formatBytesLabel(task.fileSize)}
                    </span>
                  </div>

                  {task.status === 'uploading' ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-neutral-300">
                        <span>Uploading...</span>
                        <span className="font-mono text-[#D4AF37]">{task.progress}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#272730]">
                        <div
                          className="h-full bg-[#D4AF37] transition-all"
                          style={{ width: `${task.progress}%` }}
                        />
                      </div>
                    </div>
                  ) : task.status === 'queued' ? (
                    <p className="text-[11px] text-neutral-400">Queued...</p>
                  ) : (
                    <div className="flex items-start gap-1.5 text-[11px] text-red-300">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{task.error}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {task.status === 'failed' ? (
                    <button
                      type="button"
                      disabled={disabled || isUploading}
                      onClick={() => handleRetryTask(task.id)}
                      className="inline-flex items-center gap-1 border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#070709] transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => handleCancelUpload(task.id)}
                    aria-label={
                      task.status === 'uploading'
                        ? `Cancel upload for ${task.fileName}`
                        : `Dismiss ${task.fileName}`
                    }
                    className="inline-flex h-7 w-7 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-white transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {uploadError || error ? (
        <div role="alert" className="border border-red-500/60 bg-red-950/40 p-3 text-xs text-red-200">
          {uploadError || error}
        </div>
      ) : null}

      {images.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {images.map((img, index) => {
            const isBusy = busyImageId === img.imageId;
            const imgSrc = img.imageUrl || img.imageURL;
            return (
              <div
                key={img.imageId}
                className={`border bg-[#111115] flex flex-col ${
                  img.isPrimary ? 'border-2 border-[#D4AF37]' : 'border-[#272730]'
                }`}
              >
                <div className="relative aspect-[3/4] bg-[#18181F] overflow-hidden">
                  <img
                    src={imgSrc}
                    alt={img.altText || `${colorName} view ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                  {img.isPrimary ? (
                    <span className="absolute top-2 left-2 bg-[#D4AF37] text-[#070709] px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase">
                      Primary
                    </span>
                  ) : null}
                </div>

                <div className="p-2 border-t border-[#272730] space-y-2 bg-[#111115]">
                  <input
                    type="text"
                    value={img.altText || ''}
                    onChange={(e) => handleAltChange(img.imageId, e.target.value)}
                    placeholder="Alt text (e.g. Front View)"
                    aria-label={`Alt text for ${colorName} image ${index + 1}`}
                    className="w-full min-h-8 border border-[#2F2F3A] bg-[#18181F] px-2 text-[11px] text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <button
                      type="button"
                      disabled={disabled || isUploading || isBusy || img.isPrimary}
                      onClick={() => handleSetPrimary(img.imageId)}
                      title="Set as primary image"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] tracking-[0.12em] uppercase border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      <Star className="h-3 w-3" aria-hidden="true" />
                      <span>{img.isPrimary ? 'Main' : 'Primary'}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={disabled || isUploading || isBusy}
                        onClick={() => handleTriggerReplace(img.imageId)}
                        title="Replace image with file"
                        aria-label={`Replace ${colorName} image ${index + 1}`}
                        className="inline-flex h-7 w-7 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={disabled || isUploading || isBusy}
                        onClick={() => handleDeleteImage(img)}
                        title="Delete image"
                        aria-label={`Delete ${colorName} image ${index + 1}`}
                        className="inline-flex h-7 w-7 items-center justify-center border border-[#383846] bg-[#18181F] text-neutral-300 hover:border-red-400 hover:bg-red-950/50 hover:text-red-200 transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="border border-dashed border-[#383846] bg-[#18181F] p-4 text-center text-xs text-neutral-400">
          No photos added for {colorName} yet. Upload files or paste an image URL above.
        </div>
      )}
    </div>
  );
}
