import { describe, expect, it } from 'vitest';
import { resolveEndpointUrl, resolveEndpointUrls } from '../endpointResolver';

describe('endpointResolver', () => {
  it('returns original URL when useCurrentOrigin is false', () => {
    expect(
      resolveEndpointUrl('https://10.100.43.200/livekit', false, 'https://61.240.134.239:28443'),
    ).toBe('https://10.100.43.200/livekit');
  });

  it('rewrites https endpoint to current public IP + port origin', () => {
    expect(
      resolveEndpointUrl('https://10.100.43.200/livekit', true, 'https://61.240.134.239:28443'),
    ).toBe('https://61.240.134.239:28443/livekit');
  });

  it('rewrites https endpoint to current domain origin preserving path and query', () => {
    expect(
      resolveEndpointUrl('https://10.100.43.200/ws?foo=bar', true, 'https://meet.example.com'),
    ).toBe('https://meet.example.com/ws?foo=bar');
  });

  it('preserves ws/wss protocol family aligned with current origin scheme', () => {
    expect(resolveEndpointUrl('wss://10.100.43.200/ws', true, 'https://61.240.134.239:28443')).toBe(
      'wss://61.240.134.239:28443/ws',
    );

    expect(resolveEndpointUrl('wss://10.100.43.200/ws', true, 'http://localhost:8080')).toBe(
      'ws://localhost:8080/ws',
    );
  });

  it('does not append trailing slash for root-only URL without slash', () => {
    expect(resolveEndpointUrl('https://10.100.43.200', true, 'https://61.240.134.239:28443')).toBe(
      'https://61.240.134.239:28443',
    );
  });

  it('rewrites an array of NATS WS URLs', () => {
    expect(
      resolveEndpointUrls(
        ['https://10.100.43.200/ws', 'wss://10.100.43.200/ws-backup'],
        true,
        'https://61.240.134.239:28443',
      ),
    ).toEqual(['https://61.240.134.239:28443/ws', 'wss://61.240.134.239:28443/ws-backup']);
  });

  it('falls back safely on invalid URLs or non-http origins', () => {
    expect(resolveEndpointUrl('not-a-url', true, 'https://61.240.134.239:28443')).toBe('not-a-url');
    expect(resolveEndpointUrl('https://10.100.43.200/ws', true, 'null')).toBe(
      'https://10.100.43.200/ws',
    );
    expect(resolveEndpointUrl('https://10.100.43.200/ws', true, 'file://')).toBe(
      'https://10.100.43.200/ws',
    );
  });
});
