# 神玥会议手机端交互改造

## 原入口与操作对应关系

| 原入口 | 原有操作或事件 | 手机入口 |
| --- | --- | --- |
| 顶栏标题、倒计时、网络 | Header、DurationView、ConnectionStatusPanel | 标题区展开会议详情，保留会议到时提醒 |
| 麦克风与下拉 | manageMic、publishMicrophone、muteUnmuteMic、updateShowMicrophoneModal、leaveMic | 底栏第一项及音频设备 |
| 摄像头与下拉 | toggleWebcam、onSelectedDevice、useWebcamPublisher、leaveWebcam | 底栏第二项及更多中的视频设置 |
| 原生扬声器、相机、音符 | sendNativeControl 的 SWITCH_AUDIO_ROUTE、SWITCH_CAMERA、TOGGLE_SCREEN_AUDIO | 音频设备、本人小窗与视频设置、本人共享区 |
| 共享、收起回显、停止 | useScreenshare 的 toggleScreenShare 和 endScreenShare、ScreenShareTracks、showLocalPreview | 普通会议主按钮、共享控制区 |
| 观看共享 | VideoElm 的 resetZoom、fullScreen、缩放与拖动 | 观看区工具栏 |
| 成员、邀请、固定、管理 | setActiveSidePanel、InviteParticipantModal、updatePinCamUserId、ParticipantsComponent | 成员标题、会议详情及放大的成员画面 |
| 聊天、未读 | setActiveSidePanel、totalUnreadChatMsgs、unreadMsgFrom | 底栏第四项 |
| REC、举手、提醒 | onClickRecordingBtn、toggleRaiseHand、updateAllowPlayAudioNotification、UserNotifications | 更多操作及顶栏录制状态 |
| 旋转、设置、快捷键、导出 | toggleOrientation、updateShowRoomSettingsModal、updateShowKeyboardShortcutsModal、ExportHub | 更多操作 |
| 主持人控制、投票、字幕、AI、分组 | AdminMenus、IconsInMenu、MenusIcon 的弹窗及原功能监听器 | 更多操作按权限和房间能力显示 |
| 挂断、系统关闭请求 | pnm:request-close、handleLeave、handleEndMeeting、notifyHostVoluntaryLeave、endSession、endRoom | 顶部离开、二次确认全员结束。分组保留返回主会场 |

原有成员菜单提供演示者切换，沿用其权限和含义。会中手机页面不生成新的入会令牌或会议连接。

## 界面预览

以下截图取自本地 Chromium。会议名、头像、设备和媒体源均为测试样例，正式页面读取当前房间、参与者和设备的实际状态。点击图片可查看原图。

| 普通会议 | 音频设备 | 开始共享 |
| --- | --- | --- |
| [![普通会议](mobile-preview/ordinary.png)](mobile-preview/ordinary.png) | [![音频设备](mobile-preview/audio.png)](mobile-preview/audio.png) | [![开始共享](mobile-preview/start.png)](mobile-preview/start.png) |
| 本人共享 | 暂停共享 | 更多操作 |
| [![共享中](mobile-preview/local.png)](mobile-preview/local.png) | [![暂停](mobile-preview/paused.png)](mobile-preview/paused.png) | [![更多](mobile-preview/more.png)](mobile-preview/more.png) |

另可查看[视频设置](mobile-preview/video.png)、[本人预览](mobile-preview/preview.png)、[观看他人共享](mobile-preview/remote.png)、[320 像素窄屏](mobile-preview/ordinary320.png)和[横屏](mobile-preview/sharing844.png)。

## 改动范围

以 `eb0ef4c0` 为改造前基线。下表中的组件路径相对于 `src/components/`。手机会中页面仅在 `UserDeviceType.MOBILE` 且非录制端时启用。桌面和录制端保留原来的布局入口。

| 文件 | 用途 |
| --- | --- |
| `app/index.tsx`、`main-area/{index,mainView}.tsx` | 按设备选择页面，保留原主舞台和画中画挂载点 |
| `mobile-meeting/{index,header,stage,controls,sheet,icons}.tsx`、`mobile-meeting/{context,model}.ts` | 顶栏、底栏、成员小窗、主画面、弹层和返回顺序 |
| `mobile-meeting/{devices,sharing,more,leave}.tsx`、`mobile-meeting/shareMedia.ts` | 设备、共享、更多和离会 |
| `mobile-meeting/mobile.css`、`mobile-meeting/{sharing,shenyue}.webp` | 手机专用样式、插图和品牌图 |
| `footer/icons/{microphone,webcam,recording,reactions,menus,endMeeting}.tsx`、`footer/icons/menus/menuItemHelper.tsx`、`footer/icons/hooks/{useScreenshare,useWebcamPublisher}.ts` | 复用原操作、权限和发布流程 |
| `media-elements/screenshare/videoElm.tsx`、`participants/participant/index.tsx`、`chat/text-box/index.tsx`、`user-notifications/index.tsx` | 观看共享、成员操作、聊天草稿、提醒 |
| `src/helpers/livekit/{ConnectLivekit,HandleMediaTracks,ParticipantMediaManager,types}.ts` | 手机端单独移除共享音频时保留仍在发布的共享视频 |
| `mobile-meeting/__tests__/model.test.ts` | 画面排序、镜头选择、共享暂停与恢复、失败回退 |

## SDK 调用与能力限制

- **会议和设备**　从现有连接的 `getMediaServerConnRoom()` 读取房间，通过 `getTrackPublication()` 读取轨道。沿用 `setMicrophoneEnabled()`、`setCameraEnabled()` 和 `Room.switchActiveDevice()`。浏览器只展示可枚举、可切换的设备。
- **浏览器共享**　复用 `createLocalScreenTracks()`、`publishTrack()` 和 `unpublishTrack()`。需要浏览器支持屏幕采集。为避免把会议播放声回传给其他人，手机浏览器只发布获准采集的标签页声音。没有声音轨道时需重新授权共享。
- **暂停与预览**　对可控的本地共享轨道调用 `LocalTrackPublication.mute()/unmute()`。暂停时先停止发送共享音频，恢复时先恢复画面，再按原选择恢复声音。预览截取共享源的一帧，避免重复拍到预览本身。远端回显用 `RemoteTrackPublication.setEnabled()` 控制本地接收。
- **状态同步**　监听 `ScreenShareTracks`、`RoomEvent.TrackMuted/TrackUnmuted`、`LocalTrackUnpublished`、`Reconnected` 和页面可见性变化。重连或切回应用后读取当前轨道。
- **原生应用**　复用 `publishNativeMedia()`、`unpublishNativeMedia()` 及 `sendNativeControl()` 的 `SWITCH_AUDIO_ROUTE`、`SWITCH_CAMERA`、`TOGGLE_SCREEN_AUDIO`。输入随系统路由管理，声音采集取决于宿主和音源应用。当前桥接接口无法确认原生共享暂停，因此隐藏该操作。没有可靠的私密显示能力，未加入提词卡。

## 验证记录

| 范围 | 结果和边界 |
| --- | --- |
| 客户端 | `npm run build`、`npm run lint:typecheck`、改动范围的 Oxlint 检查通过。`npm test` 通过 29 个文件的 518 项测试，包含 11 个手机端用例。构建使用相同源码的隔离副本，保留工作区原来的发布产物。 |
| 布局 | Chromium 逐一检查 320×568、360×640、390×844、430×932、844×390、568×320 下的普通会议、本人共享、暂停及观看共享。24 组主界面均未检出水平溢出、控件中心遮挡或小于 48×48 CSS 像素的可见操作按钮。另检查了 1440×900 桌面布局。 |
| 操作 | 本地测试使用模拟设备、原生桥接和会议事件。检查了静音切换设备、蓝牙断开回退、翻转镜头、固定画面、成员和聊天、返回与取消离会、共享失败和恢复、停止投屏、观看缩放及全屏。测试页未接入线上会议 API。 |
| 媒体 | 两个浏览器页面用 WebRTC 直连，发送合成画面和两路独立测试音。接收端测得双声、仅麦克风、仅共享声、双静音四种组合。暂停后画面变黑、共享声停止、麦克风保持，恢复后两路音频和画面恢复。打开和收起预览没有中断接收。 |

### 待真机和正式会议验证

需用两个独立参会端复查实际听感、蓝牙及听筒切换、真机镜头与权限、锁屏后台共享、系统及主持人停止投屏。还需覆盖真实服务端断网重连、多人进出、录制、主持人权限变化和结束全员会议。浏览器直连测试没有经过正式信令和媒体服务器。原生包更新和客户端网页发布是两个独立步骤。
