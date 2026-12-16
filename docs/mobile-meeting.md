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
