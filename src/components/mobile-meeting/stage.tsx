import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { LocalTrackPublication, RemoteTrackPublication, RoomEvent, Track } from 'livekit-client';
import { getMediaServerConn } from '../../helpers/livekit/utils';
import { CurrentConnectionEvents } from '../../helpers/livekit/types';
import UserAvatar from '../../helpers/ui/userAvatar';
import { useAppDispatch, useAppSelector } from '../../store';
import { activeSpeakersSelector } from '../../store/slices/activeSpeakersSlice';
import type { IVisibleParticipantInfo } from '../../store/slices/interfaces/participant';
import { updatePinCamUserId } from '../../store/slices/roomSettingsSlice';
import { setActiveSidePanel } from '../../store/slices/bottomIconsActivitySlice';
import VideoElm from '../media-elements/videos/video/videoElm';
import { useMeeting } from './context';
import { useVisiblePeople } from './header';
import { Icon } from './icons';
import { meetingLayout } from './model';
import { Sheet } from './sheet';
import { Presentation } from './sharing';

function Tile({
  person: p,
  big,
  open,
  waiting,
  flip,
}: {
  person: IVisibleParticipantInfo;
  big?: boolean;
  open: () => void;
  waiting?: boolean;
  flip?: boolean;
}) {
  const { devices } = useMeeting();
  const own = useAppSelector((s) => s.session.currentUser?.userId === p.userId);
  const participant = useAppSelector((s) => s.participants.entities[p.userId]);
  const speaking = useAppSelector((s) => s.activeSpeakers.entities[p.userId]?.isSpeaking);
  const showRemote = useAppSelector(
    (s) =>
      s.roomSettings.activateWebcamsView && !s.roomSettings.mediaDegradation.incomingWebcamPaused,
  );
  const pin = useAppSelector((s) => s.roomSettings.pinCamUserId === p.userId);
  const camera = getMediaServerConn()
    .getVideoSubscriberParticipant(p.userId)
    ?.getTrackPublication(Track.Source.Camera);
  const canShow = own ? devices.videoOn : showRemote;
  const muted = own ? devices.muted : !participant?.audioTracks || participant.isMuted;
  const active = speaking && !muted;
  const label = own ? (devices.videoOn && devices.lens ? '我 · ' + devices.lens : '我') : p.name;
  const video = useRef<HTMLVideoElement>(null);
  return (
    <div className={'mm-tile' + (big ? ' mm-main' : '') + (active ? ' mm-speaking' : '')}>
      <button
        type="button"
        className="mm-picture"
        onClick={open}
        aria-label={p.name + (active ? '，正在发言' : muted ? '，已静音' : '，麦克风已开启')}
      >
        {(camera instanceof LocalTrackPublication || camera instanceof RemoteTrackPublication) &&
        camera.videoTrack &&
        !camera.isMuted &&
        canShow ? (
          <VideoElm track={camera} ref={video} mirrored={own && devices.lens === '前置'} />
        ) : (
          <UserAvatar className="mm-avatar" src={p.profilePic} name={p.name} seed={p.userId} />
        )}
        <span className="mm-caption">
          <Icon name={active ? 'sound' : muted ? 'muted' : 'mic'} />
          <b>{label}</b>
          {big && (
            <small>
              {waiting
                ? '等待其他成员加入'
                : active
                  ? '正在发言'
                  : pin
                    ? '已固定'
                    : p.isAdmin
                      ? '主持人'
                      : ''}
            </small>
          )}
        </span>
      </button>
      {flip && own && devices.canFlip && (
        <button
          type="button"
          className="mm-flip"
          disabled={devices.flipping}
          onClick={devices.flip}
          aria-label="翻转镜头"
        >
          <span>
            <Icon name="flip" />
            {devices.flipping ? '切换中' : '翻转'}
          </span>
        </button>
      )}
    </div>
  );
}

export function MobileStage({
  viewer,
  otherContent,
}: {
  viewer: ReactNode;
  otherContent: ReactNode;
}) {
  const { panel, show, back, gallery } = useMeeting();
  const dispatch = useAppDispatch();
  const people = useVisiblePeople();
  const localId = useAppSelector((s) => s.session.currentUser?.userId ?? '');
  const speakers = useAppSelector(activeSpeakersSelector.selectAll);
  const pinned = useAppSelector((s) => s.roomSettings.pinCamUserId);
  const cameras = useAppSelector((s) => s.roomSettings.activateWebcamsView);
  const conn = getMediaServerConn();
  const [selected, setSelected] = useState('');
  const [membersHidden, setMembersHidden] = useState(false);
  const [, refresh] = useReducer((n) => n + 1, 0);

  useEffect(() => {
    const sync = () => {
      for (const participant of conn.videoSubscribersMap.values()) {
        const camera = participant.getTrackPublication(Track.Source.Camera);
        if (camera instanceof RemoteTrackPublication) camera.setEnabled(cameras);
      }
      refresh();
    };
    sync();
    conn.on(CurrentConnectionEvents.VideoSubscribers, sync);
    conn.room.on(RoomEvent.TrackMuted, refresh);
    conn.room.on(RoomEvent.TrackUnmuted, refresh);
    conn.room.on(RoomEvent.Reconnected, sync);
    return () => {
      conn.off(CurrentConnectionEvents.VideoSubscribers, sync);
      conn.room.off(RoomEvent.TrackMuted, refresh);
      conn.room.off(RoomEvent.TrackUnmuted, refresh);
      conn.room.off(RoomEvent.Reconnected, sync);
    };
  }, [conn, cameras]);
  const speaking = speakers.filter((s) => s.isSpeaking).sort((a, b) => b.audioLevel - a.audioLevel);
  const { main, strip, present } = meetingLayout(
    people,
    localId,
    speaking.map((s) => s.userId),
    pinned,
    speakers.find((s) => s.lastSpokeAt > 0)?.userId,
  );
  const enlarged = present.find((p) => p.userId === selected);
  function zoom(id: string) {
    setSelected(id);
    show('member');
  }
  const tile = (p: IVisibleParticipantInfo, flip: boolean) => (
    <Tile key={p.userId} person={p} open={() => zoom(p.userId)} flip={flip} />
  );
  const ordinary =
    gallery && present.length > 1 ? (
      <div className="mm-gallery">{present.map((p) => tile(p, false))}</div>
    ) : main ? (
      <Tile
        person={main}
        big
        open={() => zoom(main.userId)}
        waiting={present.length === 1 && main.userId === localId}
      />
    ) : (
      <div className="mm-main mm-center">正在连接…</div>
    );

  return (
    <div className="mm-stage" data-members-hidden={membersHidden ? 'true' : undefined}>
      <div className="mm-content">
        <Presentation viewer={viewer} ordinary={ordinary} otherContent={otherContent} />
      </div>
      <section className="mm-members" data-hidden={membersHidden ? 'true' : undefined}>
        <div className="mm-members-bar">
          <button
            type="button"
            className="mm-members-title"
            onClick={() => dispatch(setActiveSidePanel('PARTICIPANTS'))}
          >
            <strong>参会成员 ({present.length})</strong>
          </button>
          <div className="mm-members-actions">
            <button
              type="button"
              className="mm-members-toggle"
              aria-expanded={!membersHidden}
              onClick={() => setMembersHidden((v) => !v)}
            >
              <Icon name={membersHidden ? 'preview' : 'hide'} />
              <span>{membersHidden ? '显示' : '隐藏'}</span>
            </button>
            <button
              type="button"
              className="mm-members-all"
              onClick={() => dispatch(setActiveSidePanel('PARTICIPANTS'))}
            >
              <span>查看全部</span>
              <Icon name="arrow" />
            </button>
          </div>
        </div>
        {!membersHidden && <div className="mm-strip">{strip.map((p) => tile(p, true))}</div>}
      </section>
      {panel === 'member' && (
        <Sheet title={enlarged?.name ?? '成员已离开'} close={back}>
          {enlarged && (
            <>
              <div className="mm-large">
                <Tile person={enlarged} big open={back} />
              </div>
              <button
                className="mm-action"
                onClick={() => {
                  dispatch(updatePinCamUserId(pinned === selected ? undefined : selected));
                  back();
                }}
              >
                {pinned === selected ? '取消固定' : '固定到主画面'}
              </button>
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}
