import React from 'react';
import { Appearance, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { setPlatform } from '@bystrobarista/core/platform';
import { createTestPlatform } from '@bystrobarista/core/platform/testing';
import {
  DARK_COLORS,
  LIGHT_COLORS,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from '@bystrobarista/core/config/theme';
import { ThemeProvider, loadThemePreference, makeStyles, useTheme } from './ThemeContext';

const useStyles = makeStyles(colors => ({ box: { backgroundColor: colors.surface } }));

type Probe = {
  theme: string;
  surface: string;
  styles: unknown;
  setPreference: (p: ThemePreference) => Promise<void>;
};

const renderProbe = (initialPreference: ThemePreference) => {
  const seen: Probe[] = [];
  const Consumer = () => {
    const { theme, colors, setPreference } = useTheme();
    const styles = useStyles();
    seen.push({ theme, surface: colors.surface, styles, setPreference });
    return <Text>{theme}</Text>;
  };
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      <ThemeProvider initialPreference={initialPreference}>
        <Consumer />
      </ThemeProvider>
    );
  });
  return { seen, renderer };
};

let mockSystemScheme: 'light' | 'dark' | null = 'light';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockSystemScheme,
}));

let storageStore: Map<string, string>;
let setColorScheme: jest.SpyInstance;

beforeEach(() => {
  const test = createTestPlatform();
  storageStore = test.storageStore;
  setPlatform(test.platform);
  mockSystemScheme = 'light';
  setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ThemeProvider', () => {
  it('serves the dark palette for an explicit dark preference even when the system is light', () => {
    const { seen } = renderProbe('dark');

    expect(seen.at(-1)).toMatchObject({ theme: 'dark', surface: DARK_COLORS.surface });
  });

  it('follows the system scheme for the system preference', () => {
    mockSystemScheme = 'dark';

    const { seen } = renderProbe('system');

    expect(seen.at(-1)).toMatchObject({ theme: 'dark', surface: DARK_COLORS.surface });
  });

  it('switches palette, overrides native appearance and persists on setPreference', async () => {
    const { seen } = renderProbe('dark');

    await act(async () => {
      await seen[0].setPreference('light');
    });

    expect(seen.at(-1)).toMatchObject({ theme: 'light', surface: LIGHT_COLORS.surface });
    expect(setColorScheme.mock.calls).toEqual([['light']]);
    expect(storageStore.get(THEME_STORAGE_KEY)).toBe('light');
  });

  it('hands native appearance back to the system for the system preference', async () => {
    const { seen } = renderProbe('dark');

    await act(async () => {
      await seen[0].setPreference('system');
    });

    expect(setColorScheme.mock.calls).toEqual([[null]]);
  });
});

describe('makeStyles', () => {
  it('reuses one style object per theme across re-renders', () => {
    const { seen, renderer } = renderProbe('dark');
    const first = seen.at(-1)?.styles;

    act(() => {
      renderer.update(
        <ThemeProvider initialPreference="dark">
          <ProbeAgain />
        </ThemeProvider>
      );
    });

    expect(lastAgainStyles).toBe(first);
  });
});

let lastAgainStyles: unknown;
const ProbeAgain = () => {
  lastAgainStyles = useStyles();
  return null;
};

describe('loadThemePreference', () => {
  it.each<{ stored: string | undefined; expected: ThemePreference; native: string | null }>([
    { stored: 'dark', expected: 'dark', native: 'dark' },
    { stored: 'light', expected: 'light', native: 'light' },
    { stored: undefined, expected: 'system', native: null },
    { stored: 'garbage', expected: 'system', native: null },
  ])('loads $stored as $expected and applies it natively', async ({ stored, expected, native }) => {
    if (stored !== undefined) storageStore.set(THEME_STORAGE_KEY, stored);

    await expect(loadThemePreference()).resolves.toBe(expected);
    expect(setColorScheme.mock.calls).toEqual([[native]]);
  });
});
