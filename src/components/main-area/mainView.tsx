import React, { useContext } from 'react';
import { MobileContext } from '../mobile-meeting/context';
import { MobileStage } from '../mobile-meeting/stage';

import { useSharedNotepad } from './hooks/useSharedNotepad';
import { useWhiteboard } from './hooks/useWhiteboard';
import { useExternalMediaPlayer } from './hooks/useExternalMediaPlayer';
import { useDisplayExternalLink } from './hooks/useDisplayExternalLink';
import { useVideosComponent } from './hooks/useVideosComponent';
import { useScreenShareElements } from './hooks/useScreenShareElements';
import { useTranslationTranscription } from './hooks/useTranslationTranscription';
import { useVideoLayout } from './hooks/useVideoLayout';

import AudioElements from '../media-elements/audios';
import AudioParticipantsGrid from '../media-elements/audio-participants-grid';
import LayoutWrapper from './layoutWrapper';
import { useInsightsAiTextChat } from './hooks/useInsightsAiTextChat';
import { useNotepadController } from '../shared-notepad/useNotepadController';

interface IMainViewProps {
  isRecorder: boolean;
  isActiveWhiteboard: boolean;
  isActiveExternalMediaPlayer: boolean;
  isActiveDisplayExternalLink: boolean;
  hasScreenShareSubscribers: boolean;
  hasVideoSubscribers: boolean;
}

const MainView = ({
  isRecorder,
  isActiveWhiteboard,
  isActiveExternalMediaPlayer,
  isActiveDisplayExternalLink,
  hasScreenShareSubscribers,
  hasVideoSubscribers,
}: IMainViewProps) => {
  const { showVerticalVideoView, showVideoElms, pinCamUserId } = useVideoLayout({
    hasScreenShareSubscribers,
    isActiveWhiteboard,
    isActiveExternalMediaPlayer,
    isActiveDisplayExternalLink,
    hasVideoSubscribers,
  });

  const sharedNotepadElm = useSharedNotepad();
  useNotepadController();
  const insightsAiTextChatElm = useInsightsAiTextChat();
  const whiteboardElm = useWhiteboard(isActiveWhiteboard, hasScreenShareSubscribers, showVideoElms);
  const externalMediaPlayerElm = useExternalMediaPlayer(
    isActiveExternalMediaPlayer,
    hasScreenShareSubscribers,
    isActiveWhiteboard,
    isRecorder,
  );
  const displayExternalLinkElm = useDisplayExternalLink(
    isActiveDisplayExternalLink,
    hasScreenShareSubscribers,
    isActiveWhiteboard,
    isActiveExternalMediaPlayer,
    isRecorder,
  );

  const videosComponentElm = useVideosComponent(hasVideoSubscribers, showVerticalVideoView);
  const screenShareElementsElm = useScreenShareElements(hasScreenShareSubscribers);
  const translationTranscriptionElm = useTranslationTranscription();

  const mobile = useContext(MobileContext);
  if (mobile) {
    return (
      <>
        <MobileStage
          viewer={screenShareElementsElm}
          otherContent={
            whiteboardElm ||
            (isActiveExternalMediaPlayer && externalMediaPlayerElm) ||
            (isActiveDisplayExternalLink && displayExternalLinkElm)
          }
        />
        {sharedNotepadElm}
        {insightsAiTextChatElm}
        {translationTranscriptionElm}
        <AudioElements />
      </>
    );
  }

  const showAudioParticipantsGrid =
    !hasVideoSubscribers &&
    !hasScreenShareSubscribers &&
    !isActiveWhiteboard &&
    !isActiveExternalMediaPlayer &&
    !isActiveDisplayExternalLink;

  return (
    <>
      <LayoutWrapper
        isActiveScreenShare={hasScreenShareSubscribers}
        showVideoElms={showVideoElms}
        showVerticalVideoView={showVerticalVideoView}
        pinCamUserId={pinCamUserId}
      >
        {showAudioParticipantsGrid && <AudioParticipantsGrid />}
        {videosComponentElm}
        {screenShareElementsElm}
        {sharedNotepadElm}
        {insightsAiTextChatElm}
        {whiteboardElm}
        {translationTranscriptionElm}
        {externalMediaPlayerElm}
        {displayExternalLinkElm}
      </LayoutWrapper>
      <AudioElements />
    </>
  );
};

export default React.memo(MainView);
