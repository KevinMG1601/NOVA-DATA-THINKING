export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/** Solo modo demo (`config.demo`). Producción usa Firebase ID token, nunca esta clave. */
export const DEMO_TOKEN_KEY = 'operation-token';
export const ACTIVE_BRANCH_KEY = 'operation-active-branch';
export const THEME_KEY = 'carbones-theme';
export const SIDEBAR_KEY = 'carbones-sidebar-collapsed';
export const LAST_ACTIVITY_KEY = 'carbones-last-activity';
export const PUSH_TOKEN_KEY = 'carbones-push-token';
export const SESSION_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
