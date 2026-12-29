/**
 * Why the API rejected this device's session. Kept apart from api.ts so the auth context can
 * register a handler without depending on the API module (tests replace that module wholesale).
 */
export type SessionEndReason = 'invalid' | 'deactivated';

/** The `code` the backend sends with a 401 (back-end/src/middleware/authMiddleware.ts). */
export const SESSION_ENDED_CODES: Record<string, SessionEndReason> = {
  // Expired or revoked token.
  INVALID_TOKEN: 'invalid',
  // Revoked because the account was deactivated, possibly on another device.
  ACCOUNT_DEACTIVATED: 'deactivated',
};

let handleSessionEnded: ((reason: SessionEndReason) => void) | null = null;

/** Registers what to do when the API rejects this device's session. */
export const setSessionEndedHandler = (handler: ((reason: SessionEndReason) => void) | null) => {
  handleSessionEnded = handler;
};

export const notifySessionEnded = (reason: SessionEndReason) => {
  handleSessionEnded?.(reason);
};
