import { useAppSelector } from '../../store';
import { useMeeting } from './context';
import { Sheet } from './sheet';

interface Props {
  leave: () => Promise<void>;
  end: () => Promise<void>;
  busy: boolean;
}

export function MobileLeave({ leave, end, busy }: Props) {
  const { panel, show, back, close } = useMeeting();
  const admin = useAppSelector((s) => s.session.currentUser?.metadata?.isAdmin);
  const sharing = useAppSelector((s) => s.bottomIconsActivity.isActiveScreenshare);
  const confirmEnd = panel === 'end' && admin;
  return (
    <>
      <button type="button" className="mm-leave" onClick={() => show('leave')}>
        <span>离开</span>
      </button>
      {(panel === 'leave' || panel === 'end') && (
        <Sheet
          title={confirmEnd ? '确定结束所有人的会议？' : '离开会议？'}
          close={() => !busy && back()}
        >
          {sharing && <p className="mm-note">离开后将同时停止共享</p>}
          {confirmEnd ? (
            <>
              <p className="mm-note">所有参会成员将同时离开，此操作无法撤销。</p>
              <button className="mm-action mm-danger" disabled={busy} onClick={end}>
                确认结束所有人的会议
              </button>
            </>
          ) : (
            <>
              <button className="mm-action mm-primary" disabled={busy} onClick={leave}>
                离开会议
              </button>
              {admin && (
                <button className="mm-action mm-danger" disabled={busy} onClick={() => show('end')}>
                  结束所有人的会议
                </button>
              )}
            </>
          )}
          <button className="mm-action" onClick={close} disabled={busy}>
            取消
          </button>
        </Sheet>
      )}
    </>
  );
}
