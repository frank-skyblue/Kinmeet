/** Must match the backend's submitSupportRequestSchema (back-end/src/middleware/schemas.ts). */
export const SUPPORT_ISSUE_TYPES = [
  'Account issue',
  'Login/password issue',
  'Profile issue',
  'Technical problem',
  'Safety concern',
  'Other',
] as const;

export type SupportIssueType = (typeof SUPPORT_ISSUE_TYPES)[number];

export const SUPPORT_SUBJECT_MAX_LENGTH = 100;
export const SUPPORT_MESSAGE_MAX_LENGTH = 2000;
