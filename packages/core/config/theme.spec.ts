import {
  DARK_COLORS,
  LIGHT_COLORS,
  buildThemeCssVariables,
  hexToRgbTriplet,
  parseThemePreference,
  resolveTheme,
  type ThemePreference,
} from './theme';
import { COLORS } from './constants';

describe('parseThemePreference', () => {
  it.each<{ raw: string | null | undefined; expected: ThemePreference }>([
    { raw: 'dark', expected: 'dark' },
    { raw: 'light', expected: 'light' },
    { raw: 'system', expected: 'system' },
    { raw: null, expected: 'system' },
    { raw: undefined, expected: 'system' },
    { raw: '', expected: 'system' },
    { raw: 'DARK', expected: 'system' },
    { raw: 'sepia', expected: 'system' },
  ])('maps $raw to $expected', ({ raw, expected }) => {
    expect(parseThemePreference(raw)).toBe(expected);
  });
});

describe('resolveTheme', () => {
  it.each<{ preference: ThemePreference; system: string | null | undefined; expected: string }>([
    { preference: 'dark', system: 'light', expected: 'dark' },
    { preference: 'light', system: 'dark', expected: 'light' },
    { preference: 'system', system: 'dark', expected: 'dark' },
    { preference: 'system', system: 'light', expected: 'light' },
    { preference: 'system', system: null, expected: 'light' },
    { preference: 'system', system: undefined, expected: 'light' },
    { preference: 'system', system: 'no-preference', expected: 'light' },
  ])('$preference with system=$system → $expected', ({ preference, system, expected }) => {
    expect(resolveTheme(preference, system)).toBe(expected);
  });
});

describe('hexToRgbTriplet', () => {
  it.each([
    { hex: '#8B4513', expected: '139 69 19' },
    { hex: '#ffffff', expected: '255 255 255' },
    { hex: '#000', expected: '0 0 0' },
    { hex: '#FfF', expected: '255 255 255' },
  ])('converts $hex to "$expected"', ({ hex, expected }) => {
    expect(hexToRgbTriplet(hex)).toBe(expected);
  });

  it.each(['8B4513', '#12345', '#GGGGGG', 'rgba(0,0,0,0.5)'])('rejects %s', hex => {
    expect(() => hexToRgbTriplet(hex)).toThrow(`Not a hex color: ${hex}`);
  });
});

describe('buildThemeCssVariables', () => {
  it('emits one kebab-cased rgb-triplet variable per token, in palette order', () => {
    const css = buildThemeCssVariables(LIGHT_COLORS);

    expect(css.split('\n').slice(0, 3)).toEqual([
      '--c-primary: 139 69 19;',
      '--c-on-primary: 255 255 255;',
      '--c-secondary: 210 105 30;',
    ]);
    expect(css.split('\n')).toHaveLength(Object.keys(LIGHT_COLORS).length);
  });

  it('kebab-cases multi-word tokens', () => {
    expect(buildThemeCssVariables(DARK_COLORS)).toContain('--c-on-warning-surface: 252 211 77;');
  });
});

describe('palettes', () => {
  it('keeps the light palette identical to the legacy COLORS values', () => {
    const shared = Object.fromEntries(
      Object.keys(COLORS).map(key => [key, LIGHT_COLORS[key as keyof typeof LIGHT_COLORS]])
    );
    expect(shared).toEqual(COLORS);
  });

  it('defines every dark token as a hex color', () => {
    const invalid = Object.entries(DARK_COLORS).filter(
      ([, value]) => !/^#[0-9A-F]{6}$/.test(value)
    );
    expect(invalid).toEqual([]);
  });

  it('gives the dark theme its own background, surface and text', () => {
    const pick = ({ background, surface, text }: typeof LIGHT_COLORS) => ({
      background,
      surface,
      text,
    });
    expect(pick(DARK_COLORS)).not.toEqual(pick(LIGHT_COLORS));
  });
});
