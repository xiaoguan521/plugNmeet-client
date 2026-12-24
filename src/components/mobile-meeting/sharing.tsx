import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  LocalTrackPublication,
  RemoteTrackPublication,
  RoomEvent,
  Track,
  VideoQuality,
} from 'livekit-client';
import { toast } from 'react-toastify';
import { useAppSelector } from '../../store';
import { getMediaServerConn } from '../../helpers/livekit/utils';
import { CurrentConnectionEvents } from '../../helpers/livekit/types';
import { NATIVE_BRIDGE_EVENT, sendNativeControl } from '../../helpers/nativeBridge';
import { useIsNativeMobileSdk } from '../../helpers/nativeBridge/controls';
import useScreenshare from '../footer/icons/hooks/useScreenshare';
import { useMeeting } from './context';
import { Icon } from './icons';
import { Sheet } from './sheet';
import { duration } from './model';
import { live, pauseShare, resumeShare, setMuted } from './shareMedia';

function SoundRow({
  enabled,
  hint,
  onToggle,
  busy,
}: {
  enabled: boolean;
  hint: string;
  onToggle?: () => void;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      className="mm-sound"
      role="switch"
      aria-checked={enabled}
      disabled={!onToggle || busy}
      onClick={onToggle}
    >
      <Icon name="sound" />
      <span>
        共享系统声音<small>{busy ? '切换中…' : hint}</small>
      </span>
      <span className="mm-switch" />
    </button>
  );
}

function ShareTime({ paused }: { paused: boolean }) {
  const accumulated = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (paused) return;
    const start = Date.now();
    const update = () => setElapsed(accumulated.current + Date.now() - start);
    const id = window.setInterval(update, 1000);
    return () => {
      window.clearInterval(id);
      accumulated.current += Date.now() - start;
    };
  }, [paused]);
  return <>{duration(elapsed / 1000)}</>;
}

type Publication = LocalTrackPublication | RemoteTrackPublication;

// Sample one frame from the actual publication. A live monitor of the same
// screen would capture its own preview recursively, especially in WebViews.
function Preview({ pub }: { pub?: Publication }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState('正在读取共享画面…');
  const track = pub?.videoTrack;
  useEffect(() => {
    const el = document.createElement('video');
    el.muted = el.playsInline = true;
    let attached = false;
    function detach() {
      if (attached) track?.detach(el);
      attached = false;
      if (pub instanceof RemoteTrackPublication) pub.setEnabled(false);
    }
    const timeout = window.setTimeout(() => {
      detach();
      setState('暂时无法预览，请收起后重试');
    }, 6000);
    el.onloadeddata = () => {
      const frame = canvas.current;
      if (!frame || !attached || !el.videoWidth) return;
      frame.width = el.videoWidth;
      frame.height = el.videoHeight;
      const ctx = frame.getContext('2d');
      ctx?.drawImage(el, 0, 0);
      setState(ctx ? '' : '此设备无法获取共享预览');
      window.clearTimeout(timeout);
      detach();
    };
    if (pub instanceof RemoteTrackPublication) {
      pub.setEnabled(true);
      pub.setVideoQuality(VideoQuality.HIGH);
    }
    if (track) {
      attached = true;
      track.attach(el);
      void el.play().catch(() => {});
    }
    return () => {
      window.clearTimeout(timeout);
      el.onloadeddata = null;
      detach();
    };
  }, [pub, track]);
  return (
    <div className="mm-preview">
      <canvas ref={canvas} hidden={!!state} />
      <span>{state || '共享预览 · 当前帧'}</span>
    </div>
  );
}

function LocalShare({
  video,
  audio,
  stop,
  busy,
}: {
  video?: Publication;
  audio?: LocalTrackPublication;
  stop: () => void;
  busy: boolean;
}) {
  const {
    online,
    devices: { native, hybrid, muted },
  } = useMeeting();
  const [preview, setPreview] = useState(false);
  const [operation, setOperation] = useState<'pause' | 'sound'>();
  const [error, setError] = useState('');
  const restoreSound = useRef(false);
  const local = video instanceof LocalTrackPublication ? video : undefined;
  const paused = !!local?.isMuted;
  const sound = hybrid
    ? native.screenShareActive && native.screenAudioEnabled
    : !!(live(audio) && !audio?.isMuted);
  const canSound = hybrid
    ? native.connected && native.screenShareActive && native.screenAudioAvailable
    : live(audio);
  const [requested, setRequested] = useState<boolean>();
  useEffect(() => {
    if (requested === undefined) return;
    if (sound === requested) {
      setRequested(undefined);
      return;
    }
    const timeout = window.setTimeout(() => {
      setRequested(undefined);
      setError('未收到系统声音切换确认，请重试');
    }, 6000);
    return () => window.clearTimeout(timeout);
  }, [requested, sound]);

  useEffect(() => {
    if (!preview && video instanceof RemoteTrackPublication) video.setEnabled(false);
  }, [video, preview]);

  async function toggleSound() {
    setError('');
    if (hybrid) {
      setRequested(!sound);
      sendNativeControl('TOGGLE_SCREEN_AUDIO');
    } else if (audio) {
      setOperation('sound');
      try {
        await setMuted(audio, sound);
      } catch {
        setError('系统声音切换失败，请重试');
      } finally {
        setOperation(undefined);
      }
    }
  }
  async function togglePaused() {
    if (!local || operation) return;
    setError('');
    setOperation('pause');
    try {
      if (!paused) {
        restoreSound.current = await pauseShare(local, audio);
        setPreview(false);
      } else if (!(await resumeShare(local, audio, restoreSound.current))) {
        setError('画面已继续，系统声音未恢复');
      }
    } catch {
      setError(live(local) ? '共享状态切换失败，请重试' : '共享源已失效，请结束后重新选择');
    } finally {
      setOperation(undefined);
    }
  }
  const hint = paused
    ? '共享已暂停，系统声音不会发送'
    : !online
      ? '正在确认共享状态'
      : !canSound
        ? hybrid
          ? '当前设备不支持共享系统声音'
          : '需重新发起共享才能更改声音'
        : sound
          ? muted
            ? '麦克风已静音，系统声音仍在共享'
            : '已开启 · 共享支持采集的应用声音'
          : '已关闭 · 只共享画面，麦克风单独控制';
  return (
    <section className="mm-present">
      <div className="mm-art">
        {paused ? (
          <div className="mm-locked">
            <Icon name="lock" />
            <b>演示已暂停</b>
          </div>
        ) : preview ? (
          <Preview pub={video} />
        ) : (
          <div className="mm-illustration" />
        )}
      </div>
      <div className="mm-share-status" data-paused={paused} data-online={online} role="status">
        <strong>{!online ? '正在重新连接' : paused ? '共享已暂停' : '正在共享屏幕'}</strong>
        <div>
          <ShareTime paused={paused || !online} />
          {paused && ' · 已暂停发送画面和声音'}
        </div>
      </div>
      <div className="mm-share-controls">
        <button
          className="mm-action"
          onClick={() => setPreview(!preview)}
          disabled={paused || !online}
          aria-pressed={preview}
        >
          <Icon name={preview ? 'hide' : 'preview'} />
          {preview ? '收起' : '预览'}
        </button>
        {!hybrid && local && (
          <button
            className="mm-action"
            disabled={!online || busy || !!operation}
            onClick={togglePaused}
          >
            <Icon name={paused ? 'play' : 'pause'} />
            {paused ? '继续' : '暂停'}
          </button>
        )}
        <button className="mm-action mm-danger" disabled={busy || !!operation} onClick={stop}>
          <Icon name="stop" />
          {busy ? '停止中…' : '结束共享'}
        </button>
      </div>
      <SoundRow
        enabled={sound}
        hint={hint}
        busy={operation === 'sound' || requested !== undefined}
        onToggle={canSound && online && !paused && !busy && !operation ? toggleSound : undefined}
      />
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Presentation({
  ordinary,
  viewer,
  otherContent,
}: {
  ordinary: ReactNode;
  viewer: ReactNode;
  otherContent: ReactNode;
}) {
  const {
    panel,
    show,
    close,
    online,
    devices: { hybrid, native },
  } = useMeeting();
  const [audio, setAudio] = useState(false);
  const { isScreenShareAllowed, isLocked, isActiveShare, toggleScreenShare, endScreenShare } =
    useScreenshare(audio);
  const conn = getMediaServerConn();
  const room = conn.room;
  const id = useAppSelector((s) => s.session.currentUser?.userId ?? '');
  const sharing = useAppSelector((s) => s.session.screenSharing);
  const [busy, setBusy] = useState<'start' | 'stop'>();
  const [tracks, setTracks] = useState(() => new Map(conn.screenShareTracksMap));
  const video = hybrid
    ? tracks.get(id)?.find((pub) => pub.source === Track.Source.ScreenShare)
    : room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
  const sound = room.localParticipant.getTrackPublication(Track.Source.ScreenShareAudio);
  const own = hybrid ? isActiveShare : !!video;
  const remote =
    !own &&
    ((sharing.isActive && sharing.sharedBy !== id) || [...tracks.keys()].some((key) => key !== id));
  const isNativeMobileSdk = useIsNativeMobileSdk();
  const supported =
    hybrid || (!isNativeMobileSdk && typeof navigator.mediaDevices?.getDisplayMedia === 'function');
  const reason =
    !isScreenShareAllowed || isLocked
      ? '仅主持人或演示者可以共享屏幕'
      : !supported
        ? '当前浏览器不支持共享屏幕，请使用支持投屏的客户端'
        : !online
          ? '正在连接，请稍后重试'
          : remote
            ? '已有成员正在共享屏幕'
            : '';
  useEffect(() => {
    const sync = () => setTracks(new Map(conn.screenShareTracksMap));
    sync();
    conn.on(CurrentConnectionEvents.ScreenShareTracks, sync);
    room.on(RoomEvent.TrackMuted, sync);
    room.on(RoomEvent.TrackUnmuted, sync);
    room.on(RoomEvent.Reconnected, sync);
    room.on(RoomEvent.LocalTrackUnpublished, sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      conn.off(CurrentConnectionEvents.ScreenShareTracks, sync);
      room.off(RoomEvent.TrackMuted, sync);
      room.off(RoomEvent.TrackUnmuted, sync);
      room.off(RoomEvent.Reconnected, sync);
      room.off(RoomEvent.LocalTrackUnpublished, sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [conn, room]);

  useEffect(() => {
    if (!busy || !hybrid) return;
    if (own === (busy === 'start')) {
      setBusy(undefined);
      return;
    }
    // On iOS, dismissing RPSystemBroadcastPickerView without starting does not emit an error event.
    // Release the button promptly when the webview regains focus or after a short timeout.
    const timeout = window.setTimeout(
      () => {
        setBusy(undefined);
        if (busy === 'stop') {
          toast.warning('仍在共享，请通过系统投屏通知停止');
        }
      },
      busy === 'start' ? 8000 : 8000,
    );
    let resumeTimer: number | undefined;
    const onError = (event: Event) => {
      if ((event as CustomEvent).detail?.payload?.case === 'error') setBusy(undefined);
    };
    const onResume = () => {
      if (busy === 'start' && !document.hidden) {
        if (resumeTimer !== undefined) window.clearTimeout(resumeTimer);
        resumeTimer = window.setTimeout(
          () => setBusy((prev) => (prev === 'start' ? undefined : prev)),
          1200,
        );
      }
    };
    window.addEventListener(NATIVE_BRIDGE_EVENT, onError);
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      window.clearTimeout(timeout);
      if (resumeTimer !== undefined) window.clearTimeout(resumeTimer);
      window.removeEventListener(NATIVE_BRIDGE_EVENT, onError);
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [busy, hybrid, own]);

  async function start() {
    if (busy || own || remote || reason) return;
    close();
    setBusy('start');
    try {
      await toggleScreenShare();
    } finally {
      setAudio(false);
      if (!hybrid) setBusy(undefined);
    }
  }
  async function stop() {
    if (busy) return;
    setBusy('stop');
    try {
      await endScreenShare();
      if (!hybrid && room.localParticipant.getTrackPublication(Track.Source.ScreenShare))
        throw new Error();
    } catch {
      toast.error('仍在共享，请重试或通过系统投屏通知停止');
      setBusy(undefined);
    } finally {
      if (!hybrid) setBusy(undefined);
    }
  }
  if (own) return <LocalShare video={video} audio={sound} stop={stop} busy={!!busy} />;
  if (remote) return <section className="mm-viewer">{viewer ?? '正在连接共享画面…'}</section>;
  if (otherContent) return <div className="mm-feature">{otherContent}</div>;
  const canShowShareButton = isScreenShareAllowed && !isLocked && supported;
  return (
    <>
      {ordinary}
      {canShowShareButton && (
        <button
          type="button"
          className="mm-action mm-start"
          disabled={!!busy}
          onClick={() => {
            if (reason) {
              toast.info(reason);
              return;
            }
            setAudio(false);
            show('share');
          }}
        >
          <Icon name="share" />
          {busy ? '等待系统授权…' : '共享屏幕'}
        </button>
      )}
      {panel === 'share' && canShowShareButton && (
        <Sheet title="共享屏幕" close={close}>
          <p className="mm-note">共享范围</p>
          <div className="mm-choice mm-scope">
            <Icon name="phone" />
            <span>
              由系统选择共享内容
              <small>共享整个屏幕时，通知和其他内容也可能被看到</small>
            </span>
          </div>
          {hybrid ? (
            <div className="mm-sound">
              <Icon name="sound" />
              <span>
                共享系统声音
                <small>
                  {native.connected
                    ? '初始声音由客户端设置决定，支持时可在共享中切换'
                    : '由系统管理，请在授权时确认'}
                </small>
              </span>
            </div>
          ) : (
            <SoundRow
              enabled={audio}
              onToggle={() => setAudio(!audio)}
              hint={
                audio ? '仅分享支持的标签页声音，不影响麦克风' : '已关闭 · 只共享画面，不影响麦克风'
              }
            />
          )}
          <p className="mm-note mm-center">{reason || '下一步将请求系统授权'}</p>
          <button className="mm-action mm-primary" disabled={!!reason || !!busy} onClick={start}>
            开始共享
          </button>
        </Sheet>
      )}
    </>
  );
}
