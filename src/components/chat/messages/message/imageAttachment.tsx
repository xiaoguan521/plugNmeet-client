import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { IImageAttachment } from '../../utils';
import { cleanHtmlForChat } from '../../../../helpers/utils';

interface IImageAttachmentProps {
  attachment: IImageAttachment;
  fallbackHtml: string;
}

const ImageAttachment = memo(({ attachment, fallbackHtml }: IImageAttachmentProps) => {
  const { t } = useTranslation();
  const [loadFailed, setLoadFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const closePreview = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close();
    }
    setPreviewOpen(false);
  }, []);

  const handleThumbLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    let parent = e.currentTarget.parentElement;
    while (parent) {
      const style = window.getComputedStyle(parent);
      const isScrollable =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        parent.scrollHeight > parent.clientHeight;
      if (isScrollable) {
        const distFromBottom = parent.scrollHeight - parent.scrollTop - parent.clientHeight;
        if (distFromBottom <= 280) {
          parent.scrollTop = parent.scrollHeight;
        }
        break;
      }
      parent = parent.parentElement;
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!previewOpen || !dialog) {
      return;
    }
    if (!dialog.open) {
      dialog.showModal();
    }

    const onClose = () => {
      dialog.returnValue = '';
      setPreviewOpen(false);
    };
    dialog.addEventListener('close', onClose);

    // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari).
    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
        );
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', onClose);
      cleanupFallback?.();
    };
  }, [previewOpen]);

  if (loadFailed) {
    return (
      <div
        dir="auto"
        dangerouslySetInnerHTML={{
          __html: cleanHtmlForChat(fallbackHtml),
        }}
      />
    );
  }

  return (
    <div className="chat-image-attachment flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className="group relative block max-w-full overflow-hidden rounded-lg border border-black/10 dark:border-white/10 bg-black/5 dark:bg-black/30 focus-ring cursor-zoom-in text-start"
        title={t('right-panel.click-to-preview-image', { defaultValue: '点击查看大图' })}
      >
        <img
          src={attachment.url}
          alt={attachment.fileName}
          loading="lazy"
          decoding="async"
          onLoad={handleThumbLoad}
          onError={() => setLoadFailed(true)}
          className="block max-w-full max-h-[220px] w-auto h-auto object-contain transition-transform duration-150 group-hover:scale-[1.02]"
        />
      </button>
      <div className="flex items-center justify-between gap-2 text-[11px] text-Gray-600 dark:text-gray-400">
        <span className="truncate flex-1" title={attachment.fileName}>
          {attachment.fileName}
        </span>
        <a
          href={attachment.url}
          target="_blank"
          rel="noopener noreferrer"
          download={attachment.fileName}
          className="shrink-0 text-[#24aef7] hover:underline"
        >
          {t('right-panel.download-file', { defaultValue: '下载' })}
        </a>
      </div>

      {previewOpen && (
        <dialog
          ref={dialogRef}
          {...({ closedby: 'any' } as Record<string, string>)}
          aria-label={attachment.fileName}
          className="chat-image-dialog m-auto max-w-[94vw] max-h-[94vh] p-0 bg-transparent border-0 overflow-visible"
        >
          <div className="flex flex-col rounded-xl overflow-hidden bg-[#14171d] border border-white/15 shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/10 text-white">
              <h1 className="text-xs sm:text-sm font-medium truncate max-w-[55vw]">
                {attachment.fileName}
              </h1>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={attachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={attachment.fileName}
                  className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs text-white transition-colors"
                >
                  {t('right-panel.download-original-image', { defaultValue: '下载原图' })}
                </a>
                <button
                  type="button"
                  autoFocus
                  onClick={closePreview}
                  className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer transition-colors"
                >
                  {t('close', { defaultValue: '关闭' })}
                </button>
              </div>
            </div>
            <div className="p-3 flex items-center justify-center bg-black/50">
              <img
                src={attachment.url}
                alt={attachment.fileName}
                className="block max-w-[88vw] max-h-[80vh] w-auto h-auto object-contain rounded"
              />
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
});
ImageAttachment.displayName = 'ImageAttachment';

export default ImageAttachment;
