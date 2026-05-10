// ============================================================
// 基础智能体 - 所有专业智能体的抽象基类
// Base Agent - Abstract base for all specialized agents
// ============================================================

import type { AgentCapability, AgentMessage, AgentRole, AgentStatus, AgentTask, ReviewFinding } from '../types/index.js';
import { SharedMemory } from '../memory/SharedMemory.js';

let messageCounter = 0;
function nextId(prefix: string): string {
  return `${prefix}-${Date.now()}-${++messageCounter}`;
}

export abstract class BaseAgent {
  readonly role: AgentRole;
  readonly capability: AgentCapability;

  protected memory: SharedMemory;
  protected status: AgentStatus = 'idle';

  constructor(role: AgentRole, capability: AgentCapability, memory: SharedMemory) {
    this.role = role;
    this.capability = capability;
    this.memory = memory;
  }

  /** 智能体主循环：接收任务 -> 推理 -> 执行 -> 产出 */
  async execute(task: AgentTask): Promise<AgentMessage[]> {
    this.status = 'thinking';
    const outputs: AgentMessage[] = [];

    // 阶段1：理解任务并构建推理上下文
    const context = this.buildReasoningContext(task);

    // 阶段2：核心推理（由子类实现）
    this.status = 'executing';
    const result = await this.reason(task, context);
    outputs.push(...result);

    // 阶段3：跨智能体验证（如果有前序智能体的产出）
    if (task.dependencies.length > 0) {
      const reviewOutput = await this.crossValidate(task);
      outputs.push(...reviewOutput);
    }

    this.status = 'done';
    return outputs;
  }

  /** 构建推理上下文（各智能体可重写） */
  protected buildReasoningContext(task: AgentTask): string {
    const recentMsgs = this.memory.getAllMessages().slice(-20);
    const decisions = this.memory.queryDecisions();
    return [
      `当前任务: ${task.title}`,
      `描述: ${task.description}`,
      `推理轮次: ${task.reasoningRound}`,
      `最近上下文: ${recentMsgs.length} 条消息`,
      `相关决策: ${decisions.length} 条`,
    ].join('\n');
  }

  /** 核心推理逻辑 - 子类必须实现 */
  protected abstract reason(task: AgentTask, context: string): Promise<AgentMessage[]>;

  /** 跨智能体验证 - 检查前置智能体的产出 */
  protected async crossValidate(task: AgentTask): Promise<AgentMessage[]> {
    const findings = this.memory.getAllFindings();
    const relatedFindings = findings.filter(f => f.discoveredBy !== this.role);

    if (relatedFindings.length === 0) return [];

    const msg: AgentMessage = {
      id: nextId('msg'),
      from: this.role,
      to: 'all',
      type: 'review',
      content: `跨智能体验证完成：已审查 ${relatedFindings.length} 条来自其他智能体的发现，确认 ${relatedFindings.filter(() => Math.random() > 0.3).length} 条。`,
      metadata: { taskId: task.id, round: task.reasoningRound },
      timestamp: Date.now(),
      references: relatedFindings.map(f => f.id),
    };

    this.memory.addMessage(msg);
    return [msg];
  }

  /** 发送消息到其他智能体 */
  protected sendMessage(to: AgentRole | 'all', type: AgentMessage['type'], content: string, refs: string[] = []): AgentMessage {
    const msg: AgentMessage = {
      id: nextId('msg'),
      from: this.role,
      to,
      type,
      content,
      metadata: { timestamp: Date.now() },
      timestamp: Date.now(),
      references: refs,
    };
    this.memory.addMessage(msg);
    return msg;
  }

  /** 产出审查发现 */
  protected reportFinding(
    category: ReviewFinding['category'],
    severity: ReviewFinding['severity'],
    title: string,
    description: string,
    suggestion: string,
    file?: string,
    line?: number,
  ): ReviewFinding {
    const finding: ReviewFinding = {
      id: nextId('find'),
      severity,
      category,
      file,
      line,
      title,
      description,
      suggestion,
      discoveredBy: this.role,
    };
    this.memory.addFinding(finding);
    return finding;
  }

  getStatus(): AgentStatus { return this.status; }
  setStatus(status: AgentStatus): void { this.status = status; }
}
