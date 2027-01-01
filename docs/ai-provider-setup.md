# Fomo AI 服务商接入

## 使用

设置 → Fomo AI → 设置（最上方的「服务商与模型」），选择服务商，填入你的 API Key，获取模型或手动输入模型 ID，测试连接，再保存并启用。聊天面板可直接到达此设置。切换仅改变当前使用的服务商，按服务商与完整 API 地址独立加密保存密钥和模型选择；更改地址必须重新提供对应的 Key，其他服务商的 Key 不会复用。测试只发送一句测试文字，可能计费，模型列表不发送笔记。API 额度与普通聊天会员/编程套餐并非必然相同。

当前支持 OpenAI Chat Completions 兼容的 DeepSeek、百炼、硅基流动、智谱 GLM、Kimi、豆包方舟、OpenAI、OpenRouter、Claude（兼容层）、Gemini（兼容层）、本机 Ollama 和自定义接口。Claude / Gemini 兼容层不等于原生 API 的完整功能；某些模型不支持文本、工具或流式输出，实际账号可用性以连接测试为准。模型目录不支持 `/models` 时仍可手填。Ollama 需用户自行安装和启动，真正离线与否取决于所选模型。不会自动安装、购买、切换到其他服务商或读取已有 Key 明文。

## 官方接入文档（2026-12-30 核查）

- DeepSeek: https://api-docs.deepseek.com/
- 百炼: https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope
- 硅基流动: https://docs.siliconflow.cn/docs/userguide/quickstart
- 智谱: https://docs.bigmodel.cn/cn/best-practice/case/ai-search-engine
- Kimi: https://platform.kimi.com/docs/get-api-key
- 火山方舟: https://docs.volcengine.com/docs/ark/compatible-with-openai-sdk?lang=zh
- OpenAI: https://platform.openai.com/docs/api-reference/chat/create
- OpenRouter: https://openrouter.ai/docs/quickstart
- Claude: https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk
- Gemini: https://aistudio.google.com/docs/openai
- Ollama: https://docs.ollama.com/api/openai-models

## 设计边界与验证

迁移原单服务商配置时保留原地址、模型、启用状态及加密 Key，不自动发送或改为新模型。不允许 HTTP 非本机、URL 内嵌凭据、查询或片段，API 请求拒绝重定向。API Key 不返回界面或写入笔记。旧对话记录保持兼容；跨服务商继续对话必须明确确认，并在请求发出前核对实际服务商与地址。笔记库背景默认关闭，新服务商切换时关闭自动背景。已启用的记忆档案和主动引用可用于对话。

测试由模拟服务端和隔离 Windows Electron 完成，覆盖密钥迁移、独立加密、模型过滤、测试不误报、切换、清除、兼容请求参数、本机无 Key、跨服务商对话确认、实际界面。真实付费服务未调用，用户须自行在设置输入对应账户密钥后验证。
## ChatGPT 套餐授权（Sign in with ChatGPT）

Fomo 本地开源版可以通过 [官方授权](https://developers.openai.com/siwc/quickstart) 使用符合条件的 ChatGPT 套餐额度。选择 **ChatGPT（套餐授权）**，点击 Continue with ChatGPT，在系统浏览器登录并单独授予套餐使用权限。授权后获取账户实际模型、测试并保存启用。无需 API Key 或填写 API 地址；OpenAI（API Key）仍是单独计费的另一方式。额度共享，受账户、地区、工作区和模型限制；可在 [ChatGPT 用量设置](https://chatgpt.com/settings/usage) 管理。不同账户的 OAuth 凭证由系统加密存储，退出会尝试撤销刷新令牌。不读取 ChatGPT 历史或 Codex 存量凭证，不使用私有后端。仅调用公开 Responses 接口，store=false，流式完成。当前此接入的笔记库检索采用本地关键词和已选范围，而非多轮工具调用。官方预览路由的限制见 [说明](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)。
