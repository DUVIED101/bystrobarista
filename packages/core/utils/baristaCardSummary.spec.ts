import type { BaristaProfile } from '@bystrobarista/core/types/baristaProfile';
import { summarizeBaristaPreferences, type BaristaCardSummary } from './baristaCardSummary';

type SummaryInput = Pick<
  BaristaProfile,
  'workloadTypes' | 'preferredSchedulePatterns' | 'availableDays'
>;

const EMPTY: SummaryInput = { workloadTypes: [], preferredSchedulePatterns: [], availableDays: [] };

describe('summarizeBaristaPreferences', () => {
  it.each<{ name: string; input: SummaryInput; expected: BaristaCardSummary }>([
    {
      name: 'returns nothing to show for an empty profile',
      input: EMPTY,
      expected: { extraWorkloadCount: 0 },
    },
    {
      name: 'picks the workload that comes first in canonical order, not selection order',
      input: { ...EMPTY, workloadTypes: ['flexible', 'part_time', 'full_time'] },
      expected: { workload: 'full_time', extraWorkloadCount: 2 },
    },
    {
      name: 'shows a single workload with no overflow',
      input: { ...EMPTY, workloadTypes: ['weekends_only'] },
      expected: { workload: 'weekends_only', extraWorkloadCount: 0 },
    },
    {
      name: 'prefers the first valid schedule pattern over available days',
      input: {
        ...EMPTY,
        preferredSchedulePatterns: ['2/2', '5/2'],
        availableDays: ['mon', 'tue'],
      },
      expected: { extraWorkloadCount: 0, schedule: { kind: 'pattern', pattern: '2/2' } },
    },
    {
      name: 'skips half-typed draft patterns',
      input: { ...EMPTY, preferredSchedulePatterns: ['/', '3/'], availableDays: ['sat', 'sun'] },
      expected: { extraWorkloadCount: 0, schedule: { kind: 'days', count: 2 } },
    },
    {
      name: 'counts distinct available days when no pattern is set',
      input: { ...EMPTY, availableDays: ['mon', 'wed', 'wed', 'fri'] },
      expected: { extraWorkloadCount: 0, schedule: { kind: 'days', count: 3 } },
    },
    {
      name: 'combines workload and schedule',
      input: {
        workloadTypes: ['part_time'],
        preferredSchedulePatterns: ['5/2'],
        availableDays: [],
      },
      expected: {
        workload: 'part_time',
        extraWorkloadCount: 0,
        schedule: { kind: 'pattern', pattern: '5/2' },
      },
    },
  ])('$name', ({ input, expected }) => {
    expect(summarizeBaristaPreferences(input)).toEqual(expected);
  });
});
