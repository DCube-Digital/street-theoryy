const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Formats a positive integer sequence into ST-CUS-000001 format.
 */
export function formatSequentialCustomerId(sequenceNumber) {
  const safeSeq = Math.max(1, Math.floor(Number(sequenceNumber) || 1));
  return `ST-CUS-${String(safeSeq).padStart(6, '0')}`;
}

/**
 * Formats a positive integer sequence into ST-ORD-000001 format.
 */
export function formatSequentialOrderId(sequenceNumber) {
  const safeSeq = Math.max(1, Math.floor(Number(sequenceNumber) || 1));
  return `ST-ORD-${String(safeSeq).padStart(6, '0')}`;
}

/**
 * Returns true if the value matches a friendly Customer ID (`ST-CUS-000001`, `CUST001`, or `ST-XXXX-XXXX`)
 * rather than being empty or a raw Firebase Auth UID.
 */
export function isFriendlyCustomerId(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^(ST-CUS-\d+|CUST\d+|ST-[A-Z0-9]{4}-[A-Z0-9]{4})$/i.test(trimmed);
}

/**
 * Legacy fallback identifier generator preserved for backwards compatibility.
 * New customers receive sequential ST-CUS-XXXXXX IDs via Firestore transactions.
 */
export function generateCustomerId() {
  const randomValues = new Uint32Array(8);

  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(randomValues);
  } else {
    for (let i = 0; i < randomValues.length; i += 1) {
      randomValues[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  let raw = '';
  for (let i = 0; i < randomValues.length; i += 1) {
    raw += ALPHABET[randomValues[i] % ALPHABET.length];
  }

  return `ST-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}
