import { describe, expect, it } from 'vitest';

describe('test environment setup', () => {
  it('provides jsdom window and storage APIs', () => {
    expect(typeof window).toBe('object');
    expect(typeof window.localStorage).toBe('object');
    expect(typeof window.sessionStorage).toBe('object');
  });
});
