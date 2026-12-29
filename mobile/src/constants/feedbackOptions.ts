/** Must match the backend's submitFeedbackSchema (back-end/src/middleware/schemas.ts). */
export const FEEDBACK_CATEGORIES = [
  'Bug or Technical Issue',
  'Feature Suggestion',
  'Profile or Account Feedback',
  'Messaging Feedback',
  'Discovery / Matching Feedback',
  'Community or Safety Feedback',
  'General App Experience',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_MESSAGE_MAX_LENGTH = 2000;
