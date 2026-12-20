export type ReleaseNoteItem = {
  titleKey: string;
  bodyKey: string;
};

export type ReleaseNote = {
  // Bump together with the release that ships the notes; a device shows the
  // sheet once per id.
  id: string;
  // Users created after this moment installed fresh and never see the sheet.
  releasedAt: string;
  titleKey: string;
  items: readonly ReleaseNoteItem[];
};

const item = (release: string, key: string): ReleaseNoteItem => ({
  titleKey: `whatsNew.releases.${release}.items.${key}.title`,
  bodyKey: `whatsNew.releases.${release}.items.${key}.body`,
});

export const CURRENT_RELEASE: ReleaseNote = {
  id: '2026-12-20',
  releasedAt: '2026-12-20T00:00:00.000Z',
  titleKey: 'whatsNew.releases.r20261220.title',
  items: [
    item('r20261220', 'darkTheme'),
    item('r20261220', 'cheatSheet'),
    item('r20261220', 'registry'),
    item('r20261220', 'notifications'),
    item('r20261220', 'complaints'),
    item('r20261220', 'visibility'),
  ],
};
