import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// In-memory access token store (never persisted in localStorage)
let accessToken = null;
let onSessionExpiredCallback = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function setOnSessionExpired(cb) {
  onSessionExpiredCallback = cb;
}

apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

const REFRESH_LOCK_NAME = 'campuspulse-auth-refresh';
const AUTH_CHANNEL_NAME = 'campuspulse-auth';
// How long a tab that lost a refresh race waits for the winning tab to confirm.
export const PEER_REFRESH_WAIT_MS = 1500;
let refreshPromise = null;

const TRANSIENT_NETWORK_CODES = new Set(['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT']);

/**
 * Whether a failed refresh means the session is over. Rate limiting (429), server
 * errors (5xx) and network failures or timeouts are temporary and say nothing about
 * the session, so they must not log the user out. Anything else, including 401/403
 * and errors we don't recognise, is treated as an ended session, as before.
 */
export function isSessionEndedError(error) {
  const status = error?.response?.status;
  if (status === 429 || status >= 500) return false;
  if (!error?.response && TRANSIENT_NETWORK_CODES.has(error?.code)) return false;
  return true;
}

function isStaleRefreshTokenError(error) {
  return (
    error?.response?.status === 401 &&
    error.response.data?.error?.code === 'INVALID_REFRESH_TOKEN'
  );
}

// Cross-tab signal: a tab posts "refreshed" after a successful rotation. It carries no
// token or user data; it only tells other tabs the shared cookie has just been replaced.
const authChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(AUTH_CHANNEL_NAME) : null;
authChannel?.unref?.(); // Node test environments only; browsers ignore this
let lastPeerRefreshAt = 0;
const peerRefreshWaiters = new Set();
authChannel?.addEventListener('message', (event) => {
  if (event.data?.type !== 'refreshed' || typeof event.data.at !== 'number') return;
  // Use the sender's completion time, not the arrival time, so a late-delivered
  // message about an older rotation is never mistaken for a new one.
  lastPeerRefreshAt = Math.max(lastPeerRefreshAt, event.data.at);
  peerRefreshWaiters.forEach((notify) => notify());
});

/** Resolve true once another tab reports a rotation at or after `since`, else false after the timeout. */
function waitForPeerRefresh(since, timeoutMs) {
  if (lastPeerRefreshAt >= since) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (rotated) => {
      clearTimeout(timer);
      peerRefreshWaiters.delete(onPeerRefresh);
      resolve(rotated);
    };
    const onPeerRefresh = () => {
      if (lastPeerRefreshAt >= since) finish(true);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    peerRefreshWaiters.add(onPeerRefresh);
  });
}

/** Send one refresh request, serialized across tabs with Web Locks when available. */
function sendRefreshExclusive() {
  const send = async () => {
    const sentAt = Date.now();
    try {
      const { data } = await apiClient.post('/auth/refresh');
      authChannel?.postMessage({ type: 'refreshed', at: Date.now() });
      return { session: data.data, sentAt };
    } catch (error) {
      return { error, sentAt };
    }
  };
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks?.request ? locks.request(REFRESH_LOCK_NAME, send) : send();
}

/**
 * Rotate the refresh-token cookie and return `{ user, accessToken }`.
 *
 * The server rotates the refresh token on every call and treats a stale token as
 * reuse (revoking the session), so refreshes must never run concurrently:
 * - Within one tab, concurrent callers share a single in-flight request.
 * - Across tabs (which share the cookie), the Web Locks API serializes requests so
 *   each one sends the cookie set by the previous response. Browsers without
 *   navigator.locks fall back to per-tab deduplication only.
 * The shared promise is cleared once it settles, so later refreshes run normally.
 *
 * Stale-token recovery: if this tab's request loses a race to another tab (401
 * INVALID_REFRESH_TOKEN) it retries exactly once, and only after another tab confirms
 * it has just rotated the shared cookie, so the retry sends the new token. It never
 * retries blindly: re-sending an unchanged stale token would trip the server's reuse
 * detection. The retry is an ordinary refresh, so every server-side check still applies.
 */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const first = await sendRefreshExclusive();
      if (!first.error) return first.session;
      if (!isStaleRefreshTokenError(first.error) || !authChannel) throw first.error;

      const peerRotated = await waitForPeerRefresh(first.sentAt, PEER_REFRESH_WAIT_MS);
      if (!peerRotated) throw first.error;

      const retry = await sendRefreshExclusive();
      if (retry.error) throw retry.error;
      return retry.session;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

let isRefreshing = false;
let failedQueue = [];

function processQueue(error, token = null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token);
  });
  failedQueue = [];
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const errorCode = error.response?.data?.error?.code;

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/refresh');

    if (status === 401 && !originalRequest?._retry && !isAuthEndpoint) {
      if (errorCode === 'INVALID_CREDENTIALS') {
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const session = await refreshSession();
        const newToken = session?.accessToken;
        setAccessToken(newToken);
        processQueue(null, newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Only a rejected session logs the user out. A 429, 5xx or network failure
        // leaves the session in place; the request fails with that error and the
        // next request retries the refresh.
        if (isSessionEndedError(refreshError)) {
          setAccessToken(null);
          if (onSessionExpiredCallback) {
            onSessionExpiredCallback();
          }
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);
