const mockOpenPicker = jest.fn();

jest.mock('react-native-image-crop-picker', () => ({
  __esModule: true,
  default: { openPicker: (...args: unknown[]) => mockOpenPicker(...args) },
}));

jest.mock('i18next', () => ({
  __esModule: true,
  default: { t: (key: string) => `t:${key}` },
}));

// Import after jest.mock so the adapter receives the mocked picker.
import { nativePhotoPicker } from './photoPicker';

const JPEG = {
  path: '/tmp/react-native-image-crop-picker/a.jpg',
  size: 73756,
  mime: 'image/jpeg',
  filename: 'a.jpg',
};

describe('nativePhotoPicker.pick', () => {
  beforeEach(() => {
    mockOpenPicker.mockReset();
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { selectionLimit: 1, maxFiles: 1 },
    { selectionLimit: undefined, maxFiles: 1 },
    { selectionLimit: 5, maxFiles: 5 },
  ])(
    'opens the multi-select flow with maxFiles=$maxFiles for selectionLimit=$selectionLimit',
    async ({ selectionLimit, maxFiles }) => {
      mockOpenPicker.mockResolvedValue([JPEG]);

      await nativePhotoPicker.pick({ selectionLimit, quality: 0.8 });

      expect(mockOpenPicker.mock.calls).toEqual([
        [
          {
            multiple: true,
            maxFiles,
            mediaType: 'photo',
            compressImageQuality: 0.8,
            compressImageMaxWidth: 2000,
            compressImageMaxHeight: 2000,
            forceJpg: true,
            includeBase64: false,
            loadingLabelText: 't:common.loading',
          },
        ],
      ]);
    }
  );

  it('maps the picked image to an accepted asset', async () => {
    mockOpenPicker.mockResolvedValue([JPEG]);

    const result = await nativePhotoPicker.pick({ selectionLimit: 1 });

    expect(result).toEqual({
      accepted: [{ uri: JPEG.path, fileSize: JPEG.size, type: JPEG.mime, fileName: JPEG.filename }],
      rejections: [],
    });
  });

  it('returns null when the user cancels', async () => {
    mockOpenPicker.mockRejectedValue({ code: 'E_PICKER_CANCELLED' });

    await expect(nativePhotoPicker.pick({ selectionLimit: 1 })).resolves.toBeNull();
  });
});
