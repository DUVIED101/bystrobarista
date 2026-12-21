"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { CheatSheetService } from "@bystrobarista/core/services/CheatSheetService";
import { useAuthStore } from "@bystrobarista/core/stores/authStore";
import {
  pickPhotos,
  reportRejections,
} from "@bystrobarista/core/utils/pickPhotos";
import {
  TECH_CARDS_MAX,
  type BranchCheatSheetDraft,
  type TechCard,
} from "@bystrobarista/core/types/cheatSheet";
import type { BranchId, UserId } from "@bystrobarista/core/types/ids";

const EMPTY_DRAFT: BranchCheatSheetDraft = {
  registerPhotoPath: null,
  wifiName: null,
  wifiPassword: null,
  seniorContactName: null,
  seniorContactPhone: null,
  techCards: [],
  notes: null,
};

const fieldLabel = "text-sm font-semibold text-ink";
const fieldHint = "text-xs text-ink-secondary";
const input =
  "w-full rounded-input border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-primary";

export default function CheatSheetEditPage(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useParams<{ branchId: string }>();
  const branchId = params.branchId as BranchId;
  const branchName = useSearchParams().get("name") ?? "";
  const ownerId = useAuthStore((s) => s.user?.id) as UserId | undefined;

  const [draft, setDraft] = useState<BranchCheatSheetDraft>(EMPTY_DRAFT);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Storage paths for orphan cleanup: the photo stored on the server, and
  // every photo uploaded on this page that hasn't been saved yet.
  const savedPhotoPathRef = useRef<string | null>(null);
  const unsavedUploadsRef = useRef<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sheet = await CheatSheetService.getForBranch(branchId);
        if (!sheet || cancelled) return;
        savedPhotoPathRef.current = sheet.registerPhotoPath;
        setDraft({
          registerPhotoPath: sheet.registerPhotoPath,
          wifiName: sheet.wifiName,
          wifiPassword: sheet.wifiPassword,
          seniorContactName: sheet.seniorContactName,
          seniorContactPhone: sheet.seniorContactPhone,
          techCards: sheet.techCards,
          notes: sheet.notes,
        });
        if (sheet.registerPhotoPath) {
          const url = await CheatSheetService.getRegisterPhotoUrl(
            sheet.registerPhotoPath,
          );
          if (!cancelled) setPhotoPreview(url);
        }
      } catch {
        if (!cancelled) setError(t("cheatSheet.loadFailed"));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [branchId, t]);

  useEffect(
    () => () => {
      const unsaved = unsavedUploadsRef.current;
      if (unsaved.length > 0) {
        void CheatSheetService.removeRegisterPhotos(unsaved).catch(() => {});
      }
    },
    [],
  );

  const patch = (changes: Partial<BranchCheatSheetDraft>): void =>
    setDraft((prev) => ({ ...prev, ...changes }));

  const updateTechCard = (index: number, changes: Partial<TechCard>): void =>
    setDraft((prev) => ({
      ...prev,
      techCards: prev.techCards.map((card, i) =>
        i === index ? { ...card, ...changes } : card,
      ),
    }));

  const handlePickPhoto = async (): Promise<void> => {
    if (!ownerId) return;
    const picked = await pickPhotos({ quality: 0.8, selectionLimit: 1 });
    if (!picked || !reportRejections(t, picked)) return;
    const uri = picked.accepted[0]?.uri;
    if (!uri) return;
    setIsUploading(true);
    setError(null);
    try {
      const path = await CheatSheetService.uploadRegisterPhoto(
        ownerId,
        branchId,
        uri,
      );
      unsavedUploadsRef.current.push(path);
      patch({ registerPhotoPath: path });
      setPhotoPreview(uri);
    } catch {
      setError(t("cheatSheet.photoUploadFailed"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleSave = async (): Promise<void> => {
    setIsSaving(true);
    setError(null);
    try {
      await CheatSheetService.save(branchId, draft);
      const kept = draft.registerPhotoPath;
      const obsolete = [
        savedPhotoPathRef.current,
        ...unsavedUploadsRef.current,
      ].filter((path): path is string => !!path && path !== kept);
      savedPhotoPathRef.current = kept;
      unsavedUploadsRef.current = [];
      void CheatSheetService.removeRegisterPhotos(obsolete).catch(() => {});
      await queryClient.invalidateQueries({
        queryKey: ["cheatSheet", branchId],
      });
      router.push("/branches");
    } catch {
      setError(t("cheatSheet.saveFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl text-sm text-ink-secondary">
        {t("common.loading")}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl pb-16">
      <Link href="/branches" className="text-sm font-medium text-primary">
        ← {t("nav.branches")}
      </Link>
      <h1 className="mt-2 text-2xl font-bold">{t("cheatSheet.title")}</h1>
      {branchName && (
        <p className="mt-1 font-semibold text-ink-secondary">{branchName}</p>
      )}
      <p className="mt-2 text-sm text-ink-secondary">
        {t("cheatSheet.editorHint")}
      </p>

      <div className="mt-6 flex flex-col gap-6 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-col gap-2">
          <span className={fieldLabel}>{t("cheatSheet.registerPhoto")}</span>
          <span className={fieldHint}>{t("cheatSheet.registerPhotoHint")}</span>
          {photoPreview ? (
            <div>
              <img
                src={photoPreview}
                alt=""
                className="aspect-[4/3] w-full rounded-input bg-bg-secondary object-cover"
              />
              <div className="mt-2 flex gap-5">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => void handlePickPhoto()}
                  className="text-sm font-semibold text-primary disabled:opacity-50"
                >
                  {t("cheatSheet.replacePhoto")}
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => {
                    patch({ registerPhotoPath: null });
                    setPhotoPreview(null);
                  }}
                  className="text-sm font-semibold text-error disabled:opacity-50"
                >
                  {t("common.delete")}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={isUploading}
              onClick={() => void handlePickPhoto()}
              className="flex h-28 items-center justify-center rounded-input border border-dashed border-line bg-bg-secondary text-sm font-semibold text-primary disabled:opacity-50"
            >
              {isUploading ? t("common.loading") : t("cheatSheet.addPhoto")}
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span className={fieldLabel}>{t("cheatSheet.wifi")}</span>
          <input
            className={input}
            value={draft.wifiName ?? ""}
            onChange={(e) => patch({ wifiName: e.target.value })}
            placeholder={t("cheatSheet.wifiNamePlaceholder")}
            maxLength={64}
            autoComplete="off"
          />
          <input
            className={input}
            value={draft.wifiPassword ?? ""}
            onChange={(e) => patch({ wifiPassword: e.target.value })}
            placeholder={t("cheatSheet.wifiPasswordPlaceholder")}
            maxLength={128}
            autoComplete="off"
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className={fieldLabel}>{t("cheatSheet.seniorContact")}</span>
          <input
            className={input}
            value={draft.seniorContactName ?? ""}
            onChange={(e) => patch({ seniorContactName: e.target.value })}
            placeholder={t("cheatSheet.seniorNamePlaceholder")}
            maxLength={100}
          />
          <input
            className={input}
            type="tel"
            value={draft.seniorContactPhone ?? ""}
            onChange={(e) => patch({ seniorContactPhone: e.target.value })}
            placeholder={t("cheatSheet.seniorPhonePlaceholder")}
            maxLength={32}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className={fieldLabel}>{t("cheatSheet.techCards")}</span>
          <span className={fieldHint}>{t("cheatSheet.techCardsHint")}</span>
          {draft.techCards.map((card, index) => (
            <div key={index} className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <input
                  className={input}
                  value={card.name}
                  onChange={(e) =>
                    updateTechCard(index, { name: e.target.value })
                  }
                  placeholder={t("cheatSheet.techCardNamePlaceholder")}
                  maxLength={60}
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      techCards: prev.techCards.filter((_, i) => i !== index),
                    }))
                  }
                  aria-label={t("cheatSheet.removeTechCard")}
                  className="shrink-0 px-2 text-lg text-ink-secondary"
                >
                  ✕
                </button>
              </div>
              <input
                className={input}
                value={card.details}
                onChange={(e) =>
                  updateTechCard(index, { details: e.target.value })
                }
                placeholder={t("cheatSheet.techCardDetailsPlaceholder")}
                maxLength={200}
              />
            </div>
          ))}
          {draft.techCards.length < TECH_CARDS_MAX && (
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  techCards: [...prev.techCards, { name: "", details: "" }],
                }))
              }
              className="self-start text-sm font-semibold text-primary"
            >
              {t("cheatSheet.addTechCard")}
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span className={fieldLabel}>{t("cheatSheet.notes")}</span>
          <textarea
            className={`${input} min-h-24`}
            value={draft.notes ?? ""}
            onChange={(e) => patch({ notes: e.target.value })}
            placeholder={t("cheatSheet.notesPlaceholder")}
            maxLength={2000}
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={isSaving || isUploading}
          onClick={() => void handleSave()}
          className="min-h-[44px] rounded-input bg-primary text-sm font-semibold text-on-primary disabled:opacity-60"
        >
          {isSaving ? t("common.loading") : t("common.save")}
        </button>
      </div>
    </div>
  );
}
