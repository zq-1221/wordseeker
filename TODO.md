# TODO — WordSeeker 开发任务清单

## Phase 0 — 项目脚手架 ✅

- [x] **init**: Electron Forge + Vite + React + TypeScript 初始化
- [x] **tailwind**: 集成 Tailwind CSS
- [x] **structure**: 按 README 结构创建目录和空模块文件
- [x] **ipc**: 建立 IPC 通道框架（preload + handlers）

## Phase 1 — 音频采集

> ⚡ 依赖 Phase 0 完成

- [x] **device-enum**: 枚举系统音频输入设备（麦克风）
- [x] **loopback-perm**: macOS 屏幕录制权限检测 + 引导提示（Ventura+ 必需）
- [ ] **system-audio**: macOS/Windows 系统音频环回采集（loopback）
- [x] **audio-chunk**: PCM 16kHz 单声道分块输出（IPC chunk relay + VAD + ASR 管线已贯通）
- [x] **audio-source-picker**: 音频源选择 UI 组件

## Phase 2 — 语音识别 (ASR)

> ⚡ 依赖 Phase 1 完成

- [x] **whisper-build**: whisper.cpp Node.js 绑定集成（方案：子进程调用 whisper-cli，stdin 传入 PCM 音频）
- [x] **model-download**: whisper 模型下载脚本（base，~75MB）
- [x] **vad**: 语音活动检测（能量检测 VAD，静音切分说话片段）
- [x] **stream-asr**: 流式识别，边说话边出文字（子进程 stdin/stdout 流式交互）
- [x] **multi-lang**: 中英法日德俄 6 语言 ASR 切换

## Phase 3 — 翻译服务

> ⚡ 依赖 Phase 2 完成

- [x] **llm-adapter**: 统一 LLM 接口抽象（OpenAI / Anthropic / DeepSeek）
- [x] **context-prompt**: 带上下文的翻译 Prompt 模板（保持连贯性）
- [x] **stream-translate**: SSE 流式翻译，边译边显示
- [x] **lang-pairs**: 6 语言 30 种方向自动适配 Prompt
- [ ] **quality-test**: 各语言对翻译质量基线测试（重点关注非英语对：中日、中法等）⏳ 待 API Key 配置后进行

## Phase 4 — 字幕显示 ✅

> ⚡ 依赖 Phase 3 完成

- [x] **subtitle-window**: 独立字幕浮窗（透明背景、置顶、无边框）
- [x] **bilingual-line**: 双语字幕组件（原文上 + 译文下）
- [x] **scroll-flow**: 字幕滚动追加、淡出旧行
- [x] **position-drag**: 浮窗拖拽定位 + 位置记忆
- [x] **style-custom**: 字体大小、颜色、透明度可调

## Phase 5 — 控制面板 ✅

- [x] **language-select**: 源语言 / 目标语言下拉选择
- [x] **record-control**: 开始/暂停/停止录音按钮 + 状态指示
- [x] **status-bar**: ASR 状态、翻译延迟、网络状态
- [x] **tray**: 系统托盘图标 + 快捷菜单

## Phase 6 — 设置与持久化

- [x] **settings-store**: 持久化用户设置（JSON 文件存储，替代 electron-store ESM 兼容问题）
- [ ] **api-key-form**: API Key 配置表单 UI
- [ ] **model-mgmt**: whisper 模型管理（下载/切换/删除）
- [ ] **hotkey**: 全局快捷键（启停翻译等）

## Bug 修复清单 — 来自代码审查

> 审查时间：2026-05-06，12 个 commit 的完整 code review

### 🔴 严重（必须修）

- [x] **renderer-audio-capture**: 渲染进程缺少 `getUserMedia` + `AudioContext` 麦克风采集代码，整个音频管线无法工作。需创建 `src/hooks/useAudioCapture.ts`，调用 `getUserMedia`、创建 `AudioContext`、重采样到 16kHz、转 Int16 PCM 后通过 `api.send('audio:chunk', buffer)` 发送 ✅ 2026-05-06
- [x] **double-translate**: `handlers.ts:163-190` 每句话调用 `translateStream()` + `translate()` 两次 API，费用翻倍。应只保留流式翻译，在 stream `.then()` 中累积结果并更新字幕 ✅ 2026-05-06
- [x] **tray-noop**: `main.ts:76-78` 托盘「Show/Hide Subtitles」click 函数体为空，需实现 toggle 逻辑并给 `SubtitleManager` 加 `isVisible()` 方法 ✅ 2026-05-06
- [x] **api-key-plaintext**: `settings-store.ts` API Key 明文写入 JSON 文件。需用 Electron `safeStorage` 加密存储 ✅ 2026-05-06
- [x] **whisper-binary-check**: `asr-engine.ts:159-174` `findWhisperBinary()` 不检查文件是否存在，直接返回第一个非空路径。需加 `fs.existsSync` ✅ 2026-05-06

### 🟡 重要（应该修）

- [x] **vad-reset**: VAD 停止录音后未调用 `reset()`，旧音频残留污染下次录音。需在 ASR stop 时调用 `vadDetector.reset()` ✅ 2026-05-06
- [x] **translation-null-guard**: `translation-svc.ts` `translate()` / `translateStream()` 未检查 `this.client` 是否为 null，未配置时调用会崩溃 ✅ 2026-05-06
- [x] **stream-no-context**: `translateStream()` 不更新翻译上下文窗口，多句话翻译连贯性会下降 ✅ 2026-05-06
- [x] **sentence-unbounded**: `sentence-detector.ts` 无最大缓冲限制，长段无标点独白会导致内存无限增长 ✅ 2026-05-06
- [x] **audio-pause-no-handler**: `RecordControl.tsx:31` 发送 `audio:pause` 但 main process 无对应 handler，暂停按钮无效 ✅ 2026-05-06
- [x] **settings-changed-no-handler**: `LanguageSelect.tsx:29,35` 发送 `settings:changed` 但 main process 无对应 handler ✅ 2026-05-06
- [x] **resume-asr-bug**: `RecordControl.tsx:34-36` 暂停后恢复录音时 ASR 进程已在运行，调用 `asrEngine.start()` 会抛错 ✅ 2026-05-06
- [x] **api-on-leak**: `RecordControl.tsx:15-17` `api.on` 写在组件顶层而非 `useEffect` 内，每次渲染重复注册监听器 ✅ 2026-05-06

### 🟢 建议（Nice-to-have）

- [x] **preload-whitelist**: preload 不限制 IPC 通道白名单，建议加 channel 白名单提升安全性 ✅ 2026-05-06
- [x] **no-tests**: 零测试覆盖。VAD → ASR → Sentence → Translation 管线需要至少单元测试 ✅ 2026-05-06（VAD 5 + Sentence 10 = 15 tests）
- [x] **asr-error-broadcast**: whisper 进程崩溃时仅在 console.error 输出，UI 无感知，需加 `broadcast(IPC.ASR_STATUS, { status: 'error' })` ✅ 2026-05-06
- [x] **broadcast-destroyed**: `broadcast()` 未检查 `win.isDestroyed()`，已销毁窗口上 `webContents.send` 可能抛错 ✅ 2026-05-06
- [x] **subtitle-destroy-quit**: 应用退出时未调用 `subtitleManager.destroy()` 清理字幕窗口 ✅ 2026-05-06

## Phase 7 — 增强功能 (v1.1+)

- [ ] **history**: 翻译历史记录 + 导出
- [ ] **tts**: TTS 语音播报（edge-tts 或 API TTS）
- [ ] **offline-mt**: 离线翻译降级方案（NLLB 小模型）
- [ ] **speaker-diarization**: 多人说话区分
- [ ] **installer**: 打包 + 自动更新
