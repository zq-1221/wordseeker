# WordSeeker

离线优先的同声传译桌面应用，支持中、英、法、日、德、俄 6 种语言之间的实时互译。

## 技术栈

| 层       | 选型                                  |
| -------- | ------------------------------------- |
| 框架     | Electron + React + TypeScript         |
| 构建     | Electron Forge + Vite                 |
| 语音识别 | whisper.cpp（本地，流式）             |
| 机器翻译 | LLM API（OpenAI / Claude / DeepSeek） |
| 语音合成 | 待定（MVP 仅字幕）                    |
| 样式     | Tailwind CSS                          |

## 架构

```
桌面端 Electron App
├── Main Process (Node.js)
│   ├── AudioCapture   — 系统音频 + 麦克风采集
│   ├── ASREngine      — whisper.cpp 流式识别 + VAD
│   ├── TranslationSvc — 多 LLM 翻译适配
│   └── SubtitleMgr    — 字幕窗口管理
├── Renderer Process (React)
│   ├── ControlPanel   — 语言选择、启停控制
│   ├── SubtitleOverlay — 双语字幕浮窗
│   └── Settings       — 配置管理
└── IPC Bridge
    └── 主进程 ↔ 渲染进程事件通信
```

### 数据流

```
麦克风/系统音频
    │
    ▼
AudioCapture (PCM 16kHz mono chunks)
    │
    ▼
VAD (语音活动检测，切分说话片段)
    │
    ▼
whisper.cpp (流式推理，产出文本片段)
    │
    ▼
SentenceDetector (合并片段，判断句子完整性)
    │
    ▼
TranslationSvc (调用 LLM API，保留上下文)
    │
    ▼
SubtitleMgr (渲染双语字幕浮窗)
```

## 项目结构

```
wordseeker/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── forge.config.ts
├── tailwind.config.js
├── README.md
├── TODO.md
├── electron/
│   ├── main.ts                    # Electron 主进程入口
│   ├── preload.ts                 # 预加载脚本（暴露 IPC 接口）
│   ├── services/
│   │   ├── audio-capture.ts       # 音频采集（系统音频 + 麦克风）
│   │   ├── asr-engine.ts          # whisper.cpp 封装 + VAD
│   │   ├── translation-svc.ts     # 多 LLM 翻译适配器
│   │   ├── sentence-detector.ts   # 句子边界检测
│   │   └── subtitle-manager.ts    # 字幕窗口生命周期
│   └── ipc/
│       └── handlers.ts            # IPC 事件注册
├── src/
│   ├── main.tsx                   # React 入口
│   ├── App.tsx                    # 根组件
│   ├── components/
│   │   ├── ControlPanel.tsx       # 主控面板
│   │   │   ├── LanguageSelect.tsx # 语言选择器
│   │   │   └── RecordButton.tsx   # 录音按钮
│   │   ├── SubtitleOverlay.tsx    # 字幕浮窗
│   │   │   ├── SubtitleLine.tsx   # 单条双语字幕
│   │   │   └── HistoryPanel.tsx   # 历史记录面板
│   │   └── Settings/
│   │       ├── SettingsDialog.tsx # 设置弹窗
│   │       ├── ApiKeyForm.tsx     # API Key 配置
│   │       └── AudioSourcePicker.tsx # 音频源选择
│   ├── hooks/
│   │   ├── useASR.ts              # ASR 状态 hook
│   │   ├── useTranslation.ts      # 翻译状态 hook
│   │   └── useAudioSource.ts      # 音频源 hook
│   ├── stores/
│   │   └── settings.ts            # 用户设置持久化
│   ├── lib/
│   │   └── ipc-client.ts          # IPC 客户端封装
│   └── styles/
│       └── index.css              # Tailwind 入口
├── resources/
│   ├── icon.png
│   └── tray-icon.png
└── models/                        # whisper 模型存放（gitignore）
    └── .gitkeep
```

## 环境要求

- Node.js >= 20
- macOS >= 13 或 Windows 10+
- whisper.cpp 编译产物（首次运行自动下载或本地编译）
- 至少一个 LLM API Key（OpenAI / Anthropic / DeepSeek）

## 开发

```bash
# 安装依赖
npm install

# 下载 whisper 模型
npm run download-model  # 默认 base 模型 ~75MB

# 启动开发
npm run dev

# 打包
npm run make
```

## MVP 范围

- [ ] 系统音频 + 麦克风双源采集
- [ ] whisper.cpp 流式语音识别
- [ ] 6 语言双向翻译（LLM API）
- [ ] 双语字幕浮窗
- [ ] 基本设置（语言、API Key）
