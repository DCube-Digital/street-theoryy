const CATEGORY_CODE_MAP = new Map([
  ['t-shirts', 'TSH'],
  ['tshirts', 'TSH'],
  ['t-shirt', 'TSH'],
  ['tees', 'TSH'],
  ['shirts', 'SHT'],
  ['shirt', 'SHT'],
  ['pants', 'PNT'],
  ['pant', 'PNT'],
  ['bottomwear', 'BTM'],
  ['trousers', 'TRS'],
  ['accessories', 'ACC'],
  ['accessory', 'ACC'],
  ['outerwear', 'OUT'],
  ['hoodies', 'HDY'],
  ['jackets', 'JKT'],
]);

const COLOR_CODE_MAP = new Map([
  ['black', 'BLK'],
  ['white', 'WHT'],
  ['off-white', 'OFW'],
  ['off white', 'OFW'],
  ['charcoal', 'CHR'],
  ['grey', 'GRY'],
  ['gray', 'GRY'],
  ['beige', 'BGE'],
  ['cream', 'CRM'],
  ['sand', 'SND'],
  ['ivory', 'IVR'],
  ['navy', 'NVY'],
  ['blue', 'BLU'],
  ['olive', 'OLV'],
  ['green', 'GRN'],
  ['brown', 'BRN'],
  ['tan', 'TAN'],
  ['khaki', 'KHK'],
  ['red', 'RED'],
  ['maroon', 'MRN'],
  ['burgundy', 'BGD'],
  ['obsidian', 'OBS'],
  ['slate', 'SLT'],
  ['ash', 'ASH'],
  ['stone', 'STN'],
]);

const SIZE_CODE_MAP = new Map([
  ['ONE SIZE', 'OS'],
  ['ONESIZE', 'OS'],
  ['FREE SIZE', 'FS'],
  ['FREESIZE', 'FS'],
]);

export function toSlug(value, fallback = 'item') {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

function buildAbbreviation(raw, length = 3, fallback = 'GEN') {
  const alnum = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!alnum) return fallback;
  if (alnum.length <= length) return alnum;

  const first = alnum[0];
  const restConsonants = alnum.slice(1).replace(/[AEIOU]/g, '');
  const candidate = `${first}${restConsonants}`;
  if (candidate.length >= length) {
    return candidate.slice(0, length);
  }
  return alnum.slice(0, length);
}

export function normalizeProductCode(rawCode, fallbackName = '') {
  const cleaned = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);

  if (cleaned.length >= 2) return cleaned;
  if (fallbackName) {
    const words = String(fallbackName)
      .trim()
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .filter(Boolean);
    if (words.length >= 2) {
      const initials = words.map((w) => w[0]).join('').slice(0, 4);
      if (initials.length >= 2) return initials.padEnd(3, words[0][1] || 'X').slice(0, 4);
    }
    return buildAbbreviation(fallbackName, 3, 'PRD');
  }
  return 'PRD';
}

export function getCategorySkuCode(categorySlugOrName) {
  const normalized = String(categorySlugOrName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
  if (CATEGORY_CODE_MAP.has(normalized)) {
    return CATEGORY_CODE_MAP.get(normalized);
  }
  return buildAbbreviation(categorySlugOrName, 3, 'CAT');
}

export function getColorSkuCode(colorName) {
  const normalized = String(colorName || '')
    .trim()
    .toLowerCase();
  if (COLOR_CODE_MAP.has(normalized)) {
    return COLOR_CODE_MAP.get(normalized);
  }
  return buildAbbreviation(colorName, 3, 'CLR');
}

export function getSizeSkuCode(size) {
  const upper = String(size || '')
    .trim()
    .toUpperCase();
  if (SIZE_CODE_MAP.has(upper)) {
    return SIZE_CODE_MAP.get(upper);
  }
  return upper.replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'SZ';
}

/**
 * Generates the canonical DRD SKU format: ST-CATEGORY-PRODUCT-COLOR-SIZE
 */
export function buildBaseSku({ categorySlugOrName, productCode, colorName, size }) {
  const catPart = getCategorySkuCode(categorySlugOrName);
  const prodPart = normalizeProductCode(productCode);
  const colorPart = getColorSkuCode(colorName);
  const sizePart = getSizeSkuCode(size);
  return `ST-${catPart}-${prodPart}-${colorPart}-${sizePart}`;
}

/**
 * Resolves a guaranteed-unique SKU against an existing/reserved set without reusing retired SKUs.
 */
export function allocateUniqueSku(params, reservedSkusSet) {
  const baseSku = buildBaseSku(params);
  if (!reservedSkusSet.has(baseSku)) {
    reservedSkusSet.add(baseSku);
    return baseSku;
  }

  let suffix = 2;
  while (reservedSkusSet.has(`${baseSku}-${suffix}`) && suffix < 10000) {
    suffix += 1;
  }
  const candidate = `${baseSku}-${suffix}`;
  reservedSkusSet.add(candidate);
  return candidate;
}
