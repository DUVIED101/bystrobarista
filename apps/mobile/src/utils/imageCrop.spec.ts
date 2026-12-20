const mockOpenPicker = jest.fn();

jest.mock('react-native-image-crop-picker', () => ({
  __esModule: true,
  default: { openPicker: (...args: unknown[]) => mockOpenPicker(...args) },
}));

jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn() }));

jest.mock('i18next', () => ({
  __esModule: true,
  default: { t: (key: string) => `t:${key}` },
}));

// Import after jest.mock so the helpers receive the mocked modules.
import { pickAndCropAvatar, pickAndCropRect } from './imageCrop';

const LOCALIZED = {
  cropperCancelText: 't:common.cancel',
  cropperChooseText: 't:common.choose',
  loadingLabelText: 't:common.loading',
};

const CROPPED = { path: '/tmp/crop.jpg', size: 50_000, mime: 'image/jpeg' };

describe('cropper labels', () => {
  beforeEach(() => {
    mockOpenPicker.mockReset();
    mockOpenPicker.mockResolvedValue(CROPPED);
  });

  it.each([
    { name: 'pickAndCropAvatar', run: () => pickAndCropAvatar(800) },
    { name: 'pickAndCropRect', run: () => pickAndCropRect(1200, 900) },
  ])('$name passes localized cropper button and loading labels', async ({ run }) => {
    await expect(run()).resolves.toEqual({ ok: true, uri: CROPPED.path });

    expect(mockOpenPicker.mock.calls[0][0]).toMatchObject(LOCALIZED);
  });
});
