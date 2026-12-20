import type { BranchCheatSheetId, BranchId } from './ids';

export const TECH_CARDS_MAX = 20;

export type TechCard = {
  name: string;
  details: string;
};

export type BranchCheatSheet = {
  id: BranchCheatSheetId;
  branchId: BranchId;
  registerPhotoPath: string | null;
  wifiName: string | null;
  wifiPassword: string | null;
  seniorContactName: string | null;
  seniorContactPhone: string | null;
  techCards: TechCard[];
  notes: string | null;
  updatedAt: string;
};

export type BranchCheatSheetDraft = Omit<BranchCheatSheet, 'id' | 'branchId' | 'updatedAt'>;
