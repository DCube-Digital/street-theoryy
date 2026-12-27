import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../config/firebase';
import {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
  UPLOAD_TIMEOUT_MS,
  buildCloudinaryUploadEndpoint,
  isCloudinaryConfigured,
  validateCloudinaryConfig,
} from '../config/store';
import { STORAGE_PATHS } from '../utils/roles';
import { validateImageFile } from '../utils/validation';

const inFlightUploads = new Map();

function createUploadError(message, code = 'upload/failed', isRetryable = true) {
  const err = new Error(message);
  err.code = code;
  err.isRetryable = isRetryable;
  return err;
}

export function getFileSignature(file) {
  if (!file) return '';
  return `${file.name || 'unnamed'}::${Number(file.size) || 0}::${Number(file.lastModified) || 0}`;
}

export function getActiveUploadCount() {
  return inFlightUploads.size;
}

function normalizeUploadOptions(onProgressOrOptions) {
  if (typeof onProgressOrOptions === 'function') {
    return { onProgress: onProgressOrOptions };
  }
  return onProgressOrOptions && typeof onProgressOrOptions === 'object'
    ? onProgressOrOptions
    : {};
}

function generateUniqueId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function getSafeExtension(file) {
  const fromName = (file.name || '').split('.').pop()?.toLowerCase();
  if (fromName && ['jpg', 'jpeg', 'png', 'webp'].includes(fromName)) {
    return fromName;
  }
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

function formatStorageUploadError(error) {
  const code = error?.code || '';
  if (code === 'storage/unauthorized') {
    return 'Permission denied by Firebase Storage Rules. Ensure storage.rules is published and your admin account is verified.';
  }

  if (code === 'storage/unknown') {
    let detail = '';
    if (typeof error?.serverResponse === 'string' && error.serverResponse.trim()) {
      try {
        const parsed = JSON.parse(error.serverResponse);
        detail = parsed?.error?.message || '';
      } catch {
        detail = error.serverResponse.trim();
      }
    }
    return detail
      ? `Firebase Storage error: ${detail}`
      : 'Firebase Storage is unavailable on the Spark free plan. Add free Cloudinary keys (VITE_CLOUDINARY_CLOUD_NAME & VITE_CLOUDINARY_UPLOAD_PRESET) in .env to upload files, or paste an https:// image URL below.';
  }

  return error?.message || 'Image upload failed. Please try again.';
}

function formatCloudinaryServerError(status, rawMessage, cloudName, uploadPreset) {
  const msg = String(rawMessage || '').trim();
  if (status === 404 || /invalid cloud_name|cloud_name.*not found/i.test(msg)) {
    return createUploadError(
      `Cloudinary cloud name "${cloudName}" was not found. Verify VITE_CLOUDINARY_CLOUD_NAME in .env.`,
      'upload/invalid-config',
      false,
    );
  }

  if (/upload preset/i.test(msg) || /whitelisted for unsigned/i.test(msg)) {
    return createUploadError(
      `Cloudinary upload preset "${uploadPreset}" is invalid or not Unsigned. In Cloudinary Settings -> Upload -> Upload presets, set Signing Mode to Unsigned.`,
      'upload/invalid-config',
      false,
    );
  }

  if (status === 413 || /file size too large/i.test(msg)) {
    return createUploadError(
      'Image exceeds the allowed upload size limit (max 5 MB). Choose a smaller image.',
      'upload/validation-error',
      false,
    );
  }

  return createUploadError(
    msg || `Cloudinary upload failed (HTTP ${status || 'unknown'}). Please try again.`,
    'upload/cloudinary-error',
    status >= 500 || status === 429 || status === 408 || !status,
  );
}

export function uploadToCloudinary(folder, file, onProgressOrOptions = {}) {
  const {
    onProgress,
    signal,
    timeoutMs = UPLOAD_TIMEOUT_MS,
    cloudName = CLOUDINARY_CLOUD_NAME,
    uploadPreset = CLOUDINARY_UPLOAD_PRESET,
    xhrFactory = () => new XMLHttpRequest(),
    isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  } = normalizeUploadOptions(onProgressOrOptions);

  const configError = validateCloudinaryConfig({ cloudName, uploadPreset });
  if (configError) {
    return Promise.reject(createUploadError(configError, 'upload/invalid-config', false));
  }

  if (!isOnline) {
    return Promise.reject(
      createUploadError(
        'You appear to be offline. Reconnect to the internet and click Retry.',
        'upload/offline',
        true,
      ),
    );
  }

  if (signal?.aborted) {
    return Promise.reject(createUploadError('Image upload was cancelled.', 'upload/aborted', false));
  }

  const endpoint = buildCloudinaryUploadEndpoint(cloudName);
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);
  formData.append('folder', folder);

  return new Promise((resolve, reject) => {
    const xhr = xhrFactory();
    let settled = false;

    const cleanupSignal = () => {
      if (signal && typeof signal.removeEventListener === 'function') {
        signal.removeEventListener('abort', handleAbort);
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanupSignal();
      reject(err);
    };

    const succeed = (result) => {
      if (settled) return;
      settled = true;
      cleanupSignal();
      resolve(result);
    };

    const handleAbort = () => {
      if (typeof xhr.abort === 'function') {
        xhr.abort();
      }
      fail(createUploadError('Image upload was cancelled.', 'upload/aborted', false));
    };

    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.open('POST', endpoint);
    xhr.timeout = timeoutMs;

    if (xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0 && typeof onProgress === 'function') {
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
          if (typeof onProgress === 'function') {
            onProgress(100);
          }
          succeed({
            imageURL: data.secure_url,
            imageUrl: data.secure_url,
            publicId: typeof data.public_id === 'string' ? data.public_id : '',
            storagePath: '',
          });
        } else {
          fail(
            formatCloudinaryServerError(
              xhr.status,
              data?.error?.message,
              cloudName,
              uploadPreset,
            ),
          );
        }
      } catch {
        fail(
          createUploadError(
            'Unexpected response from Cloudinary upload server. Click Retry to try again.',
            'upload/invalid-response',
            true,
          ),
        );
      }
    };

    xhr.ontimeout = () => {
      const seconds = Math.round(timeoutMs / 1000);
      fail(
        createUploadError(
          `Upload to Cloudinary timed out after ${seconds}s (ERR_CONNECTION_TIMED_OUT). Check your internet, VPN, or firewall access to api.cloudinary.com and click Retry, or paste an https:// image URL.`,
          'upload/timeout',
          true,
        ),
      );
    };

    xhr.onerror = () => {
      fail(
        createUploadError(
          'Could not reach Cloudinary (api.cloudinary.com) — connection timed out or blocked (ERR_CONNECTION_TIMED_OUT). Verify your network/VPN/firewall and click Retry, or paste an https:// image URL.',
          'upload/network-error',
          true,
        ),
      );
    };

    xhr.onabort = () => {
      fail(createUploadError('Image upload was cancelled.', 'upload/aborted', false));
    };

    xhr.send(formData);
  });
}

function uploadImageToStorage(storagePath, file, { onProgress, signal } = {}) {
  if (!storage) {
    return Promise.reject(
      createUploadError(
        'No image upload provider is configured. Add free Cloudinary keys in .env or paste an https:// image URL.',
        'upload/invalid-config',
        false,
      ),
    );
  }

  if (signal?.aborted) {
    return Promise.reject(createUploadError('Image upload was cancelled.', 'upload/aborted', false));
  }

  const storageRef = ref(storage, storagePath);
  const metadata = {
    contentType: file.type || 'image/jpeg',
  };

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, metadata);
    let settled = false;

    const cleanupSignal = () => {
      if (signal && typeof signal.removeEventListener === 'function') {
        signal.removeEventListener('abort', handleAbort);
      }
    };

    const handleAbort = () => {
      if (typeof task.cancel === 'function') {
        task.cancel();
      }
      if (!settled) {
        settled = true;
        cleanupSignal();
        reject(createUploadError('Image upload was cancelled.', 'upload/aborted', false));
      }
    };

    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && typeof onProgress === 'function') {
          const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(percent);
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanupSignal();
        reject(createUploadError(formatStorageUploadError(error), error?.code || 'upload/storage-error', true));
      },
      async () => {
        try {
          const imageURL = await getDownloadURL(task.snapshot.ref);
          if (!settled) {
            settled = true;
            cleanupSignal();
            resolve({ imageURL, imageUrl: imageURL, publicId: storagePath, storagePath });
          }
        } catch (err) {
          if (!settled) {
            settled = true;
            cleanupSignal();
            reject(err);
          }
        }
      },
    );
  });
}

async function runDeduplicatedUpload(folder, file, executor) {
  const flightKey = `${folder}::${getFileSignature(file)}`;
  if (inFlightUploads.has(flightKey)) {
    throw createUploadError(
      `"${file.name}" is already uploading. Wait for the current upload to finish.`,
      'upload/duplicate-in-flight',
      false,
    );
  }

  const uploadPromise = executor();
  inFlightUploads.set(flightKey, uploadPromise);
  try {
    return await uploadPromise;
  } finally {
    inFlightUploads.delete(flightKey);
  }
}

export async function uploadProductImage(productId, file, onProgressOrOptions) {
  return uploadColorImage(productId, 'default', file, onProgressOrOptions);
}

export async function uploadColorImage(productId, colorId, file, onProgressOrOptions) {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw createUploadError(validationError, 'upload/validation-error', false);
  }

  const options = normalizeUploadOptions(onProgressOrOptions);
  const useCloudinary = options.useCloudinary ?? isCloudinaryConfigured;
  const folder = `street-theoryy/${STORAGE_PATHS.PRODUCTS}/${productId}/${colorId}`;
  const imageId = generateUniqueId();

  return runDeduplicatedUpload(folder, file, async () => {
    if (useCloudinary) {
      const { imageURL, publicId, storagePath } = await uploadToCloudinary(folder, file, options);
      return {
        imageId,
        imageUrl: imageURL,
        imageURL,
        publicId: publicId || '',
        storagePath: storagePath || '',
      };
    }

    const ext = getSafeExtension(file);
    const storagePath = `${STORAGE_PATHS.PRODUCTS}/${productId}/${colorId}/${imageId}.${ext}`;
    const { imageURL } = await uploadImageToStorage(storagePath, file, options);

    return {
      imageId,
      imageUrl: imageURL,
      imageURL,
      publicId: storagePath,
      storagePath,
    };
  });
}

export async function uploadCategoryImage(categoryId, file, onProgressOrOptions) {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw createUploadError(validationError, 'upload/validation-error', false);
  }

  const options = normalizeUploadOptions(onProgressOrOptions);
  const useCloudinary = options.useCloudinary ?? isCloudinaryConfigured;
  const folder = `street-theoryy/${STORAGE_PATHS.CATEGORIES}/${categoryId}`;

  return runDeduplicatedUpload(folder, file, async () => {
    if (useCloudinary) {
      return uploadToCloudinary(folder, file, options);
    }

    const imageId = generateUniqueId();
    const ext = getSafeExtension(file);
    const storagePath = `${STORAGE_PATHS.CATEGORIES}/${categoryId}/${imageId}.${ext}`;
    return uploadImageToStorage(storagePath, file, options);
  });
}

export async function deleteStorageImage(storagePath) {
  if (!storage || !storagePath) return;

  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    if (err?.code === 'storage/object-not-found') {
      return;
    }
    throw err;
  }
}
