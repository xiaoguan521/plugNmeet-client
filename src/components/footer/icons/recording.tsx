import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { CloudRecordingVariants, RecorderBotOptions } from 'plugnmeet-protocol-js';

import { store, useAppDispatch, useAppSelector } from '../../../store';
import { IRoomMetadata } from '../../../store/slices/interfaces/session';
import RecordingModal from './recording/recordingModal';
import { RecordingEvent, RecordingType, SelectedRecordingType } from './recording/IRecording';
import useLocalRecording from './recording/useLocalRecording';
import useCloudRecording from './recording/useCloudRecording';
import { addUserNotification } from '../../../store/slices/roomSettingsSlice';

import { MobileContext } from '../../mobile-meeting/context';
import { Icon } from '../../mobile-meeting/icons';
import { Sheet } from '../../mobile-meeting/sheet';

const RecordingIcon = ({ mobile }: { mobile?: boolean }) => {
  const ui = React.useContext(MobileContext);
  const dispatch = useAppDispatch();
  const {
    hasError: localRecordingError,
    recordingEvent: localRecordingEvent,
    startRecording: startLocalRecording,
    stopRecording: stopLocalRecording,
    resetError: resetLocalRecordingError,
  } = useLocalRecording();

  const {
    hasError: hasCloudRecordingError,
    resetError: resetCloudRecordingError,
    startRecording: startCloudRecording,
    stopRecording: stopCloudRecording,
  } = useCloudRecording();

  const { t } = useTranslation();
  const { roomMetadata, isAllowRecording, isAdmin, isPresenter, showTooltip } = useMemo(() => {
    const session = store.getState().session;
    const roomMetadata = session.currentRoom.metadata as IRoomMetadata;
    return {
      roomMetadata,
      isAllowRecording: roomMetadata.roomFeatures?.recordingFeatures?.isAllow,
      isAdmin: !!session.currentUser?.metadata?.isAdmin,
      isPresenter: !!session.currentUser?.metadata?.isPresenter,
      showTooltip: session.userDeviceType === 'desktop',
    };
  }, []);

  const isRunningCloudRecording = useAppSelector((state) => state.session.isActiveRecording);

  const [disable, setDisable] = useState<boolean>(false);
  const [openModal, setOpenModal] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingType, setRecordingType] = useState<RecordingType>(
    RecordingType.RECORDING_TYPE_NONE,
  );
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const checkedAutoRecording = useRef(false);

  useEffect(() => {
    if (isRunningCloudRecording && recordingType !== RecordingType.RECORDING_TYPE_CLOUD) {
      if (recordingType === RecordingType.RECORDING_TYPE_LOCAL && isRecording) {
        stopLocalRecording();
      }

      setRecordingType(RecordingType.RECORDING_TYPE_CLOUD);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setDisable(false);
      setIsRecording(true);
    } else if (
      isRunningCloudRecording &&
      recordingType === RecordingType.RECORDING_TYPE_CLOUD &&
      !isRecording
    ) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setDisable(false);
      setIsRecording(true);
    } else if (
      !isRunningCloudRecording &&
      recordingType === RecordingType.RECORDING_TYPE_CLOUD &&
      isRecording
    ) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setDisable(false);
      setIsRecording(false);
      setRecordingType(RecordingType.RECORDING_TYPE_NONE);
    }
    //eslint-disable-next-line
  }, [isRunningCloudRecording, recordingType, isRecording]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (localRecordingEvent === RecordingEvent.STARTED_RECORDING) {
      setDisable(false);
      setIsRecording(true);
    } else if (localRecordingEvent === RecordingEvent.STOPPED_RECORDING) {
      setDisable(false);
      setIsRecording(false);
    }
  }, [localRecordingEvent]);

  useEffect(() => {
    const reset = () => {
      setDisable(false);
      setIsRecording(false);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };

    if (hasCloudRecordingError) {
      reset();
      resetCloudRecordingError();
    }
    if (localRecordingError) {
      reset();
      resetLocalRecordingError();
    }
    //eslint-disable-next-line
  }, [hasCloudRecordingError, localRecordingError]);

  const onClickRecordingBtn = async () => {
    if (!isRecording) {
      const canDirectCloudRecord =
        !!roomMetadata.roomFeatures?.recordingFeatures?.isAllowCloud &&
        !roomMetadata.roomFeatures?.endToEndEncryptionFeatures?.enabledSelfInsertEncryptionKey;
      if (canDirectCloudRecord) {
        await startRecording(
          {
            type: RecordingType.RECORDING_TYPE_CLOUD,
            variant: CloudRecordingVariants.FULL_SCREEN_CLOUD_RECORDING,
          },
          roomMetadata.roomFeatures?.recordingFeatures?.recorderBotOptions,
        );
      } else {
        setOpenModal(true);
      }
    } else {
      setOpenModal(false);
      setDisable(true);

      if (recordingType === RecordingType.RECORDING_TYPE_LOCAL) {
        stopLocalRecording();
      } else if (recordingType === RecordingType.RECORDING_TYPE_CLOUD) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
        }
        timerRef.current = setTimeout(() => {
          if (store.getState().session.isActiveRecording) {
            dispatch(
              addUserNotification({
                message: t('footer.notice.recording-did-not-stop'),
                typeOption: 'error',
              }),
            );
          }
          setDisable(false);
        }, 30000);

        await stopCloudRecording();

        if (!store.getState().session.isActiveRecording) {
          if (timerRef.current) {
            clearTimeout(timerRef.current);
          }
        }
      }
    }
  };

  const startRecording = async (
    selectedRecordingType: SelectedRecordingType,
    botOptions?: RecorderBotOptions,
  ) => {
    if (selectedRecordingType.type === RecordingType.RECORDING_TYPE_LOCAL) {
      setDisable(true);
      setRecordingType(selectedRecordingType.type);
      startLocalRecording();
    } else if (selectedRecordingType.type === RecordingType.RECORDING_TYPE_CLOUD) {
      setDisable(true);
      setRecordingType(selectedRecordingType.type);

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        if (!store.getState().session.isActiveRecording) {
          dispatch(
            addUserNotification({
              message: t('footer.notice.recording-not-start'),
              typeOption: 'error',
            }),
          );
        }
        setDisable(false);
      }, 30000);

      await startCloudRecording(selectedRecordingType.variant, botOptions);

      if (store.getState().session.isActiveRecording) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
        }
      }
    }
  };

  const onCloseModal = (
    selectedRecordingType: SelectedRecordingType,
    botOptions?: RecorderBotOptions,
  ) => {
    setOpenModal(false);
    void startRecording(selectedRecordingType, botOptions);
  };

  // for auto cloud recording
  useEffect(() => {
    if (
      isAllowRecording &&
      isAdmin &&
      isPresenter &&
      !isRunningCloudRecording &&
      !checkedAutoRecording.current &&
      roomMetadata.roomFeatures?.recordingFeatures?.enableAutoCloudRecording
    ) {
      const timeout = setTimeout(async () => {
        await startRecording({ type: RecordingType.RECORDING_TYPE_CLOUD });
      }, 1000);
      checkedAutoRecording.current = true;
      return () => clearTimeout(timeout);
    }
    //eslint-disable-next-line
  }, [isRunningCloudRecording]);

  const onStatus = ui?.setRecording;
  useEffect(() => {
    onStatus?.(isRecording);
  }, [isRecording, onStatus]);

  if (!isAllowRecording || !isAdmin) {
    return null;
  }

  if (mobile && ui) {
    return (
      <>
        <button
          className="mm-item"
          type="button"
          disabled={disable}
          aria-pressed={isRecording}
          onClick={() => (isRecording ? ui.show('stopRecording') : void onClickRecordingBtn())}
        >
          <Icon name="record" />
          {isRecording ? '停止录制' : '录制会议'}
        </button>
        {openModal && <RecordingModal showModal onCloseModal={onCloseModal} />}
        {ui.panel === 'stopRecording' && (
          <Sheet title="确认停止录制？" close={ui.back}>
            <button
              className="mm-action mm-danger"
              disabled={disable || !isRecording}
              onClick={() => {
                ui.close();
                if (isRecording) void onClickRecordingBtn();
              }}
            >
              停止录制
            </button>
            <button className="mm-action" onClick={ui.back}>
              取消
            </button>
          </Sheet>
        )}
      </>
    );
  }

  const buttonClasses = clsx(
    'recorder-icon relative footer-icon cursor-pointer flex flex-col items-center justify-center min-w-[36px] sm:min-w-[44px] md:min-w-[56px] 3xl:min-w-[64px] h-[42px] md:h-[48px] 3xl:h-[54px] px-1 sm:px-1.5 md:px-2 rounded-lg transition-colors duration-150 focus-ring hover:bg-Gray-100 dark:hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed',
    {
      'has-tooltip': showTooltip,
      'record bg-Red-400/15 text-Red-400': isRecording,
      'text-Gray-900 dark:text-gray-200': !isRecording,
    },
  );

  const tooltipText = isRecording
    ? t('footer.icons.stop-recording')
    : t('footer.icons.start-recording');

  const label = isRecording ? t('footer.labels.recording') : t('footer.labels.record');

  return (
    <>
      {openModal && <RecordingModal showModal={openModal} onCloseModal={onCloseModal} />}
      <button
        type="button"
        className={buttonClasses}
        onClick={() => onClickRecordingBtn()}
        disabled={disable}
        aria-label={tooltipText.toString()}
      >
        <span className="tooltip">{tooltipText}</span>
        <span className="relative flex items-center justify-center h-5 w-5">
          <i
            className={clsx("pnm-rec text-[12px] font-['Nunito Sans'] font-bold", {
              'text-Red-400': isRecording,
            })}
          />
        </span>
        <span className="footer-icon-label hidden md:block text-[11px] 3xl:text-xs leading-tight mt-1 whitespace-nowrap">
          {label}
        </span>
      </button>
    </>
  );
};

export default RecordingIcon;
