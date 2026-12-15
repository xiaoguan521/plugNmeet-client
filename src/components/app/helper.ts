import type { Dispatch, SetStateAction } from 'react';
import { once } from 'es-toolkit';
import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import {
  ClientType,
  NatsSubjects,
  VerifyTokenReqSchema,
  VerifyTokenResSchema,
} from 'plugnmeet-protocol-js';

import sendAPIRequest from '../../helpers/api/plugNmeetAPI';
import { IErrorPageProps } from '../extra-pages/Error';
import i18n from '../../helpers/i18n';
import { getAccessToken } from '../../helpers/utils';
import { resolveEndpointUrls } from '../../helpers/endpointResolver';
import { store } from '../../store';
import { updateClientType, updateIsCloud } from '../../store/slices/sessionSlice';

declare const IS_PRODUCTION: boolean;

export type roomConnectionStatus =
  | 'loading'
  | 'connecting'
  | 'checking'
  | 'connected'
  | 'disconnected'
  | 're-connecting'
  | 'error'
  | 'receiving-data'
  | 'insert-e2ee-key'
  | 'ready'
  | 'media-server-conn-established'
  | 'room-ready';

export interface InfoToOpenConn {
  accessToken: string;
  serverVersion: string;
  natsWsUrls: string[];
  roomId: string;
  userId: string;
  roomStreamName: string;
  natsSubjects: NatsSubjects;
}

interface PrefetchedVerifyToken {
  accessToken: string;
  promise: Promise<ArrayBuffer>;
}

const requestVerifyToken = () =>
  sendAPIRequest(
    'verifyToken',
    toBinary(
      VerifyTokenReqSchema,
      create(VerifyTokenReqSchema, {
        isProduction: IS_PRODUCTION,
      }),
    ),
    false,
    'application/protobuf',
    'arraybuffer',
  );

// Kick off verifyToken as soon as the app bundle evaluates so it runs in
// parallel with i18n locale loading (which suspends <App /> before mount).
let prefetchedVerifyToken: PrefetchedVerifyToken | null = null;
if (typeof window !== 'undefined') {
  const bootToken = getAccessToken();
  const isInsecureHttp =
    window.location.protocol === 'http:' && window.location.hostname !== 'localhost';
  if (bootToken && !isInsecureHttp) {
    const promise = requestVerifyToken();
    // Prevent unhandled rejection if verifyToken() is never awaited (e.g. unit tests).
    promise.catch(() => {});
    prefetchedVerifyToken = {
      accessToken: bootToken,
      promise,
    };
  }
}

export const verifyToken = once(
  async (
    setLoading: Dispatch<SetStateAction<boolean>>,
    setError: Dispatch<SetStateAction<IErrorPageProps | undefined>>,
    setOpenConnInfo: Dispatch<SetStateAction<InfoToOpenConn | undefined>>,
    setRoomConnectionStatus: Dispatch<SetStateAction<roomConnectionStatus>>,
    setOpenConn: Dispatch<SetStateAction<boolean>>,
  ) => {
    const accessToken = getAccessToken();
    if (!accessToken) {
      setLoading(false);
      setError({
        title: i18n.t('app.token-missing-title'),
        text: i18n.t('app.token-missing-des'),
      });
      return;
    } else if (window.location.protocol === 'http:' && window.location.hostname !== 'localhost') {
      setLoading(false);
      setError({
        title: i18n.t('app.require-ssl-title'),
        text: i18n.t('app.require-ssl-des'),
      });
      return;
    }

    let r: ArrayBuffer;
    if (prefetchedVerifyToken && prefetchedVerifyToken.accessToken === accessToken) {
      const pending = prefetchedVerifyToken.promise;
      prefetchedVerifyToken = null;
      r = await pending;
    } else {
      r = await requestVerifyToken();
    }
    const res = fromBinary(VerifyTokenResSchema, new Uint8Array(r));

    if (
      res.status &&
      res.natsWsUrls.length &&
      res.roomId &&
      res.userId &&
      res.roomStreamName &&
      res.natsSubjects
    ) {
      setOpenConnInfo({
        accessToken: accessToken,
        natsWsUrls: resolveEndpointUrls(res.natsWsUrls),
        roomStreamName: res.roomStreamName,
        natsSubjects: res.natsSubjects,
        roomId: res.roomId,
        userId: res.userId,
        serverVersion: res.serverVersion ?? '',
      });
      store.dispatch(updateIsCloud(!!res.isCloud));
      store.dispatch(updateClientType(res.clientType ?? ClientType.WEB));

      if (res.enabledSelfInsertEncryptionKey) {
        setLoading(false);
        setRoomConnectionStatus('insert-e2ee-key');
      } else {
        setOpenConn(true);
      }
    } else {
      setLoading(false);
      if (res.msg === 'notifications.room-not-active') {
        setError({
          title: i18n.t('app.meeting-ended-title', { defaultValue: '会议已结束' }),
          text: i18n.t('notifications.room-not-active', {
            defaultValue: '当前会议已结束或尚未开始，如需继续沟通请联系主持人重新发起会议。',
          }),
          variant: 'info',
        });
      } else if (res.msg === 'notifications.token-expired') {
        setError({
          title: i18n.t('app.token-expired-title', { defaultValue: '入会链接已过期' }),
          text: i18n.t('notifications.token-expired', {
            defaultValue: '当前入会链接已过期，请从 OA 重新点击进入或向主持人获取最新链接。',
          }),
          variant: 'info',
        });
      } else {
        setError({
          title: i18n.t('app.verification-failed-title'),
          text: i18n.t(res.msg),
          variant: 'error',
        });
      }
    }
  },
);
