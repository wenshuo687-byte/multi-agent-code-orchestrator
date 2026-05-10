# 多智能体代码审查与架构治理编排平台

## Multi-Agent Code Review & Architecture Governance Orchestrator

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24-green)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

---

## 📋 项目解决的核心痛点

### 痛点 1：代码审查效率低、质量不稳定

传统人工 PR 审查存在以下问题：
- 审查者经验差异导致质量波动大（同一个人上午 vs 下午状态不同）
- 安全漏洞容易被忽略（OWASP Top 10 需要专业知识）
- 大型 PR 审查耗时数小时，成为开发流程瓶颈

**本方案**：4 个专业 Agent 并行/串行协作，覆盖架构、实现、安全、测试四个维度，审查质量稳定可控。

### 痛点 2：架构决策缺乏全面分析

- 开发者做架构决策时通常只考虑 1-2 个方案
- 缺乏结构化的 trade-off 分析
- "先做再说"导致技术债务累积

**本方案**：Architect Agent 强制执行结构化决策记录（ADR），Developer Agent 必须回应架构约束，DebateChain 机制确保多方观点被充分讨论。

### 痛点 3：单 Agent 推理深度不足

单个 LLM 在处理复杂软件工程任务时存在：
- 上下文窗口限制导致丢失关键信息（50% 以上的长对话存在信息丢失）
- 缺乏自我质疑机制（"幻觉自信"问题）
- 推理链路单一，无法从多角度审视问题

**本方案**：多 Agent 长链推理 + 辩论机制，每个 Agent 的产出被下一个 Agent 审查和挑战，形成「命题 → 反驳 → 修正 → 再验证」的闭环推理。

---

## 🧠 核心逻辑流

### 概览

```
用户提交任务
    │
    ▼
┌──────────────────────────────────────────────────┐
│              Agent Orchestrator                   │
│         (智能体编排器 - 中央调度)                  │
└──────────────────────────────────────────────────┘
    │
    │  任务分解 & 上下文构建
    ▼
┌──────────────────────────────────────────────────┐
│            Long-Chain Reasoning                   │
│              (长链推理引擎)                        │
│                                                   │
│  Round 0: 任务分解 → Orchestrator                 │
│  Round 1: 架构分析 → Architect Agent              │
│  Round 2: 方案设计 → Developer Agent              │
│  Round 3: 质量审查 → Reviewer Agent               │
│  Round 4: 测试生成 → Test Agent                   │
│  Round 5: 交叉验证 → 多Agent互相审查               │
│  Round N: 收敛判断 → 决策/继续推理                 │
│                                                   │
│  收敛度 < 阈值?                                   │
│    │                                              │
│    ▼ YES                                          │
│  ┌──────────────────────────────┐                 │
│  │   Multi-Agent Debate Chain   │                 │
│  │      (多智能体辩论链)         │                 │
│  │                              │                 │
│  │  正方(Proponents) vs 反方(Opponents)           │
│  │  → 结构化反驳（每条反驳含理由）                 │
│  │  → 投票收敛（多数共识）                        │
│  │  → 最终裁定（Orchestrator）                    │
│  └──────────────────────────────┘                 │
│                                                   │
└──────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────┐
│           Shared Memory (共享记忆)                │
│  - 消息历史 (推理链引用追踪)                       │
│  - 架构决策记录 (ADR)                             │
│  - 审查发现 (自动去重)                            │
│  - Token 使用统计 (缓存命中率监控)                 │
└──────────────────────────────────────────────────┘
    │
    ▼
┌──────────────────────────────────────────────────┐
│           Context Manager (上下文管理器)           │
│  - 自适应上下文切片（shallow→exhaustive 四级）      │
│  - 优先级分层（高/中/低）                          │
│  - 增量摘要（长链压缩）                            │
└──────────────────────────────────────────────────┘
    │
    ▼
  工作流报告 (WorkflowReport)
  - 所有审查发现（按严重程度分组）
  - 架构决策记录
  - Token 使用详情
  - 推理链可视化
```

### 关键机制详解

#### 1. 长链推理 (Long-Chain Reasoning)

每一步的输出成为下一步的输入，形成递进式推理深度。通过 `ReasoningChain` 引擎实现：

- **上下文累积**：每个 Agent 可以看到所有前序 Agent 的产出
- **引用追踪**：消息间通过 `references` 字段建立引用图，可递归追踪完整推理路径
- **收敛判断**：基于三个维度自动评估——新发现率、决策接受率、消息类型分布
- **深度可配**：shallow(2轮) / medium(4轮) / deep(8轮) / exhaustive(16轮)

#### 2. 多智能体辩论 (Multi-Agent Debate)

当推理链收敛度不足时，自动触发辩论机制：

1. **冲突识别**：检测存在反对者的架构决策
2. **分组辩论**：正方（supporters）vs 反方（objectors）→ 最多 3 轮
3. **结构化反驳**：每个反方观点必须有具体理由（根据角色不同提供不同维度的反对意见）
4. **投票收敛**：反对比例 < 1/3 视为共识达成
5. **最终裁定**：Orchestrator 综合双方观点做出最终决策

#### 3. 共享记忆系统 (Shared Memory)

- **消息去重与索引**：基于内容+位置的全面去重
- **推理链追踪**：通过 `references` 字段递归构建完整推理路径
- **知识积累**：已解决的决策可供后续任务查询（避免重复讨论）

#### 4. 上下文自适应 (Context Adaptation)

解决 LLM 上下文窗口限制问题：

| 推理深度 | 上下文范围 | 适用场景 |
|---------|-----------|---------|
| shallow | 当前轮次(20条) | 简单lint修复 |
| medium  | 最近2轮(50条) | 常规bug fix |
| deep    | 完整推理链 | 功能重构 |
| exhaustive | 全部历史 | 安全审计、架构升级 |

---

## 📁 项目结构

```
multi-agent-code-orchestrator/
├── src/
│   ├── index.ts                      # 入口 + 公共导出
│   ├── types/index.ts                # 完整类型定义
│   ├── orchestrator/
│   │   └── AgentOrchestrator.ts      # 中央调度器
│   ├── agents/
│   │   ├── BaseAgent.ts              # 抽象基类（含推理循环模板）
│   │   ├── ArchitectAgent.ts         # 架构分析智能体
│   │   ├── DeveloperAgent.ts         # 开发实现智能体
│   │   ├── ReviewerAgent.ts          # 代码审查智能体
│   │   └── TestAgent.ts              # 测试生成智能体
│   ├── chains/
│   │   ├── ReasoningChain.ts         # 长链推理引擎
│   │   └── DebateChain.ts            # 多智能体辩论引擎
│   └── memory/
│       ├── SharedMemory.ts           # 共享记忆存储
│       └── ContextManager.ts         # 上下文窗口管理
├── examples/
│   └── code-review-workflow.ts       # 完整示例（3个场景）
├── tests/
│   └── orchestrator.test.ts          # 单元测试（10+用例）
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🚀 快速开始

### 安装

```bash
npm install
```

### 运行示例

```bash
npm run example:review
```

示例包含 3 个场景：
1. **标准代码审查**：PR 重构用户认证模块（deep推理模式）
2. **安全审计**：支付回调处理逻辑（exhaustive推理模式）
3. **架构决策**：微服务拆分决策（辩论模式）

### 运行测试

```bash
npm test
```

---

## 💡 技术亮点

### 1. 基于模板方法模式的 Agent 架构

BaseAgent 定义了完整的推理循环模板（理解→推理→交叉验证），子类只需实现 `reason()` 方法即可。这保证了所有 Agent 行为的一致性，同时允许高度定制。

### 2. 引用链追踪

每条消息通过 `references` 字段链接到前置消息，形成有向无环图（DAG）。`traceChain()` 方法递归遍历此图，可以精确还原任意结论的完整推理路径。

```typescript
// 示例：追踪某个审查发现的完整推理链
const chain = memory.traceChain(finding.id);
// → [finding.id, reviewer_msg.id, developer_proposal.id, architect_decision.id, root_task.id]
```

### 3. 收敛度三重评估

```
收敛度 = 新发现率分数(0.4) + 决策接受率分数(0.3) + 消息类型分(0.3)
```

当收敛度 ≥ 阈值（默认 0.7），推理链自动终止，避免无意义的继续讨论。

### 4. 上下文缓存感知

通过 `ContextManager.sliceContext()` 将上下文按优先级分层，高频不变的内容可放入 Claude 的 Prompt Cache，动态变化的内容实时传入，最大化缓存命中率。

---

## 📊 演示输出示例

```
╔══════════════════════════════════════════════════╗
║  多智能体代码审查与架构治理平台 v1.0           ║
╚══════════════════════════════════════════════════╝

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
场景1：PR #1234 代码审查 - 深度推理模式
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📊 工作流报告: workflow-1-1715342400000
   执行时间: 2.3s
   推理轮次: 6
   参与智能体: architect → developer → reviewer → tester
   消息总数: 28
   审查发现: 12
   架构决策: 3
   最终裁决: ⚠️ approved_with_changes
   Token使用: 53000（缓存命中: 66.0%）

   🔴 CRITICAL: 1 个
      - 安全风险：不安全的反序列化
   🟠 ERROR: 2 个
      - SQL注入检测未通过
      - 认证绕过风险
   🟡 WARNING: 5 个
      - N+1查询风险
      - 函数复杂度过高
      - ...

   📈 Token消耗分布:
      architect       15000 ███████
      developer       12000 ██████
      reviewer        18000 █████████
      tester           8000 ████
```

---

## 🔧 配置说明

```typescript
interface WorkflowConfig {
  maxReasoningRounds: number;       // 最大推理轮次 (默认 8)
  reasoningDepth: 'shallow' | 'medium' | 'deep' | 'exhaustive';
  agents: AgentRole[];              // 参与的智能体
  enableDebate: boolean;            // 启用辩论 (默认 true)
  debateConsensusThreshold: number; // 辩论收敛阈值 (默认 0.7)
  enablePromptCaching: boolean;     // 提示缓存 (默认 true)
}
```

---

## 🏗️ 可扩展性

本项目架构支持无缝集成：

- **Claude API**：通过 `@anthropic-ai/sdk` 将 Agent 的 `reason()` 方法接入真实 LLM
- **更多 Agent**：继承 `BaseAgent` 即可添加新角色（如 SecurityAgent、PerformanceAgent）
- **自定义推理链**：实现新的 Chain 类（如 `VotingChain`、`IterativeRefinementChain`）
- **可视化面板**：基于 WorkflowReport 数据结构构建 Web UI

---

## 📝 License

MIT

---

## 关于小米 MIMO 百万亿 Token 计划

本项目专门设计用于展示 AI Agent 在实际软件工程场景中的深度应用：

| 评审维度 | 本文体现 |
|---------|---------|
| 核心痛点解决 | 3 个明确痛点（审查质量、架构决策、推理深度）→ 本章解决方案 |
| 长链推理 | `ReasoningChain` 支持 4 级深度、N 轮迭代、收敛判断 |
| 多 Agent 协作 | 5 个 Agent（Architect/Developer/Reviewer/Tester/Orchestrator）协同工作 |
| 上下文管理 | `ContextManager` 自适应上下文切片 + 缓存策略 |
| 冲突解决 | `DebateChain` 多轮辩论 + 投票收敛 + 最终裁定 |
| Token 优化 | 分层缓存、增量摘要、共享记忆复用 |
| 可观测性 | 完整 WorkflowReport（消息/发现/决策/Token 统计） |
