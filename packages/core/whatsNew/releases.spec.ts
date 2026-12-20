import ru from '../i18n/ru.json';
import en from '../i18n/en.json';
import { CURRENT_RELEASE } from './releases';

const resolve = (dict: unknown, key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      dict
    );

const keys = [
  CURRENT_RELEASE.titleKey,
  ...CURRENT_RELEASE.items.flatMap(item => [item.titleKey, item.bodyKey]),
];

describe('CURRENT_RELEASE', () => {
  it.each([
    { locale: 'ru', dict: ru },
    { locale: 'en', dict: en },
  ])('has non-empty $locale copy for every key', ({ dict }) => {
    const missing = keys.filter(key => {
      const value = resolve(dict, key);
      return typeof value !== 'string' || value.trim() === '';
    });
    expect(missing).toEqual([]);
  });

  it('is the 2.2 release', () => {
    expect({ id: CURRENT_RELEASE.id, items: CURRENT_RELEASE.items.length }).toEqual({
      id: '2026-12-20',
      items: 6,
    });
  });
});
