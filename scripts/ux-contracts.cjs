'use strict';
// Executable mapping of the sole UI/UX standard. Evidence tests are not a claim of full UX acceptance.
const contracts=[
  {
    "id": "UX01",
    "label": "意图与低摩擦",
    "checks": [
      "test:workspace",
      "test:compose-windows",
      "test:writing-navigation",
      "test:discovery"
    ],
    "extra": [
      "test-ai-empty-states"
    ],
    "observe": [
      "真实可见入口、快速记录立即聚焦",
      "核心动作步数、结果与退出位置",
      "空态可操作、常用功能无需配置"
    ]
  },
  {
    "id": "UX02",
    "label": "自解释与一致性",
    "checks": [
      "test:sidebar",
      "test:ux-polish",
      "test:writing-parity",
      "test:icons"
    ],
    "extra": [
      "test-agent-interaction-frames",
      "test-ai-settings-frames"
    ],
    "observe": [
      "四窗口相同功能同一名称/结果",
      "同类入口与快捷键一致",
      "清晰主动作、禁用原因和空态"
    ]
  },
  {
    "id": "UX03",
    "label": "感知响应与流畅",
    "checks": [
      "test:ux-latency",
      "test:motion-lightbox",
      "test:ux-polish"
    ],
    "extra": [
      "test-model-picker",
      "test-ai-local-related",
      "test-ai-docked-panels",
      "test-ai-entry-latency"
    ],
    "observe": [
      "实际事件到可见反馈首次/热路径P95",
      "长操作可见加载/取消且不阻塞",
      "连续点击/缩放/主题状态可中断"
    ]
  },
  {
    "id": "UX04",
    "label": "状态机与异步竞态",
    "checks": [
      "test:agent-chat",
      "test:ai-regression",
      "test:feedback",
      "test:settings"
    ],
    "extra": [
      "test-model-picker",
      "test-settings-autosave",
      "test-ai-task-failure-frames",
      "test-agent-stream-integrity"
    ],
    "observe": [
      "重复提交只执行一次",
      "旧响应不覆盖新状态",
      "取消、超时、失败、恢复和真实结果一致"
    ]
  },
  {
    "id": "UX05",
    "label": "原文草稿与可逆性",
    "checks": [
      "test:editor",
      "test:note-recovery",
      "test:manual-writing",
      "test:writing-continuity",
      "test:writing-lifecycle"
    ],
    "extra": [
      "test-ai-settings-draft-guards",
      "test-ai-chat-drafts"
    ],
    "observe": [
      "保存失败保留原文/输入",
      "切换、关闭及重启恢复",
      "撤销/并发冲突/风险确认"
    ]
  },
  {
    "id": "UX06",
    "label": "输入、键盘和焦点",
    "checks": [
      "test:dialogs",
      "test:writing-shortcuts",
      "test:detail-relations",
      "test:compose-editor"
    ],
    "extra": [
      "test-agent-interaction-frames",
      "test-titlebar-modal"
    ],
    "observe": [
      "Tab/方向键/Escape 层级与恢复",
      "真实输入和中文IME，快捷键不会误提交",
      "拖放、编辑及焦点转移"
    ]
  },
  {
    "id": "UX07",
    "label": "导航上下文与响应式",
    "checks": [
      "test:reference-navigation",
      "test:detail-relations",
      "test:writing-navigation",
      "test:visual-system"
    ],
    "extra": [
      "test-model-picker",
      "test-ai-docked-panels",
      "test-agent-dock-frames",
      "test-agent-window",
      "test-agent-search-handoff",
      "test-ai-global-zoom"
    ],
    "observe": [
      "详情/来源/报告返回保留滚动、过滤、草稿",
      "停靠、独立窗、缩放恢复",
      "原工作区不中断且常用控制可达"
    ]
  },
  {
    "id": "UX08",
    "label": "反馈、失败与恢复",
    "checks": [
      "test:feedback",
      "test:dialogs",
      "test:agent-chat",
      "test:writing-ai"
    ],
    "extra": [
      "test-ai-task-failure-frames",
      "test-ai-settings-draft-guards"
    ],
    "observe": [
      "失败原因和安全的下一步",
      "取消/重试不会重复写入或计费",
      "普通成功低干扰、风险确认与撤销"
    ]
  },
  {
    "id": "UX09",
    "label": "AI 原生信任与交付",
    "checks": [
      "test:ai-regression",
      "test:ai-providers",
      "test:chatgpt-auth",
      "test:writing-ai",
      "test:discovery-ai"
    ],
    "extra": [
      "test-model-picker",
      "test-ai-insight-frames",
      "test-ai-insight-coverage",
      "test-agent-history-evidence",
      "test-ai-task-backup",
      "test-ai-vision"
    ],
    "observe": [
      "实际来源、真实模型/等级、授权与请求一致",
      "引用可追溯、生成可中断和预览",
      "结果可编辑/保存且原文不被覆盖"
    ]
  },
  {
    "id": "UX10",
    "label": "多条件一致与无障碍",
    "checks": [
      "test:ux-polish",
      "test:visual-system",
      "test:accent-theme",
      "test:tonal-surfaces"
    ],
    "extra": [
      "test-agent-interaction-frames",
      "test-ai-surface-matrix",
      "test-ai-settings-frames"
    ],
    "observe": [
      "真实浅深和125/150%缩放、窗口适配",
      "可辨焦点、对比、名称、减弱动效",
      "长内容/多附件及输入方式不改变行为"
    ]
  }
];
function releaseContractReport(results){const status=new Map(results.map(row=>[row.check,row.passed]));return contracts.map(c=>({id:c.id,label:c.label,automated:c.checks.every(x=>status.get(x)===true),missing:c.checks.filter(x=>!status.has(x)),failed:c.checks.filter(x=>status.get(x)===false),remainingEvidence:c.observe,additionalChecks:c.extra}));}
module.exports={contracts,releaseContractReport};

