import { describe, expect, it } from 'vitest';
import {
  buildStitchProjectUrl,
  isWebOrStitchRepository,
  normalizeStitchProjectId,
  STITCH_CANONICAL_HOST,
  STITCH_PROJECT_BASE_URL,
  STITCH_PROJECT_ID_MAX_LENGTH,
  validateStitchProjectUrl,
} from '../projectValidation';

describe('normalizeStitchProjectId & buildStitchProjectUrl', () => {
  it('exposes canonical constants aligned with backend domain.py', () => {
    expect(STITCH_PROJECT_ID_MAX_LENGTH).toBe(120);
    expect(STITCH_CANONICAL_HOST).toBe('stitch.withgoogle.com');
    expect(STITCH_PROJECT_BASE_URL).toBe('https://stitch.withgoogle.com/projects');
  });

  it('normalizes null, undefined, and blank strings to null without error', () => {
    for (const input of [null, undefined, '', '   ', '\t\n']) {
      expect(normalizeStitchProjectId(input)).toEqual({
        value: null,
        url: null,
        error: null,
      });
      expect(buildStitchProjectUrl(input)).toBeNull();
    }
  });

  it('accepts direct IDs up to 120 chars, resource names, and canonical HTTPS URLs', () => {
    const id120 = 'a'.repeat(120);
    expect(normalizeStitchProjectId(id120)).toEqual({
      value: id120,
      url: `https://stitch.withgoogle.com/projects/${id120}`,
      error: null,
    });

    expect(normalizeStitchProjectId('17060361252442863318')).toEqual({
      value: '17060361252442863318',
      url: 'https://stitch.withgoogle.com/projects/17060361252442863318',
      error: null,
    });

    expect(normalizeStitchProjectId('projects/17060361252442863318/')).toEqual({
      value: '17060361252442863318',
      url: 'https://stitch.withgoogle.com/projects/17060361252442863318',
      error: null,
    });

    expect(
      normalizeStitchProjectId('  https://stitch.withgoogle.com/projects/17060361252442863318/  '),
    ).toEqual({
      value: '17060361252442863318',
      url: 'https://stitch.withgoogle.com/projects/17060361252442863318',
      error: null,
    });

    expect(normalizeStitchProjectId('proj_abc-123')).toEqual({
      value: 'proj_abc-123',
      url: 'https://stitch.withgoogle.com/projects/proj_abc-123',
      error: null,
    });

    expect(buildStitchProjectUrl('projects/8842109351742091102')).toBe(
      'https://stitch.withgoogle.com/projects/8842109351742091102',
    );
  });

  it.each([
    ['http scheme', 'http://stitch.withgoogle.com/projects/123'],
    ['foreign host', 'https://evil.example/projects/123'],
    ['explicit :443 port', 'https://stitch.withgoogle.com:443/projects/123'],
    ['explicit :8443 port', 'https://stitch.withgoogle.com:8443/projects/123'],
    ['empty port colon', 'https://stitch.withgoogle.com:/projects/123'],
    ['user:pass credentials', 'https://user:pass@stitch.withgoogle.com/projects/123'],
    ['empty userinfo @', 'https://@stitch.withgoogle.com/projects/123'],
    ['query parameter', 'https://stitch.withgoogle.com/projects/123?node-id=1'],
    ['trailing empty query', 'https://stitch.withgoogle.com/projects/123?'],
    ['fragment', 'https://stitch.withgoogle.com/projects/123#top'],
    ['trailing empty fragment', 'https://stitch.withgoogle.com/projects/123#'],
    ['wrong path', 'https://stitch.withgoogle.com/screens/123'],
    ['internal whitespace in ID', '123 456'],
    ['internal whitespace in URL', 'https://stitch.withgoogle.com/projects/123 456'],
    ['121 char ID', 'a'.repeat(121)],
    ['501 char raw URL', `https://stitch.withgoogle.com/projects/${'a'.repeat(500)}`],
    ['invalid characters in ID', 'proj$123'],
    ['invalid resource path', 'projects/123/extra'],
    ['javascript URI', 'javascript:alert(1)'],
  ])('rejects %s', (_label, input) => {
    const result = normalizeStitchProjectId(input);
    expect(result.value).toBeNull();
    expect(result.url).toBeNull();
    expect(result.error).toBeTruthy();
    expect(buildStitchProjectUrl(input)).toBeNull();
  });

  it('keeps legacy validateStitchProjectUrl allowing http:// and non-canonical hosts', () => {
    const legacy = validateStitchProjectUrl('http://stitch.internal/legacy/123');
    expect(legacy).toEqual({
      value: 'http://stitch.internal/legacy/123',
      error: null,
    });
  });

  it('filters web or Stitch-linked repositories accurately', () => {
    expect(isWebOrStitchRepository({ repo_type: 'WEB', stitch_project_id: null })).toBe(true);
    expect(isWebOrStitchRepository({ repo_type: 'SERVICE', stitch_project_id: '123' })).toBe(true);
    expect(isWebOrStitchRepository({ repo_type: 'SERVICE', stitch_project_id: '   ' })).toBe(false);
    expect(isWebOrStitchRepository({ repo_type: 'DOC', stitch_project_id: null })).toBe(false);
  });
});
