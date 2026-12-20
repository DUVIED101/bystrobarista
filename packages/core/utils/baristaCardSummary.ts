import type { BaristaProfile, WorkloadType } from '@bystrobarista/core/types/baristaProfile';
import { WORKLOAD_TYPES } from '@bystrobarista/core/types/baristaProfile';
import { isSchedulePattern } from '@bystrobarista/core/config/schedulePatterns';

export type BaristaCardSchedule =
  | { kind: 'pattern'; pattern: string }
  | { kind: 'days'; count: number };

export type BaristaCardSummary = {
  workload?: WorkloadType;
  extraWorkloadCount: number;
  schedule?: BaristaCardSchedule;
};

const pickSchedule = (
  patterns: readonly string[],
  days: readonly string[]
): BaristaCardSchedule | undefined => {
  const pattern = patterns.find(isSchedulePattern);
  if (pattern) return { kind: 'pattern', pattern };
  const dayCount = new Set(days).size;
  return dayCount > 0 ? { kind: 'days', count: dayCount } : undefined;
};

export const summarizeBaristaPreferences = (
  profile: Pick<BaristaProfile, 'workloadTypes' | 'preferredSchedulePatterns' | 'availableDays'>
): BaristaCardSummary => {
  const workloads = WORKLOAD_TYPES.filter(w => profile.workloadTypes.includes(w));
  const schedule = pickSchedule(profile.preferredSchedulePatterns, profile.availableDays);
  return {
    ...(workloads[0] && { workload: workloads[0] }),
    extraWorkloadCount: Math.max(0, workloads.length - 1),
    ...(schedule && { schedule }),
  };
};
