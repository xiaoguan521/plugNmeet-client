import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { isHybridMode, useNativePublisherStatus } from '../../helpers/nativeBridge';
import { Icon } from './icons';

interface Props {
  video?: boolean;
  off: boolean;
  locked: boolean;
  toggle: () => Promise<void>;
  autoStart: boolean;
  warning?: boolean;
  dismiss?: () => void;
}

export function MediaButton({ video, off, locked, toggle, autoStart, warning, dismiss }: Props) {
  const hybrid = isHybridMode();
  const { available } = useNativePublisherStatus();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const initialized = useRef(false);
  const label = video ? (off ? '开启视频' : '关闭视频') : off ? '解除静音' : '静音';
  const run = async () => {
    if (pending.current) return;
    if (locked) {
      toast.info(video ? '主持人已限制开启视频' : '主持人已限制开麦');
      return;
    }
    if (hybrid && !available) {
      toast.warning('正在连接设备，请稍后重试');
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      await toggle();
      if (hybrid) return; // Only the publisher callback may change the displayed state.
    } catch {
      toast.error(
        video ? '操作失败，请检查摄像头权限及设备占用情况' : '操作失败，请检查麦克风权限及设备连接',
      );
    }
    pending.current = false;
    setBusy(false);
  };
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (autoStart && !hybrid && off && !locked) void run();
    // Only the join screen's selection may start capture on mount.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies, exhaustive-deps
  }, []);
  useEffect(() => {
    if (!hybrid) return;
    pending.current = false;
    setBusy(false);
    // Publisher state transitions release a pending command.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [off, hybrid, available, locked]);
  useEffect(() => {
    if (!busy || !hybrid) return;
    const timer = window.setTimeout(() => {
      pending.current = false;
      setBusy(false);
      toast.info('设备未确认操作，请检查权限或重试');
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [busy, hybrid]);
  return (
    <>
      <button className="mm-tool" aria-label={label} aria-busy={busy} disabled={busy} onClick={run}>
        <Icon name={video ? (off ? 'cameraOff' : 'camera') : off ? 'muted' : 'mic'} />
        {label}
      </button>
      {warning && (
        <button className="mm-muted-hint" onClick={dismiss}>
          麦克风已静音 <Icon name="close" />
        </button>
      )}
    </>
  );
}
