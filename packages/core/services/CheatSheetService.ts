import { supabase } from '../config/supabase';
import { uploadImageToBucket } from '../utils/storage';
import { buildCheatSheetPhotoPath } from '../utils/storagePaths';
import type { BranchCheatSheet, BranchCheatSheetDraft, TechCard } from '../types/cheatSheet';
import type { BranchCheatSheetId, BranchId, UserId } from '../types/ids';

const TABLE = 'branch_cheat_sheets';
const BUCKET = 'cheat-sheet-photos';
const SIGNED_URL_TTL_SECONDS = 3600;

type CheatSheetRow = {
  id: string;
  branch_id: string;
  register_photo_path: string | null;
  wifi_name: string | null;
  wifi_password: string | null;
  senior_contact_name: string | null;
  senior_contact_phone: string | null;
  tech_cards: TechCard[] | null;
  notes: string | null;
  updated_at: string;
};

const mapRow = (row: CheatSheetRow): BranchCheatSheet => ({
  id: row.id as BranchCheatSheetId,
  branchId: row.branch_id as BranchId,
  registerPhotoPath: row.register_photo_path,
  wifiName: row.wifi_name,
  wifiPassword: row.wifi_password,
  seniorContactName: row.senior_contact_name,
  seniorContactPhone: row.senior_contact_phone,
  techCards: row.tech_cards ?? [],
  notes: row.notes,
  updatedAt: row.updated_at,
});

const trimOrNull = (value: string | null): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export const normalizeDraft = (draft: BranchCheatSheetDraft): BranchCheatSheetDraft => ({
  registerPhotoPath: draft.registerPhotoPath,
  wifiName: trimOrNull(draft.wifiName),
  // Leading/trailing spaces can be part of a real password.
  wifiPassword: draft.wifiPassword?.trim() ? draft.wifiPassword : null,
  seniorContactName: trimOrNull(draft.seniorContactName),
  seniorContactPhone: trimOrNull(draft.seniorContactPhone),
  techCards: draft.techCards
    .map(card => ({ name: card.name.trim(), details: card.details.trim() }))
    .filter(card => card.name || card.details),
  notes: trimOrNull(draft.notes),
});

export const isCheatSheetEmpty = (sheet: BranchCheatSheetDraft): boolean => {
  const normalized = normalizeDraft(sheet);
  return (
    !normalized.registerPhotoPath &&
    !normalized.wifiName &&
    !normalized.wifiPassword &&
    !normalized.seniorContactName &&
    !normalized.seniorContactPhone &&
    normalized.techCards.length === 0 &&
    !normalized.notes
  );
};

export const CheatSheetService = {
  async getForBranch(branchId: BranchId): Promise<BranchCheatSheet | null> {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .eq('branch_id', branchId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapRow(data as CheatSheetRow) : null;
  },

  async save(branchId: BranchId, draft: BranchCheatSheetDraft): Promise<BranchCheatSheet> {
    const normalized = normalizeDraft(draft);
    const { data, error } = await supabase
      .from(TABLE)
      .upsert(
        {
          branch_id: branchId,
          register_photo_path: normalized.registerPhotoPath,
          wifi_name: normalized.wifiName,
          wifi_password: normalized.wifiPassword,
          senior_contact_name: normalized.seniorContactName,
          senior_contact_phone: normalized.seniorContactPhone,
          tech_cards: normalized.techCards,
          notes: normalized.notes,
        },
        { onConflict: 'branch_id' }
      )
      .select()
      .single();
    if (error) throw error;
    return mapRow(data as CheatSheetRow);
  },

  async uploadRegisterPhoto(ownerId: UserId, branchId: BranchId, uri: string): Promise<string> {
    const path = buildCheatSheetPhotoPath(ownerId, branchId, Date.now());
    await uploadImageToBucket({ bucket: BUCKET, path, uri });
    return path;
  },

  async removeRegisterPhotos(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await supabase.storage.from(BUCKET).remove(paths);
    if (error) throw error;
  },

  async getRegisterPhotoUrl(path: string): Promise<string> {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (error) throw error;
    return data.signedUrl;
  },
};
