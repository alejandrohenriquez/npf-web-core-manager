import { describe, expect, it, vi } from 'vitest';
import { generateTemporaryPassword } from '../passwordGenerator';

describe('generateTemporaryPassword', () => {
  it('generates passwords of at least 12 characters with all character classes', () => {
    const pwd = generateTemporaryPassword(16);
    expect(pwd.length).toBe(16);
    expect(pwd).toMatch(/[A-Z]/);
    expect(pwd).toMatch(/[a-z]/);
    expect(pwd).toMatch(/[0-9]/);
    expect(pwd).toMatch(/[!@#$%^&*\-_=+?]/);
  });

  it('clamps requested lengths below 12 up to 12', () => {
    const pwd = generateTemporaryPassword(6);
    expect(pwd.length).toBe(12);
  });

  it('uses crypto.getRandomValues instead of Math.random', () => {
    const getRandomValuesSpy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    const mathRandomSpy = vi.spyOn(Math, 'random');

    generateTemporaryPassword(16);

    expect(getRandomValuesSpy).toHaveBeenCalled();
    expect(mathRandomSpy).not.toHaveBeenCalled();

    getRandomValuesSpy.mockRestore();
    mathRandomSpy.mockRestore();
  });
});
