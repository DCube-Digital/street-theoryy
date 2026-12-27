export const CORE_CATEGORIES = Object.freeze([
  {
    slug: 't-shirts',
    name: 'T-Shirts',
    displayOrder: 1,
    description: 'Heavyweight boxy tees, drop-shoulder jerseys, and graphic essentials.',
  },
  {
    slug: 'shirts',
    name: 'Shirts',
    displayOrder: 2,
    description: 'Structured overshirts, crisp poplin button-downs, and utilitarian weaves.',
  },
  {
    slug: 'bottomwear',
    name: 'Bottomwear',
    displayOrder: 3,
    description: 'Wide-leg trousers, pleated cargos, and tailored relaxed silhouettes.',
  },
  {
    slug: 'accessories',
    name: 'Accessories',
    displayOrder: 4,
    description: 'Monochrome headwear, crossbody hardware, and everyday utility staples.',
  },
]);

export const STANDARD_SIZES = Object.freeze([
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '28',
  '30',
  '32',
  '34',
  '36',
  'ONE SIZE',
]);

export const GENDER_OPTIONS = Object.freeze(['Men', 'Women', 'Unisex']);

export const FIT_OPTIONS = Object.freeze([
  'Regular',
  'Slim',
  'Oversized',
  'Relaxed',
  'Boxy',
  'Tailored',
]);

export const PRODUCT_STATUS_OPTIONS = Object.freeze([
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]);

export const PRESET_COLOR_SWATCHES = Object.freeze([
  { colorName: 'Black', colorCode: '#000000' },
  { colorName: 'White', colorCode: '#FFFFFF' },
  { colorName: 'Charcoal', colorCode: '#363636' },
  { colorName: 'Off-White', colorCode: '#F5F2EB' },
  { colorName: 'Grey', colorCode: '#8A8A8A' },
  { colorName: 'Beige', colorCode: '#D6C7B2' },
  { colorName: 'Navy', colorCode: '#1C2841' },
  { colorName: 'Olive', colorCode: '#4E583D' },
]);

export const SORT_OPTIONS = Object.freeze([
  { value: 'newest', label: 'Newest First' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'name-asc', label: 'Name: A to Z' },
]);

export const PRICE_RANGES = Object.freeze([
  { value: 'all', label: 'All Prices', min: 0, max: Infinity },
  { value: 'under-1500', label: 'Under ₹1,500', min: 0, max: 1499 },
  { value: '1500-2999', label: '₹1,500 – ₹2,999', min: 1500, max: 2999 },
  { value: '3000-4999', label: '₹3,000 – ₹4,999', min: 3000, max: 4999 },
  { value: '5000-plus', label: '₹5,000 & Above', min: 5000, max: Infinity },
]);

const CATEGORY_ALIAS_MAP = new Map([
  ['t-shirts', 't-shirts'],
  ['t-shirt', 't-shirts'],
  ['tshirts', 't-shirts'],
  ['tshirt', 't-shirts'],
  ['tees', 't-shirts'],
  ['shirts', 'shirts'],
  ['shirt', 'shirts'],
  ['bottomwear', 'bottomwear'],
  ['bottom-wear', 'bottomwear'],
  ['bottoms', 'bottomwear'],
  ['pants', 'bottomwear'],
  ['trousers', 'bottomwear'],
  ['accessories', 'accessories'],
  ['accessory', 'accessories'],
]);

export function normalizeCategorySlug(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return CATEGORY_CODE_ALIAS(cleaned);
}

function CATEGORY_CODE_ALIAS(cleaned) {
  return CATEGORY_ALIAS_MAP.get(cleaned) || cleaned;
}

export function getCategoryBySlug(slug) {
  const normalized = normalizeCategorySlug(slug);
  return CORE_CATEGORIES.find((cat) => cat.slug === normalized) || null;
}

export function getCategoryLabel(categoryValue) {
  const matched = getCategoryBySlug(categoryValue);
  if (matched) return matched.name;
  return typeof categoryValue === 'string' && categoryValue.trim() ? categoryValue.trim() : 'Apparel';
}

export function lookupPresetColorHex(colorName) {
  const lowered = String(colorName || '').trim().toLowerCase();
  const hit = PRESET_COLOR_SWATCHES.find((c) => c.colorName.toLowerCase() === lowered);
  return hit ? hit.colorCode : '#111111';
}
