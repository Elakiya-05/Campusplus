import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  getAccessToken,
  isSessionEndedError,
  refreshSession,
  setAccessToken,
  setOnSessionExpired,
} from '../api/axios';

const session = (token) => ({ data: { data: { accessToken: token, user: { _id: 'u1' } } } });

/** An axios error shaped like the CampusPulse API's error contract. */
function apiError(status, code, message = code, config = {}) {
  const response = { status, data: { success: false, error: { code, message } }, headers: {}, config };
  return new AxiosError(message, `ERR_${status}`, config, null, response);
}

/** Copy of `error` tied to the request it answers, as a real axios error would be. */
function forRequest(error, config) {
  if (!error.response) return Object.assign(new AxiosError(error.message, error.code, config), { cause: error });
  const { code, message } = error.response.data.error;
  return apiError(error.response.status, code, message, config);
}

/** A second "tab": same channel name as the app, separate BroadcastChannel instance. */
function peerTab() {
  const channel = new BroadcastChannel('campuspulse-auth');
  return {
    announceRefreshed: (at = Date.now()) => channel.postMessage({ type: 'refreshed', at }),
    close: () => channel.close(),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('refreshSession (shared in-flight refresh)', () => {
  it('reuses one request for simultaneous callers in the same tab', async () => {
    let resolvePost;
    const post = vi
      .spyOn(apiClient, 'post')
      .mockImplementation(() => new Promise((resolve) => (resolvePost = resolve)));

    const first = refreshSession();
    const second = refreshSession();
    expect(second).toBe(first);

    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    resolvePost(session('token-1'));
    const [a, b] = await Promise.all([first, second]);

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/auth/refresh');
    expect(a.accessToken).toBe('token-1');
    expect(b).toBe(a);
  });

  it('clears the shared promise after success so a later refresh sends a new request', async () => {
    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce(session('token-1'))
      .mockResolvedValueOnce(session('token-2'));

    expect((await refreshSession()).accessToken).toBe('token-1');
    expect((await refreshSession()).accessToken).toBe('token-2');
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('rejects every waiting caller on failure, then allows a fresh retry', async () => {
    const failure = apiError(401, 'REFRESH_TOKEN_EXPIRED');
    const post = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(session('token-after-login'));

    const results = await Promise.allSettled([refreshSession(), refreshSession()]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(results[0].reason).toBe(failure);
    expect(post).toHaveBeenCalledTimes(1);

    expect((await refreshSession()).accessToken).toBe('token-after-login');
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('serializes refreshes across tabs with the Web Locks API when available', async () => {
    const request = vi.fn((name, callback) => callback());
    vi.stubGlobal('navigator', { ...navigator, locks: { request } });
    vi.spyOn(apiClient, 'post').mockResolvedValue(session('locked-token'));

    expect((await refreshSession()).accessToken).toBe('locked-token');
    expect(request).toHaveBeenCalledWith('campuspulse-auth-refresh', expect.any(Function));
  });
});

describe('stale-token recovery across tabs', () => {
  let peer;
  beforeEach(() => {
    peer = peerTab();
  });
  afterEach(() => peer.close());

  it('retries once after another tab confirms it rotated the shared cookie', async () => {
    const post = vi.spyOn(apiClient, 'post').mockImplementation(async () => {
      if (post.mock.calls.length === 1) {
        // This tab lost the race: another tab rotated the token and says so
        peer.announceRefreshed();
        throw apiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh session is no longer valid');
      }
      return session('token-from-new-cookie');
    });

    expect((await refreshSession()).accessToken).toBe('token-from-new-cookie');
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('also recovers when the other tab confirms shortly after the stale response', async () => {
    const post = vi
      .spyOn(apiClient, 'post')
      .mockRejectedValueOnce(apiError(401, 'INVALID_REFRESH_TOKEN'))
      .mockResolvedValueOnce(session('token-after-wait'));

    const pending = refreshSession();
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    setTimeout(() => peer.announceRefreshed(), 100);

    expect((await pending).accessToken).toBe('token-after-wait');
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('never retries blindly: without a confirmation from another tab it gives up after one request', async () => {
    const stale = apiError(401, 'INVALID_REFRESH_TOKEN');
    const post = vi.spyOn(apiClient, 'post').mockRejectedValue(stale);

    await expect(refreshSession()).rejects.toBe(stale);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('ignores a late-delivered message about a rotation that happened before its request', async () => {
    const stale = apiError(401, 'INVALID_REFRESH_TOKEN');
    const post = vi.spyOn(apiClient, 'post').mockImplementation(async () => {
      peer.announceRefreshed(Date.now() - 60_000); // an old rotation, arriving now
      throw stale;
    });

    await expect(refreshSession()).rejects.toBe(stale);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('retries at most once even if the retry is also stale', async () => {
    const post = vi.spyOn(apiClient, 'post').mockImplementation(async () => {
      peer.announceRefreshed();
      throw apiError(401, 'INVALID_REFRESH_TOKEN');
    });

    await expect(refreshSession()).rejects.toMatchObject({ response: { status: 401 } });
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('does not retry other failures such as rate limiting or an expired session', async () => {
    for (const failure of [apiError(429, 'RATE_LIMIT_EXCEEDED'), apiError(401, 'REFRESH_TOKEN_EXPIRED')]) {
      const post = vi.spyOn(apiClient, 'post').mockImplementation(async () => {
        peer.announceRefreshed();
        throw failure;
      });
      await expect(refreshSession()).rejects.toBe(failure);
      expect(post).toHaveBeenCalledTimes(1);
      vi.restoreAllMocks();
    }
  });
});

describe('isSessionEndedError', () => {
  it('keeps the session only for clearly temporary failures', () => {
    expect(isSessionEndedError(apiError(401, 'INVALID_REFRESH_TOKEN'))).toBe(true);
    expect(isSessionEndedError(apiError(403, 'ACCOUNT_DEACTIVATED'))).toBe(true);
    expect(isSessionEndedError(new Error('unrecognised failure'))).toBe(true);
    expect(isSessionEndedError(apiError(429, 'RATE_LIMIT_EXCEEDED'))).toBe(false);
    expect(isSessionEndedError(apiError(500, 'INTERNAL_SERVER_ERROR'))).toBe(false);
    expect(isSessionEndedError(new AxiosError('Network Error', 'ERR_NETWORK'))).toBe(false);
    expect(isSessionEndedError(new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED'))).toBe(false);
  });
});

describe('401 interceptor: refresh failures', () => {
  let originalAdapter;
  let sessionExpired;

  beforeEach(() => {
    originalAdapter = apiClient.defaults.adapter;
    sessionExpired = vi.fn();
    setOnSessionExpired(sessionExpired);
    setAccessToken('expired-access-token');
  });
  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    setOnSessionExpired(null);
    setAccessToken(null);
  });

  /** Route requests: protected API calls get 401 (access token expired); refresh gets `refreshError`. */
  function respondWith(refreshError) {
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') throw forRequest(refreshError, config);
      throw apiError(401, 'TOKEN_EXPIRED', 'Access token expired', config);
    };
  }

  it('does not log the user out when the refresh is rate limited (429)', async () => {
    respondWith(apiError(429, 'RATE_LIMIT_EXCEEDED', 'Too many authentication attempts. Please try again later.'));

    await expect(apiClient.get('/bookings')).rejects.toMatchObject({
      response: { status: 429, data: { error: { code: 'RATE_LIMIT_EXCEEDED' } } },
    });
    expect(sessionExpired).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('expired-access-token');
  });

  it('does not log the user out on a server or network error during refresh', async () => {
    respondWith(apiError(503, 'SERVICE_UNAVAILABLE'));
    await expect(apiClient.get('/bookings')).rejects.toMatchObject({ response: { status: 503 } });
    respondWith(new AxiosError('Network Error', 'ERR_NETWORK'));
    await expect(apiClient.get('/bookings')).rejects.toMatchObject({ code: 'ERR_NETWORK' });
    expect(sessionExpired).not.toHaveBeenCalled();
  });

  it('still logs the user out when the server rejects the refresh session (401)', async () => {
    respondWith(apiError(401, 'REFRESH_TOKEN_EXPIRED', 'Session expired. Please log in again.'));

    await expect(apiClient.get('/bookings')).rejects.toMatchObject({ response: { status: 401 } });
    expect(sessionExpired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });
});
