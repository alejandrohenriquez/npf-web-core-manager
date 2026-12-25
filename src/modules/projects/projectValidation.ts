export const STITCH_PROJECT_URL_MAX_LENGTH = 500;
export const STITCH_PROJECT_ID_MAX_LENGTH = 120;
export const STITCH_CANONICAL_HOST = 'stitch.withgoogle.com';
export const STITCH_PROJECT_BASE_URL = 'https://stitch.withgoogle.com/projects';
export const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9]{1,9}$/;
export const PROJECT_NAME_MAX_LENGTH = 120;
export const WORKSPACE_PATH_MAX_LENGTH = 500;
export const TELEGRAM_CHAT_ID_MAX_LENGTH = 120;
export const GITHUB_ORG_MAX_LENGTH = 120;
export const REPO_NAME_MAX_LENGTH = 120;
export const REPO_PATH_MAX_LENGTH = 500;

const STITCH_ID_REGEX = /^[A-Za-z0-9_-]{1,120}$/;
const STITCH_PROJECT_RESOURCE_REGEX = /^projects\/([A-Za-z0-9_-]{1,120})\/?$/;
const STITCH_PROJECT_PATH_REGEX = /^\/projects\/([A-Za-z0-9_-]{1,120})\/?$/;

export interface StitchUrlValidationResult {
  value: string | null;
  error: string | null;
}

export interface StitchProjectIdValidationResult {
  value: string | null;
  url: string | null;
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

export function normalizeStitchProjectId(
  rawValue?: string | null,
): StitchProjectIdValidationResult {
  if (rawValue === null || rawValue === undefined) {
    return { value: null, url: null, error: null };
  }
  if (typeof rawValue !== 'string') {
    return {
      value: null,
      url: null,
      error: 'El identificador de proyecto Stitch debe ser una cadena de texto válida.',
    };
  }
  const cleaned = rawValue.trim();
  if (!cleaned) {
    return { value: null, url: null, error: null };
  }
  if (cleaned.length > STITCH_PROJECT_URL_MAX_LENGTH) {
    return {
      value: null,
      url: null,
      error: `La entrada de proyecto Stitch no debe superar ${STITCH_PROJECT_URL_MAX_LENGTH} caracteres.`,
    };
  }
  if (/\s/.test(cleaned)) {
    return {
      value: null,
      url: null,
      error: 'El identificador o URL de Stitch no debe contener espacios internos.',
    };
  }

  if (cleaned.includes('://')) {
    const authorityMatch = cleaned.match(/^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/);
    const rawAuthority = authorityMatch ? authorityMatch[1] : '';

    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      return {
        value: null,
        url: null,
        error: `La URL de Stitch debe seguir el formato https://${STITCH_CANONICAL_HOST}/projects/<id>.`,
      };
    }

    if (parsed.protocol.toLowerCase() !== 'https:') {
      return {
        value: null,
        url: null,
        error: 'La URL de proyecto Stitch debe usar esquema https://.',
      };
    }
    if (
      parsed.username !== '' ||
      parsed.password !== '' ||
      rawAuthority.includes('@')
    ) {
      return {
        value: null,
        url: null,
        error: 'La URL de proyecto Stitch no debe contener credenciales embebidas.',
      };
    }
    if (parsed.port !== '' || rawAuthority.includes(':')) {
      return {
        value: null,
        url: null,
        error: 'La URL de proyecto Stitch no debe especificar un puerto explícito.',
      };
    }
    if (parsed.host.toLowerCase() !== STITCH_CANONICAL_HOST) {
      return {
        value: null,
        url: null,
        error: `El host de la URL de Stitch debe ser ${STITCH_CANONICAL_HOST}.`,
      };
    }
    if (
      parsed.search !== '' ||
      parsed.hash !== '' ||
      cleaned.includes('?') ||
      cleaned.includes('#')
    ) {
      return {
        value: null,
        url: null,
        error: 'La URL de proyecto Stitch no debe contener parámetros query (?) ni fragmentos (#).',
      };
    }
    const pathMatch = STITCH_PROJECT_PATH_REGEX.exec(parsed.pathname);
    if (!pathMatch) {
      return {
        value: null,
        url: null,
        error: 'La ruta de la URL de Stitch debe coincidir con /projects/<id>.',
      };
    }
    const id = pathMatch[1];
    return {
      value: id,
      url: `${STITCH_PROJECT_BASE_URL}/${id}`,
      error: null,
    };
  }

  if (cleaned.startsWith('projects/')) {
    const resourceMatch = STITCH_PROJECT_RESOURCE_REGEX.exec(cleaned);
    if (!resourceMatch) {
      return {
        value: null,
        url: null,
        error: 'El nombre de recurso debe coincidir con projects/<id> (máx. 120 caracteres [A-Za-z0-9_-]).',
      };
    }
    const id = resourceMatch[1];
    return {
      value: id,
      url: `${STITCH_PROJECT_BASE_URL}/${id}`,
      error: null,
    };
  }

  if (cleaned.length > STITCH_PROJECT_ID_MAX_LENGTH) {
    return {
      value: null,
      url: null,
      error: `El ID de proyecto Stitch no debe superar ${STITCH_PROJECT_ID_MAX_LENGTH} caracteres.`,
    };
  }
  if (!STITCH_ID_REGEX.test(cleaned)) {
    return {
      value: null,
      url: null,
      error:
        'El ID de proyecto Stitch solo admite letras, números, guiones (-) y guiones bajos (_).',
    };
  }
  return {
    value: cleaned,
    url: `${STITCH_PROJECT_BASE_URL}/${cleaned}`,
    error: null,
  };
}

export function buildStitchProjectUrl(rawId?: string | null): string | null {
  const result = normalizeStitchProjectId(rawId);
  if (result.error !== null || result.url === null) {
    return null;
  }
  return result.url;
}

export function isWebOrStitchRepository(repo: {
  repo_type: string;
  stitch_project_id?: string | null;
}): boolean {
  return repo.repo_type === 'WEB' || Boolean(repo.stitch_project_id?.trim());
}
