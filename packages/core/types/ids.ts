type Brand<K, T> = K & { __brand: T };

export type UserId = Brand<string, 'UserId'>;
export type ApplicationId = Brand<string, 'ApplicationId'>;
export type ReviewId = Brand<string, 'ReviewId'>;
export type BaristaProfileId = Brand<string, 'BaristaProfileId'>;
export type WorkExperienceId = Brand<string, 'WorkExperienceId'>;
export type NotificationId = Brand<string, 'NotificationId'>;
export type JobId = Brand<string, 'JobId'>;
export type JobOfferId = Brand<string, 'JobOfferId'>;
export type DisputeId = Brand<string, 'DisputeId'>;
export type ShiftIncidentId = Brand<string, 'ShiftIncidentId'>;
export type UserReportId = Brand<string, 'UserReportId'>;
export type EmploymentId = Brand<string, 'EmploymentId'>;
export type BranchId = Brand<string, 'BranchId'>;
export type BranchCheatSheetId = Brand<string, 'BranchCheatSheetId'>;
