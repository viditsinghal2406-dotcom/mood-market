import { describe, it, expect } from 'vitest';
import { encodeSettings, decodeSettings } from '../src/ui/url.js';
import { DEFAULTS, PRESETS } from '../src/core/settings.js';

describe('shareable url', () => {
  it('round-trips every setting', () => {
    for (const preset of Object.values(PRESETS)) {
      const settings = { ...DEFAULTS, ...preset.settings, seed: 123456 };
      expect(decodeSettings(encodeSettings(settings))).toEqual(settings);
    }
  });
  it('falls back to defaults for missing or silly values, and clamps the rest', () => {
    expect(decodeSettings('')).toEqual(DEFAULTS);
    const s = decodeSettings('#seed=-5&risk=900&leverage=99&herd=abc');
    expect(s.seed).toBe(0);
    expect(s.risk).toBe(100);
    expect(s.leverage).toBe(3);
    expect(s.herd).toBe(DEFAULTS.herd);
  });
});
