import type { BranchCheatSheet, BranchCheatSheetDraft } from '../types/cheatSheet';
import type { BranchCheatSheetId, BranchId, UserId } from '../types/ids';

const mockFrom = jest.fn();
const mockStorageFrom = jest.fn();
const mockUploadImageToBucket = jest.fn();

jest.mock('../config/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    storage: { from: (...args: unknown[]) => mockStorageFrom(...args) },
  },
}));

jest.mock('../utils/storage', () => ({
  uploadImageToBucket: (...args: unknown[]) => mockUploadImageToBucket(...args),
}));

// Import after jest.mock so the service receives the mocked modules.
import { CheatSheetService, isCheatSheetEmpty, normalizeDraft } from './CheatSheetService';

const BRANCH_ID = 'branch-1' as BranchId;
const OWNER_ID = 'owner-1' as UserId;
const NOW = 1_700_000_000_000;

const ROW = {
  id: 'sheet-1',
  branch_id: BRANCH_ID,
  register_photo_path: 'owner-1/branch-1/register_1.jpg',
  wifi_name: 'Sever-Staff',
  wifi_password: 'espresso18g',
  senior_contact_name: 'Ольга',
  senior_contact_phone: '+79990000000',
  tech_cards: [{ name: 'Эспрессо', details: '18 г → 36 г, 28 сек' }],
  notes: 'Касса: «Открыть смену» справа сверху',
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-02T10:00:00.000Z',
};

const SHEET: BranchCheatSheet = {
  id: 'sheet-1' as BranchCheatSheetId,
  branchId: BRANCH_ID,
  registerPhotoPath: 'owner-1/branch-1/register_1.jpg',
  wifiName: 'Sever-Staff',
  wifiPassword: 'espresso18g',
  seniorContactName: 'Ольга',
  seniorContactPhone: '+79990000000',
  techCards: [{ name: 'Эспрессо', details: '18 г → 36 г, 28 сек' }],
  notes: 'Касса: «Открыть смену» справа сверху',
  updatedAt: '2026-12-02T10:00:00.000Z',
};

const EMPTY_DRAFT: BranchCheatSheetDraft = {
  registerPhotoPath: null,
  wifiName: null,
  wifiPassword: null,
  seniorContactName: null,
  seniorContactPhone: null,
  techCards: [],
  notes: null,
};

const selectChain = (result: { data: unknown; error: unknown }) => {
  const chain = {
    select: jest.fn(() => chain),
    eq: jest.fn(() => chain),
    maybeSingle: jest.fn(() => Promise.resolve(result)),
  };
  return chain;
};

const upsertChain = (result: { data: unknown; error: unknown }) => {
  const chain = {
    upsert: jest.fn(() => chain),
    select: jest.fn(() => chain),
    single: jest.fn(() => Promise.resolve(result)),
  };
  return chain;
};

beforeEach(() => {
  mockFrom.mockReset();
  mockStorageFrom.mockReset();
  mockUploadImageToBucket.mockReset();
});

describe('getForBranch', () => {
  it('reads the branch row and maps it to camelCase', async () => {
    const chain = selectChain({ data: ROW, error: null });
    mockFrom.mockReturnValue(chain);

    const result = await CheatSheetService.getForBranch(BRANCH_ID);

    expect(mockFrom.mock.calls).toEqual([['branch_cheat_sheets']]);
    expect(chain.eq.mock.calls).toEqual([['branch_id', BRANCH_ID]]);
    expect(result).toEqual(SHEET);
  });

  it('returns null when RLS hides the row or none exists', async () => {
    mockFrom.mockReturnValue(selectChain({ data: null, error: null }));

    await expect(CheatSheetService.getForBranch(BRANCH_ID)).resolves.toBeNull();
  });

  it('rethrows query errors', async () => {
    const error = { code: '57014', message: 'timeout' };
    mockFrom.mockReturnValue(selectChain({ data: null, error }));

    await expect(CheatSheetService.getForBranch(BRANCH_ID)).rejects.toEqual(error);
  });
});

describe('save', () => {
  it('upserts the normalized draft keyed by branch and returns the stored row', async () => {
    const chain = upsertChain({ data: ROW, error: null });
    mockFrom.mockReturnValue(chain);
    const draft: BranchCheatSheetDraft = {
      ...EMPTY_DRAFT,
      wifiName: '  Sever-Staff ',
      wifiPassword: 'espresso18g',
      techCards: [
        { name: ' Эспрессо ', details: '18 г → 36 г, 28 сек' },
        { name: ' ', details: '' },
      ],
      notes: '   ',
    };

    const result = await CheatSheetService.save(BRANCH_ID, draft);

    expect(chain.upsert.mock.calls).toEqual([
      [
        {
          branch_id: BRANCH_ID,
          register_photo_path: null,
          wifi_name: 'Sever-Staff',
          wifi_password: 'espresso18g',
          senior_contact_name: null,
          senior_contact_phone: null,
          tech_cards: [{ name: 'Эспрессо', details: '18 г → 36 г, 28 сек' }],
          notes: null,
        },
        { onConflict: 'branch_id' },
      ],
    ]);
    expect(result).toEqual(SHEET);
  });
});

describe('uploadRegisterPhoto', () => {
  it('uploads into the private bucket and returns the storage path, not a URL', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    mockUploadImageToBucket.mockResolvedValue('https://ignored/public/url');

    const path = await CheatSheetService.uploadRegisterPhoto(
      OWNER_ID,
      BRANCH_ID,
      'file:///photo.jpg'
    );

    const expectedPath = `owner-1/branch-1/register_${NOW}.jpg`;
    expect(mockUploadImageToBucket.mock.calls).toEqual([
      [{ bucket: 'cheat-sheet-photos', path: expectedPath, uri: 'file:///photo.jpg' }],
    ]);
    expect(path).toBe(expectedPath);
  });
});

describe('getRegisterPhotoUrl', () => {
  it('returns a one-hour signed URL from the private bucket', async () => {
    const createSignedUrl = jest.fn(() =>
      Promise.resolve({ data: { signedUrl: 'https://signed/url' }, error: null })
    );
    mockStorageFrom.mockReturnValue({ createSignedUrl });

    const url = await CheatSheetService.getRegisterPhotoUrl(SHEET.registerPhotoPath ?? '');

    expect(mockStorageFrom.mock.calls).toEqual([['cheat-sheet-photos']]);
    expect(createSignedUrl.mock.calls).toEqual([[SHEET.registerPhotoPath, 3600]]);
    expect(url).toBe('https://signed/url');
  });
});

describe('removeRegisterPhotos', () => {
  it('deletes the given paths from the private bucket in one call', async () => {
    const remove = jest.fn(() => Promise.resolve({ data: [], error: null }));
    mockStorageFrom.mockReturnValue({ remove });
    const paths = ['owner-1/branch-1/register_1.jpg', 'owner-1/branch-1/register_2.jpg'];

    await CheatSheetService.removeRegisterPhotos(paths);

    expect(mockStorageFrom.mock.calls).toEqual([['cheat-sheet-photos']]);
    expect(remove.mock.calls).toEqual([[paths]]);
  });

  it('skips the network call when there is nothing to delete', async () => {
    await CheatSheetService.removeRegisterPhotos([]);

    expect(mockStorageFrom).not.toHaveBeenCalled();
  });
});

describe('normalizeDraft', () => {
  it.each<{ name: string; draft: BranchCheatSheetDraft; expected: BranchCheatSheetDraft }>([
    {
      name: 'turns blank strings into null',
      draft: { ...EMPTY_DRAFT, wifiName: ' ', seniorContactPhone: '', notes: '\n' },
      expected: EMPTY_DRAFT,
    },
    {
      name: 'trims text fields but keeps the Wi-Fi password verbatim',
      draft: { ...EMPTY_DRAFT, seniorContactName: ' Ольга ', wifiPassword: ' p@ss ' },
      expected: { ...EMPTY_DRAFT, seniorContactName: 'Ольга', wifiPassword: ' p@ss ' },
    },
    {
      name: 'drops tech card rows with neither name nor details and trims the rest',
      draft: {
        ...EMPTY_DRAFT,
        techCards: [
          { name: '', details: '' },
          { name: 'Капучино M', details: ' 300 мл ' },
          { name: '', details: 'только детали' },
        ],
      },
      expected: {
        ...EMPTY_DRAFT,
        techCards: [
          { name: 'Капучино M', details: '300 мл' },
          { name: '', details: 'только детали' },
        ],
      },
    },
  ])('$name', ({ draft, expected }) => {
    expect(normalizeDraft(draft)).toEqual(expected);
  });
});

describe('isCheatSheetEmpty', () => {
  it.each<{ name: string; draft: BranchCheatSheetDraft; expected: boolean }>([
    { name: 'nothing filled', draft: EMPTY_DRAFT, expected: true },
    { name: 'only blank strings', draft: { ...EMPTY_DRAFT, notes: '  ' }, expected: true },
    {
      name: 'a photo only',
      draft: { ...EMPTY_DRAFT, registerPhotoPath: 'a/b/c.jpg' },
      expected: false,
    },
    {
      name: 'a single tech card',
      draft: { ...EMPTY_DRAFT, techCards: [{ name: 'Эспрессо', details: '' }] },
      expected: false,
    },
  ])('is $expected when $name', ({ draft, expected }) => {
    expect(isCheatSheetEmpty(draft)).toBe(expected);
  });
});
