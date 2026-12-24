export const STITCH_PROJECT_URL_MAX_LENGTH = 500;
export const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9]{1,9}$/;
export const PROJECT_NAME_MAX_LENGTH = 120;
export const WORKSPACE_PATH_MAX_LENGTH = 500;
export const TELEGRAM_CHAT_ID_MAX_LENGTH = 120;
export const GITHUB_ORG_MAX_LENGTH = 120;
export const REPO_NAME_MAX_LENGTH = 120;
export const REPO_PATH_MAX_LENGTH = 500;

export interface StitchUrlValidationResult {
  value: string | null;
  error: string | null;
}

export function normalizeProjectKey(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidProjectKey(raw: string): boolean {
  return PROJECT_KEY_REGEX.test(normalizeProjectKey(raw));
}

export function validateStitchProjectUrl(
  rawUrl?: string | null,
): StitchUrlValidationResult {
  if (rawUrl === null || rawUrl === undefined) {
    return { value: null, error: null };
  }
  if (typeof rawUrl !== 'string') {
    return {
      value: null,
      error: 'La URL de proyecto Stitch debe ser una cadena de texto válida.',
    };
  }
  const cleaned = rawUrl.trim();
  if (!cleaned) {
    return { value: null, error: null };
  }
  if (cleaned.length > STITCH_PROJECT_URL_MAX_LENGTH) {
    return {
      value: null,
      error: `La URL de proyecto Stitch no debe superar ${STITCH_PROJECT_URL_MAX_LENGTH} caracteres.`,
    };
  }
  if (/\s/.test(cleaned)) {
    return {
      value: null,
      error: 'La URL de proyecto Stitch no debe contener espacios internos.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return {
      value: null,
      error:
        'La URL de proyecto Stitch debe usar esquema http:// o https:// y tener un host válido.',
    };
  }

  const scheme = parsed.protocol.toLowerCase();
  if ((scheme !== 'http:' && scheme !== 'https:') || !parsed.host || !parsed.hostname) {
    return {
      value: null,
      error:
        'La URL de proyecto Stitch debe usar esquema http:// o https:// y tener un host válido.',
    };
  }

  // Match Python urlparse username/password checks, including empty userinfo (e.g. https://@host)
  const hasEmbeddedCredentials =
    parsed.username !== '' ||
    parsed.password !== '' ||
    /^https?:\/\/[^/?#]*@/i.test(cleaned);
  if (hasEmbeddedCredentials) {
    return {
      value: null,
      error: 'La URL de proyecto Stitch no debe contener credenciales embebidas.',
    };
  }

  return { value: cleaned, error: null };
}

export function isSafeExternalHttpUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  const result = validateStitchProjectUrl(rawUrl);
  return result.value !== null && result.error === null;
}
