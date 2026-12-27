function cleanEnvValue(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

function parseNonNegativeAmount(raw, fallback = 0, max = 100000) {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return fallback;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.min(max, Math.round(num * 100) / 100);
}

const env = import.meta.env || {};

export const WHATSAPP_ADMIN_PHONE = cleanEnvValue(env.VITE_WHATSAPP_ADMIN_PHONE).replace(
  /[^\d]/g,
  '',
);

export const CLOUDINARY_CLOUD_NAME = cleanEnvValue(env.VITE_CLOUDINARY_CLOUD_NAME);

export const CLOUDINARY_UPLOAD_PRESET = cleanEnvValue(env.VITE_CLOUDINARY_UPLOAD_PRESET);

export const isCloudinaryConfigured = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET,
);

export const UPLOAD_TIMEOUT_MS = 45000;

export function buildCloudinaryUploadEndpoint(cloudName = CLOUDINARY_CLOUD_NAME) {
  const cleanName = cleanEnvValue(cloudName);
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(cleanName)}/image/upload`;
}

export function validateCloudinaryConfig({
  cloudName = CLOUDINARY_CLOUD_NAME,
  uploadPreset = CLOUDINARY_UPLOAD_PRESET,
} = {}) {
  const cleanCloud = cleanEnvValue(cloudName);
  const cleanPreset = cleanEnvValue(uploadPreset);

  if (!cleanCloud || !cleanPreset) {
    return 'Cloudinary is not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env.';
  }

  if (!/^[a-z0-9_-]{2,64}$/i.test(cleanCloud)) {
    return `Invalid Cloudinary cloud name "${cleanCloud}". Set only the Cloud Name (e.g. "streettheoryy") in .env, not a URL.`;
  }

  if (/\s/.test(cleanPreset)) {
    return 'Invalid Cloudinary upload preset in .env. Remove spaces from VITE_CLOUDINARY_UPLOAD_PRESET.';
  }

  return null;
}

export const HERO_VIDEO_URL = cleanEnvValue(env.VITE_HERO_VIDEO_URL);

export const DELIVERY_CONFIG = Object.freeze({
  DELIVERY_CHARGE_INR: parseNonNegativeAmount(env.VITE_DELIVERY_CHARGE_INR, 0),
  FREE_SHIPPING_THRESHOLD_INR: parseNonNegativeAmount(env.VITE_FREE_SHIPPING_THRESHOLD_INR, 0),
  PAYMENT_METHOD: 'MANUAL UPI PAYMENT',
});

export function calculateDeliveryCharge(
  subtotal,
  {
    deliveryCharge = DELIVERY_CONFIG.DELIVERY_CHARGE_INR,
    freeThreshold = DELIVERY_CONFIG.FREE_SHIPPING_THRESHOLD_INR,
  } = {},
) {
  const safeSubtotal = Number(subtotal);
  const safeCharge = Number(deliveryCharge);
  if (!Number.isFinite(safeCharge) || safeCharge <= 0) return 0;
  const safeThreshold = Number(freeThreshold);
  if (Number.isFinite(safeThreshold) && safeThreshold > 0 && Number.isFinite(safeSubtotal) && safeSubtotal >= safeThreshold) {
    return 0;
  }
  return Math.round(safeCharge * 100) / 100;
}

export const STORE_INFO = Object.freeze({
  BRAND_NAME: 'STREET.THEORYY',
  TAGLINE: "Minimalist Architectural Men's Wear",
  CURRENCY_CODE: 'INR',
  DEFAULT_COUNTRY: 'India',
  PAYMENT_METHOD: 'MANUAL UPI PAYMENT',
  MAX_CART_ITEMS: 50,
  MAX_ITEM_QUANTITY: 99,
});
