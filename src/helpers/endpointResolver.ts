const isHttpOrigin = (origin: string): boolean => {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const getDefaultUseCurrentOrigin = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }
  const config = (window as any).plugNmeetConfig;
  return Boolean(config && typeof config === 'object' && config.useCurrentOriginForEndpoints);
};

const getDefaultCurrentOrigin = (): string => {
  if (typeof window === 'undefined' || !window.location) {
    return '';
  }
  return window.location.origin ?? '';
};

/**
 * Rewrites a server-provided endpoint URL (NATS WS or LiveKit host) to match
 * the current browser origin while preserving its path and query string.
 * Only active when `window.plugNmeetConfig.useCurrentOriginForEndpoints` is true
 * (or explicitly enabled via parameter).
 */
export const resolveEndpointUrl = (
  url: string,
  useCurrentOrigin: boolean = getDefaultUseCurrentOrigin(),
  currentOrigin: string = getDefaultCurrentOrigin(),
): string => {
  if (!useCurrentOrigin || !url || !currentOrigin || !isHttpOrigin(currentOrigin)) {
    return url;
  }

  try {
    const target = new URL(url);
    const origin = new URL(currentOrigin);

    let protocol: string;
    if (target.protocol === 'ws:' || target.protocol === 'wss:') {
      protocol = origin.protocol === 'https:' ? 'wss:' : 'ws:';
    } else if (target.protocol === 'http:' || target.protocol === 'https:') {
      protocol = origin.protocol;
    } else {
      return url;
    }

    const path =
      target.pathname === '/' && !url.endsWith('/') && !target.search && !target.hash
        ? ''
        : target.pathname;

    return `${protocol}//${origin.host}${path}${target.search}${target.hash}`;
  } catch {
    return url;
  }
};

export const resolveEndpointUrls = (
  urls: string[],
  useCurrentOrigin: boolean = getDefaultUseCurrentOrigin(),
  currentOrigin: string = getDefaultCurrentOrigin(),
): string[] => {
  return urls.map((u) => resolveEndpointUrl(u, useCurrentOrigin, currentOrigin));
};
