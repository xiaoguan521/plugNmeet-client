import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocalTrackPublication, RemoteTrackPublication, TrackEvent } from 'livekit-client';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';

import './style.css';
import { useAppSelector } from '../../../store';
import { participantsSelector } from '../../../store/slices/participantSlice';
import { UserDeviceType } from '../../../store/slices/interfaces/session';
import { useMobileOrientationToggle } from '../../../helpers/hooks/useMobileOrientation';
import { isMeetingFullscreen } from '../../../helpers/meetingFullscreen';
import { LoadingIcon } from '../../../assets/Icons/Loading';
import { RotateScreenIconSVG } from '../../../assets/Icons/RotateScreenIconSVG';

/** Hide spinner even if media events never fire (headless Chrome / MediaStream quirks). */
const LOADED_FALLBACK_MS = 3000;
const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.25;
const DOUBLE_TAP_MS = 280;

interface IVideoElmProps {
  track: RemoteTrackPublication | LocalTrackPublication;
  userId?: string;
}

interface IOffset {
  x: number;
  y: number;
}

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

const getTouchDistance = (touches: React.TouchList) => {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
};

const VideoElm = ({ track, userId }: IVideoElmProps) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isNatsServerConnected = useAppSelector((state) => state.roomSettings.isNatsServerConnected);
  const userDeviceType = useAppSelector((state) => state.session.userDeviceType);
  const isMobile = userDeviceType === UserDeviceType.MOBILE;
  const { isForcedLandscape, isCssRotated, toggleOrientation } = useMobileOrientationToggle();
  const name = useAppSelector((state) =>
    userId ? (participantsSelector.selectById(state, userId)?.name ?? userId) : '',
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toolsVisible, setToolsVisible] = useState(true);
  const [paused, setPaused] = useState(track.isMuted);
  useEffect(() => {
    if (!isMobile) return;
    const sync = () => setPaused(track.isMuted);
    sync();
    track.on(TrackEvent.Muted, sync);
    track.on(TrackEvent.Unmuted, sync);
    return () => {
      track.off(TrackEvent.Muted, sync);
      track.off(TrackEvent.Unmuted, sync);
    };
  }, [track, isMobile]);
  const [scale, setScale] = useState<number>(MIN_SCALE);
  const [offset, setOffset] = useState<IOffset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const self = useMemo(() => track instanceof LocalTrackPublication, [track]);

  // Refs for smooth drag & pinch gestures without stale closures.
  const scaleRef = useRef(scale);
  const offsetRef = useRef(offset);
  const isCssRotatedRef = useRef(isCssRotated);
  scaleRef.current = scale;
  offsetRef.current = offset;
  isCssRotatedRef.current = isCssRotated;

  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinchStartRef = useRef<{ distance: number; scale: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  const markLoaded = useCallback(() => setIsLoaded(true), []);

  const clampOffset = useCallback((nextOffset: IOffset, targetScale: number): IOffset => {
    if (targetScale <= MIN_SCALE || !viewportRef.current) {
      return { x: 0, y: 0 };
    }
    const { clientWidth, clientHeight } = viewportRef.current;
    const maxX = ((targetScale - 1) * clientWidth) / 2;
    const maxY = ((targetScale - 1) * clientHeight) / 2;
    return {
      x: clamp(nextOffset.x, -maxX, maxX),
      y: clamp(nextOffset.y, -maxY, maxY),
    };
  }, []);

  const applyScale = useCallback(
    (nextScale: number) => {
      const clampedScale = Number(clamp(nextScale, MIN_SCALE, MAX_SCALE).toFixed(2));
      setScale(clampedScale);
      setOffset((prev) => clampOffset(prev, clampedScale));
    },
    [clampOffset],
  );

  const resetZoom = useCallback(() => {
    setScale(MIN_SCALE);
    setOffset({ x: 0, y: 0 });
  }, []);

  const zoomIn = useCallback(() => {
    applyScale(scaleRef.current + ZOOM_STEP);
  }, [applyScale]);

  const zoomOut = useCallback(() => {
    applyScale(scaleRef.current - ZOOM_STEP);
  }, [applyScale]);

  const toggleDoubleTapZoom = useCallback(() => {
    if (scaleRef.current > MIN_SCALE) {
      resetZoom();
    } else {
      applyScale(2);
    }
  }, [applyScale, resetZoom]);

  // Re-clamp pan offset when viewport resizes (e.g., side panel toggle or mobile rotation).
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => {
      setOffset((prev) => clampOffset(prev, scaleRef.current));
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [clampOffset]);

  // Sync fullscreen button state (supports both native Fullscreen API and mobile WebView immersive mode).
  useEffect(() => {
    const onFullscreenChange = () => {
      const nativeFs =
        document.fullscreenElement === containerRef.current ||
        document.fullscreenElement === videoRef.current;
      if (nativeFs) {
        setIsFullscreen(true);
      } else if (!isMobile) {
        setIsFullscreen(false);
      }
    };
    const onExitImmersive = () => {
      setIsFullscreen(false);
      if (document.fullscreenElement && !isMeetingFullscreen()) {
        document.exitFullscreen().catch(() => {});
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('pnm:exit-share-fullscreen', onExitImmersive);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('pnm:exit-share-fullscreen', onExitImmersive);
    };
  }, [isMobile]);

  useEffect(() => {
    if (!isMobile) return;
    document.documentElement.classList.toggle('mm-share-fullscreen', isFullscreen);
    if (isFullscreen) {
      setToolsVisible(true);
    }
    return () => {
      document.documentElement.classList.remove('mm-share-fullscreen');
    };
  }, [isMobile, isFullscreen]);

  useEffect(() => {
    const el = videoRef.current;
    const videoTrack = track.videoTrack;
    if (!el || !videoTrack) {
      return;
    }

    setIsLoaded(false);
    resetZoom();
    videoTrack.attach(el);

    const tryMarkLoaded = () => {
      if (el.videoWidth > 0 || el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        markLoaded();
        return true;
      }
      return false;
    };

    el.addEventListener('loadeddata', markLoaded);
    el.addEventListener('loadedmetadata', markLoaded);
    el.addEventListener('playing', markLoaded);

    tryMarkLoaded();

    const pollId = window.setInterval(() => {
      if (tryMarkLoaded()) {
        window.clearInterval(pollId);
      }
    }, 200);

    const fallbackId = window.setTimeout(markLoaded, LOADED_FALLBACK_MS);

    return () => {
      el.removeEventListener('loadeddata', markLoaded);
      el.removeEventListener('loadedmetadata', markLoaded);
      el.removeEventListener('playing', markLoaded);
      window.clearInterval(pollId);
      window.clearTimeout(fallbackId);
      videoTrack.detach(el);
    };
  }, [track.videoTrack, markLoaded, resetZoom]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) {
      return;
    }
    if (!isNatsServerConnected) {
      el.pause();
    } else if (isNatsServerConnected && el.paused) {
      el.play().catch((e) => console.error('screenshare play failed', e));
    }
  }, [isNatsServerConnected]);

  const fullScreen = useCallback(() => {
    if (isMobile) {
      const next = !isFullscreen;
      setIsFullscreen(next);
      if (next) {
        const target = containerRef.current ?? videoRef.current;
        if (target?.requestFullscreen && !document.fullscreenElement) {
          target.requestFullscreen().catch(() => {
            // Mobile WebViews often reject Fullscreen API; CSS immersive mode already handles fullscreen.
          });
        }
      } else if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return;
    }

    if (!document.fullscreenElement || isMeetingFullscreen()) {
      const target = containerRef.current ?? videoRef.current;
      if (target?.requestFullscreen) {
        target.requestFullscreen().catch((err) => {
          console.error('fullscreen request failed', err);
        });
      } else {
        // Fallback for iOS Safari where only <video> supports webkitEnterFullscreen.
        const webkitVideo = videoRef.current as
          | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
          | null;
        webkitVideo?.webkitEnterFullscreen?.();
      }
    } else {
      document.exitFullscreen().catch((e) => console.error('exit fullscreen failed', e));
    }
  }, [isMobile, isFullscreen]);

  // Native non-passive wheel listener so preventDefault reliably stops outer scrolling.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || self || !isLoaded) {
      return;
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      applyScale(scaleRef.current + delta);
    };

    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', onWheel);
    };
  }, [self, isLoaded, applyScale]);

  // Desktop mouse drag when zoomed in
  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (self || !isLoaded || scaleRef.current <= MIN_SCALE || e.button !== 0) return;
      e.preventDefault();
      setIsDragging(true);
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        ox: offsetRef.current.x,
        oy: offsetRef.current.y,
      };
    },
    [self, isLoaded],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!dragStartRef.current) return;
      const rawDx = e.clientX - dragStartRef.current.x;
      const rawDy = e.clientY - dragStartRef.current.y;
      const dx = isCssRotatedRef.current ? rawDy : rawDx;
      const dy = isCssRotatedRef.current ? -rawDx : rawDy;
      setOffset(
        clampOffset(
          { x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy },
          scaleRef.current,
        ),
      );
    },
    [clampOffset],
  );

  const stopMouseDrag = useCallback(() => {
    dragStartRef.current = null;
    setIsDragging(false);
  }, []);

  // Mobile touch pinch-to-zoom, single-finger pan, and double-tap zoom
  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (self || !isLoaded) return;

      if (e.touches.length === 2) {
        dragStartRef.current = null;
        setIsDragging(false);
        pinchStartRef.current = {
          distance: getTouchDistance(e.touches),
          scale: scaleRef.current,
        };
        return;
      }

      if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapRef.current < DOUBLE_TAP_MS) {
          lastTapRef.current = 0;
          toggleDoubleTapZoom();
          return;
        }
        lastTapRef.current = now;

        if (scaleRef.current > MIN_SCALE) {
          const touch = e.touches[0];
          setIsDragging(true);
          dragStartRef.current = {
            x: touch.clientX,
            y: touch.clientY,
            ox: offsetRef.current.x,
            oy: offsetRef.current.y,
          };
        }
      }
    },
    [self, isLoaded, toggleDoubleTapZoom],
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (self || !isLoaded) return;

      if (e.touches.length === 2 && pinchStartRef.current) {
        const currentDistance = getTouchDistance(e.touches);
        if (pinchStartRef.current.distance > 0) {
          const ratio = currentDistance / pinchStartRef.current.distance;
          applyScale(pinchStartRef.current.scale * ratio);
        }
        return;
      }

      if (e.touches.length === 1 && dragStartRef.current) {
        const touch = e.touches[0];
        const rawDx = touch.clientX - dragStartRef.current.x;
        const rawDy = touch.clientY - dragStartRef.current.y;
        const dx = isCssRotatedRef.current ? rawDy : rawDx;
        const dy = isCssRotatedRef.current ? -rawDx : rawDy;
        setOffset(
          clampOffset(
            { x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy },
            scaleRef.current,
          ),
        );
      }
    },
    [self, isLoaded, applyScale, clampOffset],
  );

  const handleTouchEnd = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
    if (e.touches.length === 1 && scaleRef.current > MIN_SCALE) {
      // Smoothly hand off from two-finger pinch to single-finger pan without jumping.
      const touch = e.touches[0];
      setIsDragging(true);
      dragStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        ox: offsetRef.current.x,
        oy: offsetRef.current.y,
      };
      return;
    }
    if (e.touches.length === 0) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  }, []);

  const isZoomed = scale > MIN_SCALE;
  const zoomPercent = Math.round(scale * 100);

  return (
    <div
      ref={containerRef}
      className="screen-share-video group relative w-full h-full flex flex-col overflow-hidden bg-black/95"
    >
      <div
        ref={viewportRef}
        role="presentation"
        className={clsx('relative w-full flex-1 min-h-0 overflow-hidden select-none', {
          'touch-none': !self && isLoaded,
          'cursor-grab': !self && isLoaded && isZoomed && !isDragging,
          'cursor-grabbing': !self && isLoaded && isZoomed && isDragging,
        })}
        onClick={
          isMobile && isFullscreen
            ? (event) => {
                if (!(event.target as HTMLElement).closest('[role=toolbar]'))
                  setToolsVisible((visible) => !visible);
              }
            : undefined
        }
        onDoubleClick={() => {
          if (!self && isLoaded) {
            toggleDoubleTapZoom();
          }
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopMouseDrag}
        onMouseLeave={stopMouseDrag}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {!isLoaded && (
          <div className="loading-status absolute z-20 flex h-full w-full items-center justify-center bg-black/50">
            <LoadingIcon
              className="inline h-10 w-10 animate-spin text-gray-200"
              fillColor="#006EFF"
            />
          </div>
        )}

        {/* Top-left floating presenter pill (does not steal vertical height on mobile) */}
        {isMobile && paused && <div className="mm-locked mm-remote-pause">演示已暂停</div>}
        {!self && userId && name && (!isMobile || !isFullscreen || toolsVisible) && (
          <div className="pointer-events-none absolute top-2 start-2 z-20 max-w-[calc(100%-16px)] bg-black/65 backdrop-blur-xs rounded-md px-2.5 py-1 border border-white/10">
            <span className="block truncate text-[11px] sm:text-xs font-medium text-white">
              {t('notifications.screenshare-presenter', { name })}
            </span>
          </div>
        )}

        {/* Bottom-right zoom & fullscreen toolbar: always visible on mobile or while zoomed, hover on desktop */}
        {isLoaded && (!isMobile || !isFullscreen || toolsVisible) && (
          <div
            role="toolbar"
            tabIndex={-1}
            aria-label={t('footer.labels.zoom-in').toString()}
            className={clsx(
              'absolute z-20 bottom-2.5 end-2.5 flex items-center gap-1 px-1.5 py-1 rounded-lg bg-black/70 backdrop-blur-xs border border-white/15 text-white transition-opacity duration-200',
              isZoomed ? 'opacity-100' : 'opacity-90 md:opacity-0 md:group-hover:opacity-100',
            )}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {!self && (
              <>
                <button
                  type="button"
                  onClick={zoomOut}
                  disabled={scale <= MIN_SCALE}
                  aria-label={t('footer.labels.zoom-out').toString()}
                  title={t('footer.labels.zoom-out').toString()}
                  className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-base font-medium leading-none"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={resetZoom}
                  disabled={!isZoomed}
                  aria-label={isMobile ? '适应窗口' : t('footer.labels.zoom-reset').toString()}
                  title={t('footer.labels.zoom-reset').toString()}
                  className="min-w-[44px] h-7 px-1.5 flex items-center justify-center rounded-md hover:bg-white/15 disabled:opacity-80 cursor-pointer text-xs tabular-nums"
                >
                  {isMobile ? '适应窗口' : zoomPercent + '%'}
                </button>
                <button
                  type="button"
                  onClick={zoomIn}
                  disabled={scale >= MAX_SCALE}
                  aria-label={t('footer.labels.zoom-in').toString()}
                  title={t('footer.labels.zoom-in').toString()}
                  className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-base font-medium leading-none"
                >
                  +
                </button>
                <div className="w-px h-4 bg-white/20 mx-0.5" />
              </>
            )}
            {isMobile && !self && (
              <button
                type="button"
                className={clsx(
                  'w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/15 cursor-pointer',
                  isForcedLandscape && 'text-[#28C76F]',
                )}
                onClick={() => void toggleOrientation()}
                aria-label={
                  isForcedLandscape
                    ? t('footer.labels.switch-portrait').toString()
                    : t('footer.labels.switch-landscape').toString()
                }
                title={
                  isForcedLandscape
                    ? t('footer.labels.switch-portrait').toString()
                    : t('footer.labels.switch-landscape').toString()
                }
              >
                <RotateScreenIconSVG />
              </button>
            )}
            <button
              type="button"
              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/15 cursor-pointer"
              onClick={fullScreen}
              aria-label={
                isFullscreen
                  ? t('footer.labels.exit-fullscreen').toString()
                  : t('footer.labels.fullscreen').toString()
              }
              title={
                isFullscreen
                  ? t('footer.labels.exit-fullscreen').toString()
                  : t('footer.labels.fullscreen').toString()
              }
            >
              {isMobile ? (
                isFullscreen ? (
                  '退出全屏'
                ) : (
                  '全屏'
                )
              ) : (
                <i className="icon pnm-fullscreen text-[15px] text-white" />
              )}
            </button>
          </div>
        )}

        <video
          ref={videoRef}
          playsInline
          style={
            !self
              ? {
                  transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                  transformOrigin: 'center center',
                  transition: isDragging ? 'none' : 'transform 120ms ease-out',
                }
              : undefined
          }
          className={clsx('video-player absolute w-full h-full will-change-transform', {
            'self-screen-share !w-auto !h-40 sm:!h-52 !start-1/2 !top-1/2 ltr:!-translate-x-1/2 rtl:!translate-x-1/2 !-translate-y-1/2':
              self,
            'remote-screen-share start-0 top-0': !self,
          })}
        />

        {self && (
          <div className="absolute start-1/2 top-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 text-center w-full pt-52 sm:pt-64 pointer-events-none px-4">
            <span className="inline-block text-xs sm:text-sm 3xl:text-base text-white bg-black/70 dark:bg-gray-900/80 rounded-md px-3 py-1.5">
              {t('notifications.you-are-sharing-screen')}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoElm;
