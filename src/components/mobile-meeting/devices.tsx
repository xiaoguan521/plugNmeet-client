import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomEvent, Track } from 'livekit-client';
import { NativeMediaSource } from 'plugnmeet-protocol-js';
import { toast } from 'react-toastify';

import {
  isHybridMode,
  sendNativeControl,
  unpublishNativeMedia,
  useNativeControlsState,
  useNativePublisherStatus,
} from '../../helpers/nativeBridge';
import { getMediaServerConnRoom } from '../../helpers/livekit/utils';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  updateIsActiveWebcam,
  updateIsActiveMicrophone,
  updateIsMicMuted,
  updateIsWebcamMuted,
  updateShowMicrophoneModal,
  updateShowVideoShareModal,
} from '../../store/slices/bottomIconsActivitySlice';
import {
  addAudioDevices,
  addVideoDevices,
  updateSelectedAudioDevice,
  updateSelectedVideoDevice,
  updateVirtualBackground,
} from '../../store/slices/roomSettingsSlice';
import { Icon } from './icons';
import VolumeControl from '../header/volumeControl';
import { lensName, nextCamera } from './model';

type DeviceList = MediaDeviceInfo[];
const byKind = (devices: DeviceList, kind: MediaDeviceKind) =>
  devices.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'communications');
const describe = (d: MediaDeviceInfo) => ({ id: d.deviceId, label: d.label });
const actualLabel = (devices: DeviceList, id?: string) =>
  devices.find((d) => d.deviceId === id)?.label;
const currentId = (devices: DeviceList, ...ids: (string | undefined)[]) =>
  ids.find((id) => devices.some((d) => d.deviceId === id));

export const useDevices = () => {
  const dispatch = useAppDispatch();
  const room = getMediaServerConnRoom();
  const hybrid = isHybridMode();
  const native = useNativeControlsState();
  const { available } = useNativePublisherStatus();
  const selectedMic = useAppSelector((s) => s.roomSettings.selectedAudioDevice);
  const selectedCam = useAppSelector((s) => s.roomSettings.selectedVideoDevice);
  const { isActiveWebcam, isWebcamMuted, isActiveMicrophone, isMicMuted } = useAppSelector(
    (s) => s.bottomIconsActivity,
  );
  const videoOn = isActiveWebcam && !isWebcamMuted;
  const muted = !isActiveMicrophone || isMicMuted;
  const [devices, setDevices] = useState<DeviceList>([]);
  const [busy, setBusy] = useState<Partial<Record<MediaDeviceKind, string>>>({});
  const [error, setError] = useState('');
  const sequence = useRef({ value: 0 });
  const inFlight = useRef(new Set<MediaDeviceKind>());
  const cameras = byKind(devices, 'videoinput');
  const inputs = byKind(devices, 'audioinput');
  const outputs = byKind(devices, 'audiooutput');
  const canRoute = typeof HTMLMediaElement.prototype.setSinkId === 'function';
  const settings = (source: Track.Source) =>
    room.localParticipant.getTrackPublication(source)?.track?.mediaStreamTrack.getSettings();
  const cam = settings(Track.Source.Camera);
  const cameraId = currentId(
    cameras,
    videoOn ? cam?.deviceId : undefined,
    selectedCam,
    room.getActiveDevice('videoinput'),
  );
  const micId = currentId(
    inputs,
    !muted ? settings(Track.Source.Microphone)?.deviceId : undefined,
    selectedMic,
    room.getActiveDevice('audioinput'),
  );
  const outputId = currentId(outputs, room.getActiveDevice('audiooutput'), 'default');
  const lens = hybrid
    ? native.cameraActive
      ? native.cameraIsFront
        ? '前置'
        : '后置'
      : ''
    : lensName(videoOn ? cam?.facingMode : undefined, actualLabel(cameras, cameraId));
  const target = nextCamera(cameras, cameraId ?? '', lens);
  const canFlip =
    videoOn && (hybrid ? native.connected && native.cameraActive && available : !!target);

  const refresh = useCallback(async () => {
    if (hybrid || !navigator.mediaDevices?.enumerateDevices) return;
    const request = ++sequence.current.value;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      if (sequence.current.value !== request) return;
      setDevices(list);
      dispatch(addAudioDevices(byKind(list, 'audioinput').map(describe)));
      dispatch(addVideoDevices(byKind(list, 'videoinput').map(describe)));
    } catch {
      if (sequence.current.value === request)
        setError('无法读取设备，请在系统或浏览器设置中检查权限');
    }
  }, [dispatch, hybrid, setDevices, setError]);

  useEffect(() => {
    if (hybrid) return;
    const token = sequence.current;
    const reload = () => void refresh();
    reload();
    room.on(RoomEvent.LocalTrackPublished, reload);
    room.on(RoomEvent.TrackUnmuted, reload);
    navigator.mediaDevices?.addEventListener?.('devicechange', reload);
    document.addEventListener('visibilitychange', reload);
    room.on(RoomEvent.ActiveDeviceChanged, reload);
    room.on(RoomEvent.Reconnected, reload);
    return () => {
      token.value++;
      room.off(RoomEvent.LocalTrackPublished, reload);
      room.off(RoomEvent.TrackUnmuted, reload);
      navigator.mediaDevices?.removeEventListener?.('devicechange', reload);
      document.removeEventListener('visibilitychange', reload);
      room.off(RoomEvent.ActiveDeviceChanged, reload);
      room.off(RoomEvent.Reconnected, reload);
    };
  }, [refresh, room, hybrid]);

  const previous = useRef<{ list: DeviceList; mic?: string; output?: string; route?: string }>({
    list: [],
  });
  useEffect(() => {
    const prev = previous.current;
    const route = native.connected ? native.audioRouteLabel : undefined;
    if (hybrid && route && prev.route && prev.route !== route)
      toast.info('通话设备已切换至' + route);
    for (const [kind, oldId, now] of [
      ['audioinput', prev.mic, micId],
      ['audiooutput', prev.output, outputId],
    ] as const) {
      if (!oldId || devices.some((d) => d.deviceId === oldId)) continue;
      const label = actualLabel(prev.list, oldId);
      const fallback = actualLabel(devices, now);
      if (label)
        toast.info(
          label + '已断开' + (fallback ? '，已切换至' + fallback : '，请检查当前音频设备'),
        );
      if (kind === 'audioinput' && selectedMic === oldId)
        dispatch(updateSelectedAudioDevice(now ?? ''));
    }
    previous.current = { list: devices, mic: micId, output: outputId, route };
  }, [devices, micId, outputId, native, hybrid, selectedMic, dispatch]);

  const switchDevice = async (kind: MediaDeviceKind, id: string) => {
    if (inFlight.current.has(kind)) return;
    const previousId = kind === 'audioinput' ? micId : kind === 'audiooutput' ? outputId : cameraId;
    inFlight.current.add(kind);
    setBusy((b) => ({ ...b, [kind]: id }));
    setError('');
    try {
      // LiveKit caches a muted track's next device without restarting capture.
      const switched = await room.switchActiveDevice(kind, id);
      if (!switched) throw new Error('Device selection rejected');
      if (kind === 'audioinput') dispatch(updateSelectedAudioDevice(id));
      if (kind === 'videoinput') dispatch(updateSelectedVideoDevice(id));
    } catch {
      const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const original = list.find((d) => d.kind === kind && d.deviceId === previousId);
      const source = kind === 'audioinput' ? Track.Source.Microphone : Track.Source.Camera;
      const track = room.localParticipant.getTrackPublication(source)?.track;
      const failedCapture =
        kind !== 'audiooutput' &&
        track &&
        !track.isMuted &&
        (track.mediaStreamTrack.readyState === 'ended' ||
          (track.mediaStreamTrack.getSettings().deviceId ?? previousId) !== previousId);
      // A failed browser capture can stop the previous camera before it rejects.
      // Only retry that exact device if the user still has it connected.
      const restored =
        original &&
        (failedCapture || room.getActiveDevice(kind) !== previousId
          ? await room.switchActiveDevice(kind, original.deviceId).catch(() => false)
          : true);
      const message = restored ? '切换失败，仍在使用原设备' : '切换失败，请检查权限和设备连接';
      setError(message);
      toast.error(message);
    } finally {
      await refresh();
      inFlight.current.delete(kind);
      setBusy((b) => ({ ...b, [kind]: undefined }));
    }
  };

  const [flippingFrom, setFlippingFrom] = useState<boolean>();
  useEffect(() => {
    if (flippingFrom === undefined) return;
    if (native.cameraIsFront !== flippingFrom || !canFlip) {
      setFlippingFrom(undefined);
      return;
    }
    const timer = window.setTimeout(() => {
      toast.warning('未收到镜头切换确认，请检查设备');
      setFlippingFrom(undefined);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [flippingFrom, native.cameraIsFront, canFlip]);

  const flipping = !!busy.videoinput || flippingFrom !== undefined;
  function flip() {
    if (!canFlip || flipping) return;
    if (hybrid) {
      setFlippingFrom(native.cameraIsFront);
      sendNativeControl('SWITCH_CAMERA');
    } else if (target) void switchDevice('videoinput', target.deviceId);
  }

  const disconnect = async (video: boolean) => {
    if (hybrid) {
      unpublishNativeMedia(video ? NativeMediaSource.WEBCAM : NativeMediaSource.MIC);
      return;
    }
    const track = room.localParticipant.getTrackPublication(
      video ? Track.Source.Camera : Track.Source.Microphone,
    )?.track;
    try {
      if (track) await room.localParticipant.unpublishTrack(track, true);
      if (video) {
        dispatch(updateIsActiveWebcam(false));
        dispatch(updateIsWebcamMuted(false));
        dispatch(updateSelectedVideoDevice(''));
        dispatch(updateVirtualBackground({ type: 'none' }));
      } else {
        dispatch(updateIsActiveMicrophone(false));
        dispatch(updateIsMicMuted(false));
        dispatch(updateSelectedAudioDevice(''));
      }
    } catch {
      toast.error('停止采集失败，请重试');
    }
  };
  return {
    inputs,
    outputs,
    cameras,
    cameraId,
    micId,
    outputId,
    canRoute,
    switchDevice,
    refresh,
    hybrid,
    native,
    available,
    videoOn,
    muted,
    lens,
    canFlip,
    flipping,
    flip,
    busy,
    error,
    disconnect,
    isActiveWebcam,
    isActiveMicrophone,
  };
};

export type Devices = ReturnType<typeof useDevices>;

export function DevicePanel({ data: d, video = false }: { data: Devices; video?: boolean }) {
  const dispatch = useAppDispatch();
  const features = useAppSelector((s) => s.session.currentRoom.metadata?.roomFeatures);
  const admin = useAppSelector((s) => s.session.currentUser?.metadata?.isAdmin);
  const lock = useAppSelector((s) => s.session.currentUser?.metadata?.lockSettings);
  const defaults = useAppSelector((s) => s.session.currentRoom.metadata?.defaultLockSettings);
  const cameraAllowed =
    features?.allowWebcams &&
    (admin || (!features.adminOnlyWebcams && !(lock?.lockWebcam ?? defaults?.lockWebcam)));
  const microphoneAllowed = admin || !(lock?.lockMicrophone ?? defaults?.lockMicrophone);
  const rows = (list: DeviceList, current?: string) =>
    list.map((device, i) => {
      const kind = device.kind;
      const selected = device.deviceId === current;
      const pending = d.busy[kind] === device.deviceId;
      const inactive = (kind === 'audioinput' && d.muted) || (kind === 'videoinput' && !d.videoOn);
      return (
        <button
          key={device.deviceId}
          type="button"
          className="mm-choice"
          role="radio"
          aria-checked={selected}
          disabled={!!d.busy[kind]}
          onClick={() => !selected && void d.switchDevice(kind, device.deviceId)}
        >
          <Icon
            name={
              kind === 'videoinput'
                ? 'camera'
                : /蓝牙|耳机|bluetooth|head|airpod/i.test(device.label)
                  ? 'headset'
                  : kind === 'audioinput'
                    ? 'mic'
                    : 'speaker'
            }
          />
          <span>
            {device.label ||
              (kind === 'videoinput' ? '镜头' : kind === 'audioinput' ? '麦克风' : '播放设备') +
                ' ' +
                (i + 1)}
            <small>
              {pending
                ? '切换中…'
                : selected
                  ? inactive
                    ? '下次开启时使用'
                    : '正在使用'
                  : '已连接'}
            </small>
          </span>
          <span className="mm-radio">{selected && <Icon name="check" />}</span>
        </button>
      );
    });
  const label = d.native.connected && d.available ? d.native.audioRouteLabel : '';
  return (
    <>
      {video ? (
        <>
          <p className="mm-note">
            {!cameraAllowed
              ? '主持人已限制开启视频'
              : d.videoOn
                ? '当前镜头 · ' + (d.lens || actualLabel(d.cameras, d.cameraId) || '系统选择')
                : '视频已关闭，选择镜头不会开启视频'}
          </p>
          {d.hybrid ? (
            d.canFlip ? (
              <button className="mm-action" disabled={d.flipping} onClick={d.flip}>
                <Icon name="flip" />
                翻转镜头
              </button>
            ) : (
              <p className="mm-note">由系统管理，可在视频开启后查看支持的镜头操作</p>
            )
          ) : (
            <div role="radiogroup" aria-label="镜头选择">
              {rows(d.cameras, d.cameraId)}
              {!d.cameras.length && <p className="mm-note">请允许访问摄像头后查看镜头列表</p>}
            </div>
          )}
          {!d.hybrid && cameraAllowed && !d.isActiveWebcam && (
            <button className="mm-action" onClick={() => dispatch(updateShowVideoShareModal(true))}>
              摄像头预览与背景设置
            </button>
          )}
        </>
      ) : d.hybrid ? (
        <>
          <h3>通话设备</h3>
          <p className="mm-note">
            {label ? '当前播放 · ' + label : '音频路由由系统管理'}
            <br />
            麦克风由系统管理
          </p>
          {label && (
            <button className="mm-action" onClick={() => sendNativeControl('SWITCH_AUDIO_ROUTE')}>
              <Icon name="headset" />
              切换设备
            </button>
          )}
        </>
      ) : (
        <>
          <p className="mm-note">
            输入 · {actualLabel(d.inputs, d.micId) || '系统默认'}
            {d.muted && '（已静音）'}
            <br />
            播放 · {(d.canRoute && actualLabel(d.outputs, d.outputId)) || '由系统管理'}
          </p>
          <div role="radiogroup" aria-label="麦克风来源">
            <h3>
              麦克风来源<small>对方听到的声音</small>
            </h3>
            {rows(d.inputs, d.micId)}
            {!d.inputs.length && <p className="mm-note">请允许访问麦克风后查看可用设备</p>}
          </div>
          <div role="radiogroup" aria-label="声音播放">
            <h3>
              声音播放<small>我听到的声音</small>
            </h3>
            {d.canRoute && d.outputs.length ? (
              rows(d.outputs, d.outputId)
            ) : (
              <p className="mm-note">由系统管理，请在系统音频设置中切换</p>
            )}
          </div>
        </>
      )}
      {video && d.isActiveWebcam && (
        <button className="mm-action mm-danger" onClick={() => void d.disconnect(true)}>
          断开摄像头
        </button>
      )}
      {!video && (
        <details className="mm-more-tools">
          <summary>
            音量与麦克风设置
            <Icon name="down" />
          </summary>
          <div className="mm-volume">
            收听音量
            <VolumeControl />
          </div>
          {!d.hybrid && microphoneAllowed && (
            <button className="mm-action" onClick={() => dispatch(updateShowMicrophoneModal(true))}>
              麦克风设置与检测
            </button>
          )}
          {d.isActiveMicrophone && (
            <button className="mm-action mm-danger" onClick={() => void d.disconnect(false)}>
              断开麦克风
            </button>
          )}
        </details>
      )}
      {d.error && (
        <p role="alert" className="mm-note">
          {d.error}
        </p>
      )}
    </>
  );
}
