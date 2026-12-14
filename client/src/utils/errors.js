export function parseRetryAfterSeconds(err) {
  const headerVal = err?.response?.headers?.['retry-after'];
  if (headerVal !== undefined && headerVal !== null) {
    const parsed = Number(headerVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.ceil(parsed);
    }
  }
  const bodyVal = err?.response?.data?.error?.retryAfterSeconds;
  if (Number.isFinite(bodyVal) && bodyVal > 0) {
    return Math.ceil(bodyVal);
  }
  return null;
}

export function formatRetryWait(seconds) {
  if (!seconds || seconds <= 0) return 'a moment';
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function extractErrorMessage(err, fallback = 'Something went wrong') {
  if (err?.response?.status === 429) {
    const retrySeconds = parseRetryAfterSeconds(err);
    const baseMsg =
      err?.response?.data?.error?.message || 'Too many requests.';
    if (retrySeconds) {
      return `${baseMsg} Please retry in ${formatRetryWait(retrySeconds)}.`;
    }
    return baseMsg;
  }

  const apiError = err?.response?.data?.error;
  if (apiError?.message) {
    if (apiError.details && typeof apiError.details === 'object') {
      const firstField = Object.values(apiError.details).flat()[0];
      if (firstField) return `${apiError.message}: ${firstField}`;
    }
    return apiError.message;
  }

  if (err?.code === 'ERR_NETWORK' || (!err?.response && err?.message === 'Network Error')) {
    return 'Unable to reach the CampusPulse API server. Ensure the backend is running on http://localhost:5000.';
  }

  return err?.message || fallback;
}

export function extractErrorCode(err) {
  return err?.response?.data?.error?.code || null;
}
