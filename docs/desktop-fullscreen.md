# 桌面浏览器的会议全屏

直接在电脑浏览器中打开会议链接，链接验证通过后，已获自动全屏权限的页面会进入全屏。普通浏览器通常需要一次用户操作，点击「加入会议」即可。如果跳过了入会页，点击会议画面即可，无需按 F11。共享屏幕、画中画等操作会优先使用这次点击所需的浏览器权限。

如果首次点击未能进入全屏，会议画面上方会保留「点击进入全屏会议模式」按钮。点击按钮可以重试，点击旁边的「×」可以关闭提示。之后点击会议画面不会再自动请求全屏。

在会议页右上角点「⋮ → 退出全屏」。退出后，同一页面不会再次自动全屏。如需恢复，点「⋮ → 进入全屏」。浏览器保留自己的退出方式，例如 Esc。菜单只能切换网页请求的全屏，已用 F11 打开的浏览器窗口全屏仍由浏览器控制。[MDN 全屏说明](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API/Guide#getting_out_of_full_screen_mode)

## 让受管 Chrome 打开会议时直接全屏

1. 在企业管理端的 Chrome 策略 `AutomaticFullscreenAllowedForUrls` 列表中加入 `https://meet.jbysoft.com`。保留已有的其他条目。只填写实际会议站点的协议、主机和非默认端口，省略会议路径和入会令牌。若站点同时命中阻止列表，阻止策略优先。[Chrome 自动全屏策略](https://chromium.googlesource.com/chromium/src/%2B/HEAD/components/policy/resources/templates/policy_definitions/ContentSettings/AutomaticFullscreenAllowedForUrls.yaml)
2. 在目标电脑打开 `chrome://policy`，点击「重新加载政策」，确认该策略的值包含会议站点，且状态正常。[Google 策略验证说明](https://support.google.com/chrome/a/answer/9027408?hl=zh-Hans)
3. 用新的有效会议链接打开独立标签页，不点击页面，确认会议进入全屏。通过右上角菜单退出，点击会议画面应保持窗口状态。

策略在浏览器端配置。部署前端时保留原站点的 `assets/config.js`。撤销自动授权时，仅需从允许列表移除该会议站点并刷新策略。

手机、平板、移动 SDK、Electron SDK、嵌入其他页面的会议以及录制和推流机器人均不启用此功能。摄像头和共享画面仍可单独放大。
