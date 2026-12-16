import { lazy, Suspense } from 'react';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  updateAllowPlayAudioNotification,
  updateShowRoomSettingsModal,
} from '../../store/slices/roomSettingsSlice';
import {
  setActiveSidePanel,
  updateDisplaySpeechSettingOptionsModal,
  updateIsActiveInsightsAiTextChat,
} from '../../store/slices/bottomIconsActivitySlice';
import { useMobileOrientationToggle } from '../../helpers/hooks/useMobileOrientation';
import MenuDialogs from '../footer/icons/menus';
import AdminMenus from '../footer/icons/menus/adminMenus';
import RecordingIcon from '../footer/icons/recording';
import ReactionsIcon from '../footer/icons/reactions';
import UserNotifications from '../user-notifications';
import { DevicePanel } from './devices';
import { useMeeting } from './context';
import { type Glyph, Icon } from './icons';
import { Sheet } from './sheet';

const RoomSettings = lazy(() => import('../header/room-settings'));
const ExportHub = lazy(() => import('../export-hub'));

function Item({ action, icon, text }: { action: () => void; icon: Glyph; text: string }) {
  return (
    <button type="button" className="mm-item" onClick={action}>
      <Icon name={icon} />
      {text}
    </button>
  );
}

export function More() {
  const { panel, show, back, close, devices, gallery, setGallery } = useMeeting();
  const dispatch = useAppDispatch();
  const admin = useAppSelector((s) => !!s.session.currentUser?.metadata?.isAdmin);
  const meta = useAppSelector((s) => s.session.currentRoom.metadata);
  const features = meta?.roomFeatures;
  const settings = useAppSelector((s) => s.roomSettings.isShowRoomSettingsModal);
  const notifications = useAppSelector((s) => s.roomSettings.allowPlayAudioNotification);
  const aiActive = useAppSelector((s) => s.bottomIconsActivity.isActiveInsightsAiTextChat);
  const { isForcedLandscape, toggleOrientation } = useMobileOrientationToggle();
  return (
    <>
      {/* Keep recording and notification listeners mounted even when the sheet is closed. */}
      <Sheet title="更多操作" open={panel === 'more'} close={close}>
        <div className="mm-options">
          <Item
            icon="flip"
            text="视频设置"
            action={() => {
              void devices.refresh();
              show('video');
            }}
          />
          <RecordingIcon mobile />
          <Item icon="bell" text="消息提醒" action={() => show('alerts')} />
          <ReactionsIcon handOnly />
          <Item icon="layout" text="布局" action={() => show('layout')} />
          {features?.insightsFeatures?.transcriptionFeatures?.isEnabled && (
            <Item
              icon="chat"
              text="字幕"
              action={() => {
                close();
                dispatch(updateDisplaySpeechSettingOptionsModal(true));
              }}
            />
          )}
          <Item
            icon="rotate"
            text={isForcedLandscape ? '恢复竖屏' : '横屏'}
            action={() => {
              close();
              void toggleOrientation();
            }}
          />
          <Item
            icon="settings"
            text="会议设置"
            action={() => dispatch(updateShowRoomSettingsModal(true))}
          />
        </div>
        <div className="mm-options mm-secondary">
          {features?.pollsFeatures?.isActive && (
            <Item icon="layout" text="投票" action={() => dispatch(setActiveSidePanel('POLLS'))} />
          )}
          {features?.insightsFeatures?.aiFeatures?.aiTextChatFeatures?.isEnabled && (
            <Item
              icon="chat"
              text={aiActive ? '关闭 AI' : 'AI 助手'}
              action={() => {
                close();
                dispatch(updateIsActiveInsightsAiTextChat(!aiActive));
              }}
            />
          )}
          {features?.breakoutRoomFeatures?.isActive && !meta?.isBreakoutRoom && (
            <Item
              icon="layout"
              text="分组讨论"
              action={() => dispatch(setActiveSidePanel('BREAKOUT_ROOMS'))}
            />
          )}
          {admin && <AdminMenus />}
          {admin && <Item icon="export" text="导出" action={() => show('export')} />}
        </div>
        <button className="mm-action mm-cancel" onClick={close}>
          取消
        </button>
      </Sheet>
      {panel === 'video' && (
        <Sheet title="视频设置" close={back} done>
          <DevicePanel data={devices} video />
        </Sheet>
      )}
      {panel === 'audio' && (
        <Sheet title="音频设备" close={back} done>
          <DevicePanel data={devices} />
        </Sheet>
      )}
      {panel === 'layout' && (
        <Sheet title="布局" close={back} done>
          <div role="radiogroup" aria-label="会议布局">
            {['发言人视图', '宫格视图'].map((text, index) => (
              <button
                className="mm-choice"
                key={text}
                role="radio"
                onClick={() => setGallery(!!index)}
                aria-checked={gallery === !!index}
              >
                <Icon name={index ? 'layout' : 'camera'} />
                <span>{text}</span>
                <span className="mm-radio">{gallery === !!index && <Icon name="check" />}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      <Sheet title="消息提醒" open={panel === 'alerts'} close={back} done>
        <button
          className="mm-sound"
          role="switch"
          aria-checked={notifications}
          onClick={() => dispatch(updateAllowPlayAudioNotification(!notifications))}
        >
          <Icon name="bell" />
          <span>
            会议提示音<small>{notifications ? '已开启' : '已关闭'} · 不影响聊天未读计数</small>
          </span>
          <span className="mm-switch" />
        </button>
        <div className="mm-history">
          <UserNotifications mobile />
        </div>
      </Sheet>
      <MenuDialogs isAdmin={admin} dialogsOnly />
      <Suspense fallback={null}>
        {settings && <RoomSettings />}
        {admin && panel === 'export' && <ExportHub show onClose={back} />}
      </Suspense>
    </>
  );
}
