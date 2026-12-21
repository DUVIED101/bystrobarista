"use client";

/* eslint-disable @next/next/no-img-element */

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  CheatSheetService,
  isCheatSheetEmpty,
} from "@bystrobarista/core/services/CheatSheetService";
import type { ApplicationStatus } from "@bystrobarista/core/types/application";
import type { BranchId } from "@bystrobarista/core/types/ids";
import { ImageLightbox } from "@/components/ImageLightbox";

const LOCKED_TEASER_STATUSES: ReadonlyArray<ApplicationStatus> = [
  "pending",
  "under_review",
];

const label =
  "mb-1 text-xs font-semibold uppercase tracking-wide text-ink-secondary";

export function CheatSheetCard({
  branchId,
  status,
}: {
  branchId: BranchId;
  status: ApplicationStatus;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const isUnlocked = status === "accepted";
  const [photoOpen, setPhotoOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["cheatSheet", branchId],
    enabled: isUnlocked,
    queryFn: async () => {
      const sheet = await CheatSheetService.getForBranch(branchId);
      const photoUrl = sheet?.registerPhotoPath
        ? await CheatSheetService.getRegisterPhotoUrl(sheet.registerPhotoPath)
        : null;
      return { sheet, photoUrl };
    },
  });

  if (!isUnlocked && !LOCKED_TEASER_STATUSES.includes(status)) return null;

  const sheet = data?.sheet ?? null;
  const photoUrl = data?.photoUrl ?? null;

  return (
    <section className="mt-4 rounded-card border border-line bg-surface p-4">
      <h2 className="mb-3 text-base font-semibold">{t("cheatSheet.title")}</h2>

      {!isUnlocked ? (
        <div className="flex items-center gap-3 rounded-input bg-bg-secondary p-3">
          <span aria-hidden="true" className="text-lg">
            🔒
          </span>
          <p className="text-sm text-ink-secondary">
            {t("cheatSheet.lockedHint")}
          </p>
        </div>
      ) : isLoading ? (
        <p className="text-sm text-ink-secondary">{t("common.loading")}</p>
      ) : isError ? (
        <p className="text-sm text-ink-secondary">
          {t("cheatSheet.loadFailed")}
        </p>
      ) : !sheet || isCheatSheetEmpty(sheet) ? (
        <p className="text-sm text-ink-secondary">
          {t("cheatSheet.notFilled")}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {photoUrl && (
            <div>
              <p className={label}>{t("cheatSheet.registerPhoto")}</p>
              <button
                type="button"
                onClick={() => setPhotoOpen(true)}
                aria-label={t("cheatSheet.registerPhotoOpen")}
                className="block w-full"
              >
                <img
                  src={photoUrl}
                  alt=""
                  className="aspect-[4/3] w-full rounded-input bg-bg-secondary object-cover"
                />
              </button>
            </div>
          )}

          {(sheet.wifiName || sheet.wifiPassword) && (
            <div>
              <p className={label}>{t("cheatSheet.wifi")}</p>
              {sheet.wifiName && (
                <p className="select-all">
                  {t("cheatSheet.wifiNameValue", { name: sheet.wifiName })}
                </p>
              )}
              {sheet.wifiPassword && (
                <p className="select-all">
                  {t("cheatSheet.wifiPasswordValue", {
                    password: sheet.wifiPassword,
                  })}
                </p>
              )}
            </div>
          )}

          {(sheet.seniorContactName || sheet.seniorContactPhone) && (
            <div>
              <p className={label}>{t("cheatSheet.seniorContact")}</p>
              {sheet.seniorContactName && <p>{sheet.seniorContactName}</p>}
              {sheet.seniorContactPhone && (
                <a
                  href={`tel:${sheet.seniorContactPhone}`}
                  className="font-semibold text-primary"
                >
                  {sheet.seniorContactPhone}
                </a>
              )}
            </div>
          )}

          {sheet.techCards.length > 0 && (
            <div>
              <p className={label}>{t("cheatSheet.techCards")}</p>
              <ul className="divide-y divide-line">
                {sheet.techCards.map((card, index) => (
                  <li key={`${index}-${card.name}`} className="py-2">
                    {card.name && <p className="font-semibold">{card.name}</p>}
                    {card.details && <p className="text-sm">{card.details}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sheet.notes && (
            <div>
              <p className={label}>{t("cheatSheet.notes")}</p>
              <p className="whitespace-pre-line text-sm">{sheet.notes}</p>
            </div>
          )}
        </div>
      )}

      {photoOpen && photoUrl && (
        <ImageLightbox
          photos={[photoUrl]}
          onClose={() => setPhotoOpen(false)}
        />
      )}
    </section>
  );
}
