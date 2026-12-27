import { GENDER_OPTIONS, STANDARD_SIZES } from './catalog';

export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per product/category image

export function isValidHttpImageUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed.length > 0 && trimmed.length <= 2048 && /^https?:\/\/[^\s]+$/i.test(trimmed);
}

export function isValidHexColor(hex) {
  if (typeof hex !== 'string') return false;
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex.trim());
}

export function validateImageFile(file) {
  if (!file) {
    return 'No file selected.';
  }

  const fileType = (file.type || '').toLowerCase();
  const fileName = (file.name || '').toLowerCase();
  const hasAllowedExtension = /\.(jpg|jpeg|png|webp)$/i.test(fileName);

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(fileType) && !hasAllowedExtension) {
    return `"${file.name}" is not a supported image format. Use JPG, JPEG, PNG, or WebP.`;
  }

  if (file.size <= 0) {
    return `"${file.name}" appears to be empty.`;
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 5 MB size limit.`;
  }

  return null;
}

export function validateProductForm(values, existingProducts = [], editingProductId = null) {
  const errors = {};

  const productName = typeof (values.productName ?? values.name) === 'string'
    ? (values.productName ?? values.name).trim()
    : '';
  if (!productName || productName.length > 120) {
    errors.productName = 'Product name is required (1 to 120 characters).';
  }

  const productCode = typeof values.productCode === 'string'
    ? values.productCode.trim().toUpperCase()
    : '';
  if (!/^[A-Z0-9]{2,12}$/.test(productCode)) {
    errors.productCode = 'Product code is required (2 to 12 uppercase letters/numbers, e.g. OVC).';
  } else {
    const duplicateCode = existingProducts.some(
      (prod) =>
        prod.productId !== editingProductId &&
        String(prod.productCode || '').trim().toUpperCase() === productCode,
    );
    if (duplicateCode) {
      errors.productCode = `Product code "${productCode}" is already used by another product.`;
    }
  }

  const description = typeof values.description === 'string' ? values.description.trim() : '';
  if (!description || description.length > 5000) {
    errors.description = 'Product description is required (max 5000 characters).';
  }

  if (!values.categoryId) {
    errors.categoryId = 'Please select an active category.';
  }

  if (!GENDER_OPTIONS.includes(values.gender)) {
    errors.gender = 'Please select Gender (Men, Women, or Unisex).';
  }

  const status = String(values.status || 'draft').toLowerCase();
  if (!['draft', 'active', 'inactive'].includes(status)) {
    errors.status = 'Status must be Draft, Active, or Inactive.';
  }

  // Validate colors & variants
  const colorsList = Array.isArray(values.colors) ? values.colors : [];
  if (colorsList.length === 0) {
    errors.colors = 'Add at least one product color with images and size variants.';
    return errors;
  }

  const seenColorNames = new Set();
  const colorErrors = {};
  let activeVariantCount = 0;

  for (const colorEntry of colorsList) {
    const entryErrors = {};
    const cName = typeof colorEntry.colorName === 'string' ? colorEntry.colorName.trim() : '';
    const cKey = cName.toLowerCase();

    if (!cName || cName.length > 50) {
      entryErrors.colorName = 'Color name is required (1 to 50 characters).';
    } else if (seenColorNames.has(cKey)) {
      entryErrors.colorName = `Duplicate color "${cName}" on the same product is not allowed.`;
    } else {
      seenColorNames.add(cKey);
    }

    if (!isValidHexColor(colorEntry.colorCode)) {
      entryErrors.colorCode = 'Enter a valid hexadecimal color code (e.g. #000000).';
    }

    const imgs = Array.isArray(colorEntry.images) ? colorEntry.images : [];
    if (imgs.length === 0) {
      entryErrors.images = `Upload or paste at least one image for "${cName || 'this color'}".`;
    } else {
      const invalidImg = imgs.find((img) => !isValidHttpImageUrl(img.imageUrl || img.imageURL));
      if (invalidImg) {
        entryErrors.images = 'Every color image must have a valid https:// or http:// URL.';
      }
    }

    const variants = Array.isArray(colorEntry.variants) ? colorEntry.variants : [];
    if (variants.length === 0) {
      entryErrors.variants = `Select at least one size variant for "${cName || 'this color'}".`;
    } else {
      const seenSizes = new Set();
      const variantErrors = {};
      for (const variant of variants) {
        const vErr = {};
        const sz = String(variant.size || '').trim();
        if (!sz || !STANDARD_SIZES.includes(sz)) {
          vErr.size = 'Size must be from the configured size list.';
        } else if (seenSizes.has(sz)) {
          vErr.size = `Duplicate size "${sz}" for "${cName || 'color'}".`;
        } else {
          seenSizes.add(sz);
        }

        const origPrice = Number(variant.originalPrice);
        if (!Number.isFinite(origPrice) || origPrice <= 0 || origPrice > 1000000) {
          vErr.originalPrice = 'Original price must be > 0 (max 1,000,000).';
        }

        const sellPrice = Number(variant.sellingPrice);
        if (!Number.isFinite(sellPrice) || sellPrice <= 0 || sellPrice > 1000000) {
          vErr.sellingPrice = 'Selling price must be > 0.';
        } else if (Number.isFinite(origPrice) && sellPrice > origPrice) {
          vErr.sellingPrice = 'Selling price cannot exceed original price.';
        }

        const stockNum = Number(variant.stockQuantity);
        if (
          variant.stockQuantity === '' ||
          variant.stockQuantity === null ||
          variant.stockQuantity === undefined ||
          !Number.isInteger(stockNum) ||
          stockNum < 0 ||
          stockNum > 1000000
        ) {
          vErr.stockQuantity = 'Stock must be a whole number >= 0.';
        }

        if (Object.keys(vErr).length > 0) {
          variantErrors[variant.variantId || sz] = vErr;
        } else if (colorEntry.isActive !== false && variant.isActive !== false) {
          activeVariantCount += 1;
        }
      }

      if (Object.keys(variantErrors).length > 0) {
        entryErrors.variantErrors = variantErrors;
      }
    }

    if (Object.keys(entryErrors).length > 0) {
      colorErrors[colorEntry.colorId] = entryErrors;
    }
  }

  if (Object.keys(colorErrors).length > 0) {
    errors.colorErrors = colorErrors;
  }

  if (status === 'active' && activeVariantCount === 0) {
    errors.status =
      'A product must have at least one active color and active variant before publishing as Active. Save as Draft or activate a variant.';
  }

  return errors;
}

export function validateCategoryForm(values, existingCategories = [], editingCategoryId = null) {
  const errors = {};
  const name = typeof (values.categoryName ?? values.name) === 'string'
    ? (values.categoryName ?? values.name).trim()
    : '';

  if (!name || name.length > 80) {
    errors.categoryName = 'Category name is required (1 to 80 characters).';
  } else {
    const lowered = name.toLowerCase();
    const duplicate = existingCategories.some(
      (cat) =>
        cat.categoryId !== editingCategoryId &&
        String(cat.categoryName || cat.name || '').trim().toLowerCase() === lowered,
    );
    if (duplicate) {
      errors.categoryName = `A category named "${name}" already exists.`;
    }
  }

  const description = typeof values.description === 'string' ? values.description.trim() : '';
  if (description.length > 500) {
    errors.description = 'Description must be 500 characters or fewer.';
  }

  if (values.displayOrder !== '' && values.displayOrder !== undefined && values.displayOrder !== null) {
    const orderNum = Number(values.displayOrder);
    if (!Number.isInteger(orderNum) || orderNum < 0 || orderNum > 9999) {
      errors.displayOrder = 'Display order must be a whole number (0 or greater).';
    }
  }

  return errors;
}

/**
 * Normalizes an Indian mobile number input by stripping spaces, dashes, optional leading 0, or +91.
 * Returns normalized 10-digit string if 10 digits remain, otherwise stripped digits.
 */
export function normalizeIndianMobile(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw) {
  const normalized = normalizeIndianMobile(raw);
  return /^[6-9]\d{9}$/.test(normalized);
}

export function normalizeIndianPincode(raw) {
  return String(raw || '').replace(/[^\d]/g, '');
}

export function isValidIndianPincode(raw) {
  return /^\d{6}$/.test(String(raw || '').trim());
}

/**
 * Validates the customer delivery address form per Checkout requirements:
 * - Full Name, House Number / Street Address, City, State: required non-empty
 * - Mobile Number: valid 10-digit Indian mobile number (starts with 6-9)
 * - Area: optional
 * - Pincode: exactly 6 digits
 */
export function validateDeliveryAddressForm(values = {}) {
  const errors = {};

  const fullName = typeof values.fullName === 'string' ? values.fullName.trim() : '';
  if (!fullName || fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Please enter a valid full name (2 to 100 characters).';
  }

  const rawMobile = values.mobileNumber ?? values.phone ?? '';
  if (!String(rawMobile).trim()) {
    errors.mobileNumber = 'Mobile number is required.';
  } else if (!isValidIndianMobile(rawMobile)) {
    errors.mobileNumber = 'Enter a valid 10-digit Indian mobile number (starting with 6–9).';
  }

  const houseAddress = typeof (values.houseAddress ?? values.address ?? values.line1) === 'string'
    ? (values.houseAddress ?? values.address ?? values.line1).trim()
    : '';
  if (!houseAddress || houseAddress.length < 3 || houseAddress.length > 200) {
    errors.houseAddress = 'Enter your house number / flat and street address (3 to 200 characters).';
  }

  const area = typeof values.area === 'string' ? values.area.trim() : '';
  if (area.length > 120) {
    errors.area = 'Area must be 120 characters or fewer.';
  }

  const city = typeof values.city === 'string' ? values.city.trim() : '';
  if (!city || city.length < 2 || city.length > 100) {
    errors.city = 'City is required (2 to 100 characters).';
  }

  const state = typeof values.state === 'string' ? values.state.trim() : '';
  if (!state || state.length < 2 || state.length > 100) {
    errors.state = 'State is required (2 to 100 characters).';
  }

  const pincode = typeof values.pincode === 'string' ? values.pincode.trim() : '';
  if (!pincode) {
    errors.pincode = 'Pincode is required.';
  } else if (!isValidIndianPincode(pincode)) {
    errors.pincode = 'Pincode must contain exactly 6 digits (e.g. 600001).';
  }

  return errors;
}
