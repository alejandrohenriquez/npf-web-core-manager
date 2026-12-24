const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*-_=+?';
const ALL_CHARS = `${UPPER}${LOWER}${DIGITS}${SYMBOLS}`;

function getRandomInt(maxExclusive: number): number {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('CSPRNG no disponible en este navegador.');
  }

  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  let value = 0;
  do {
    cryptoObj.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);

  return value % maxExclusive;
}

export function generateTemporaryPassword(length = 16): string {
  const targetLength = Math.max(12, Math.floor(length));
  const chars: string[] = [
    UPPER[getRandomInt(UPPER.length)],
    LOWER[getRandomInt(LOWER.length)],
    DIGITS[getRandomInt(DIGITS.length)],
    SYMBOLS[getRandomInt(SYMBOLS.length)],
  ];

  while (chars.length < targetLength) {
    chars.push(ALL_CHARS[getRandomInt(ALL_CHARS.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
