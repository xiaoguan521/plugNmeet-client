import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  if (typeof globalThis.window === 'undefined') {
    (globalThis as any).window = {};
  }
});

vi.mock('../../../helpers/i18n', () => ({
  default: { t: (k: string) => k },
}));

vi.mock('../../../store', () => ({
  store: { getState: () => ({}) },
}));

vi.mock('../../../helpers/nats', () => ({
  getNatsConn: () => undefined,
}));

import { extractImageAttachment } from '../utils';

describe('extractImageAttachment', () => {
  it('detects uploaded PNG/JPG/WebP image attachment links', () => {
    const html = `<a class="attachment-message flex items-center gap-3 break-all" href="https://meet.example.com/download/uploadedFile/sid123%2Fscreenshot.png" target="_blank"><span class="h-10 w-10">icon</span><span class="flex-1">screenshot.png</span></a>`;
    expect(extractImageAttachment(html)).toEqual({
      url: 'https://meet.example.com/download/uploadedFile/sid123%2Fscreenshot.png',
      fileName: 'screenshot.png',
    });
  });

  it('ignores non-image file attachments', () => {
    const html = `<a class="attachment-message flex items-center gap-3 break-all" href="https://meet.example.com/download/uploadedFile/sid123%2Freport.pdf" target="_blank"><span class="flex-1">report.pdf</span></a>`;
    expect(extractImageAttachment(html)).toBeNull();
  });

  it('rejects unsafe javascript: URLs even with image filename', () => {
    const html = `<a class="attachment-message" href="javascript:alert(1)"><span class="flex-1">evil.png</span></a>`;
    expect(extractImageAttachment(html)).toBeNull();
  });

  it('ignores normal plain text messages', () => {
    expect(extractImageAttachment('<p>hello world</p>')).toBeNull();
  });
});
