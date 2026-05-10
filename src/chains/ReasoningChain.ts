// ============================================================
// 长链推理引擎 - 多轮迭代式深度推理
// Long-Chain Reasoning Engine - Multi-Round Iterative Deep Reasoning
// ============================================================

import type { AgentMessage, AgentRole, AgentTask, WorkflowConfig, AgentStatus } from '../types/index.js';
import { SharedMemory } from '../memory/SharedMemory.js';

interface ReasoningStep {
  round: number;
  agent: AgentRole;
  action: string;
  input: AgentMessage[];
  output: AgentMessage[];
  status: AgentStatus;
  /** 该步骤消耗的"思考时间"（模拟） */
  thinkingTimeMs: number;
}

/**
 * 长链推理引擎
 *
 * 核心逻辑流：
 * ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
 * │  问题分解    │ ──▶ │  深度推理    │ ──▶ │  收敛判断    │
 * │ (Round 0)   │     │ (Rounds 1-N)│     │ (Round N+1) │
 * └─────────────┘     └─────────────┘     └─────────────┘
 *                            │                    │
 *                    未收敛 ──┘           收敛 ──▶ 输出
 *
 * 每一步的输出成为下一步的输入，形成推理深度链。
 * 各智能体在不同轮次被激活，基于前序推理结果深化分析。
 */
export class ReasoningChain {
  private steps: ReasoningStep[] = [];
  private memory: SharedMemory;
  private config: WorkflowConfig;
  private convergenceScore = 0;

  constructor(memory: SharedMemory, config: WorkflowConfig) {
    this.memory = memory;
    this.config = config;
  }

  /**
   * 执行完整推理链
   *
   * @param task - 根任务
   * @param agents - 参与推理的智能体角色列表
   * @returns 推理步骤记录
   */
  async execute(
    task: AgentTask,
    agentExecutor: (round: number, role: AgentRole, task: AgentTask) => Promise<AgentMessage[]>,
  ): Promise<ReasoningStep[]> {
    const maxRounds = this.getMaxRounds();
    this.steps = [];
    this.convergenceScore = 0;

    // Round 0: 任务分解与上下文构建
    this.steps.push(await this.decomposeStep(task));

    // Rounds 1..N: 多智能体轮转推理
    for (let round = 1; round <= maxRounds; round++) {
      // 选择当前轮次的智能体（按角色轮转）
      const activeAgent = this.selectAgent(round);
      task = { ...task, reasoningRound: round, status: 'in_progress' };

      // 构建本轮上下文（包含前序所有步骤的输出）
      const stepInput = this.buildStepInput(round);

      // 执行智能体推理
      const output = await agentExecutor(round, activeAgent, task);

      const step: ReasoningStep = {
        round,
        agent: activeAgent,
        action: `深度推理轮次 ${round}/${maxRounds}`,
        input: stepInput,
        output,
        status: 'done',
        thinkingTimeMs: 100 + round * 50, // 模拟递进式思考时间
      };
      this.steps.push(step);

      // 检查收敛
      this.convergenceScore = this.evaluateConvergence();
      if (this.convergenceScore >= this.config.debateConsensusThreshold) {
        break;
      }

      // 如果启用辩论且未收敛，触发辩论链
      if (this.config.enableDebate && round >= 3 && this.convergenceScore < 0.6) {
        break; // 交由DebateChain处理
      }
    }

    return this.steps;
  }

  /** 任务分解步骤（推理链起点） */
  private async decomposeStep(task: AgentTask): Promise<ReasoningStep> {
    const decomposeMsg: AgentMessage = {
      id: `decompose-${Date.now()}`,
      from: 'orchestrator',
      to: 'all',
      type: 'proposal',
      content: `[任务分解] 将 "${task.title}" 拆分为以下维度：\n` +
        `1. 架构影响分析 → Architect\n` +
        `2. 实现方案设计 → Developer\n` +
        `3. 质量安全审查 → Reviewer\n` +
        `4. 测试用例生成 → Tester`,
      metadata: { taskId: task.id },
      timestamp: Date.now(),
      references: [],
    };
    this.memory.addMessage(decomposeMsg);

    return {
      round: 0,
      agent: 'orchestrator',
      action: '任务分解与智能体分配',
      input: [],
      output: [decomposeMsg],
      status: 'done',
      thinkingTimeMs: 50,
    };
  }

  /** 选择当前轮次的智能体（按角色轮转 + 优先级） */
  private selectAgent(round: number): AgentRole {
    const agents = this.config.agents;
    // 第1轮：Architect（建立约束）
    // 第2轮：Developer（设计方案）
    // 第3轮：Reviewer（审查反馈）
    // 第4轮：Tester（测试验证）
    // 第5轮+：循环或辩论
    const sequence: AgentRole[] = ['architect', 'developer', 'reviewer', 'tester'];
    const index = (round - 1) % sequence.length;
    return agents.includes(sequence[index]) ? sequence[index] : agents[0];
  }

  /** 构建当前轮的输入上下文 */
  private buildStepInput(round: number): AgentMessage[] {
    // 收集所有前序步骤的输出
    const prevSteps = this.steps.filter(s => s.round < round);
    const messages: AgentMessage[] = [];
    for (const step of prevSteps) {
      messages.push(...step.output);
    }
    return messages;
  }

  /** 评估推理收敛度（0-1） */
  private evaluateConvergence(): number {
    const allMsgs = this.memory.getAllMessages();

    // 指标1：最近3轮是否没有新的critical发现
    const recentFindings = this.memory.getAllFindings()
      .filter(f => f.severity === 'critical');
    const newCriticalFindings = recentFindings.filter(
      f => allMsgs.slice(-10).some(m => m.references.includes(f.id))
    ).length;
    const findingScore = newCriticalFindings === 0 ? 0.4 : 0;

    // 指标2：决策接受率
    const decisions = this.memory.getAllDecisions();
    const acceptedRate = decisions.length > 0
      ? decisions.filter(d => d.status === 'accepted').length / decisions.length
      : 0.5;
    const decisionScore = acceptedRate * 0.3;

    // 指标3：消息类型分布（如果decision类型占主导，说明趋于收敛）
    const recentTypes = allMsgs.slice(-20).map(m => m.type);
    const decisionRatio = recentTypes.filter(t => t === 'decision').length / recentTypes.length;
    const typeScore = decisionRatio * 0.3;

    return Math.min(1, findingScore + decisionScore + typeScore);
  }

  /** 获取推理深度对应的最大轮次 */
  private getMaxRounds(): number {
    switch (this.config.reasoningDepth) {
      case 'shallow': return 2;
      case 'medium': return 4;
      case 'deep': return 8;
      case 'exhaustive': return 16;
      default: return 4;
    }
  }

  getSteps(): ReasoningStep[] { return [...this.steps]; }
  getConvergenceScore(): number { return this.convergenceScore; }
}
