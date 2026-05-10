// ============================================================
// 上下文管理器 - 智能体上下文窗口优化
// Context Manager - Agent Context Window Optimization
// ============================================================

import type { AgentMessage, AgentRole, WorkflowConfig } from '../types/index.js';
import { SharedMemory } from './SharedMemory.js';

interface ContextSlice {
  messages: AgentMessage[];
  summary: string;
  priority: 'high' | 'medium' | 'low';
}

/**
 * 上下文管理器
 * 核心痛点解决：
 * - 多轮推理导致上下文膨胀，超过LLM窗口限制
 * - 智能体间信息不对称，导致决策不一致
 * - 历史信息检索效率低，影响推理速度
 *
 * 方案：
 * - 自适应上下文切片：根据推理深度动态调整上下文范围
 * - 优先级分层：关键决策全量保留，细节按需检索
 * - 增量摘要：长链推理自动压缩中间步骤
 */
export class ContextManager {
  private memory: SharedMemory;

  constructor(memory: SharedMemory) {
    this.memory = memory;
  }

  /**
   * 为指定智能体构建上下文窗口
   * 根据推理深度自动调整：
   * - shallow: 仅当前轮次消息
   * - medium: 当前轮次 + 关联引用链
   * - deep: 完整对话历史 + 所有决策
   * - exhaustive: 全部数据 + 历史项目知识
   */
  buildContext(role: AgentRole, currentRound: number, depth: WorkflowConfig['reasoningDepth']): AgentMessage[] {
    const allMessages = this.memory.getAllMessages();

    switch (depth) {
      case 'shallow':
        // 仅当前轮次
        return allMessages.filter(m => {
          const roundMsgs = allMessages.filter(x => x.timestamp > Date.now() - 60000);
          return roundMsgs.some(x => x.id === m.id);
        }).slice(-20);

      case 'medium':
        // 当前轮次 + 2轮历史
        return allMessages.slice(-50);

      case 'deep':
        // 完整推理链 + 决策上下文
        const chainMsgs = this.memory.getReasoningChain(currentRound);
        const decisionMsgs = allMessages.filter(m => m.type === 'decision');
        return [...chainMsgs, ...decisionMsgs];

      case 'exhaustive':
        // 全部可用上下文
        return allMessages;

      default:
        return allMessages.slice(-30);
    }
  }

  /**
   * 上下文切片 - 将长上下文按优先级分层
   * 用于提示缓存策略：高频不变的放入缓存，动态变化的实时传入
   */
  sliceContext(messages: AgentMessage[]): ContextSlice[] {
    const slices: ContextSlice[] = [];

    // 高优先级：决策消息
    const decisions = messages.filter(m => m.type === 'decision');
    if (decisions.length > 0) {
      slices.push({
        messages: decisions,
        summary: `包含 ${decisions.length} 条架构决策`,
        priority: 'high',
      });
    }

    // 中优先级：审查发现
    const reviews = messages.filter(m => m.type === 'review');
    if (reviews.length > 0) {
      slices.push({
        messages: reviews,
        summary: `包含 ${reviews.length} 条审查意见`,
        priority: 'medium',
      });
    }

    // 低优先级：过程性消息
    const process = messages.filter(m => m.type === 'proposal' || m.type === 'question');
    if (process.length > 0) {
      slices.push({
        messages: process,
        summary: `包含 ${process.length} 条过程消息`,
        priority: 'low',
      });
    }

    return slices;
  }

  /**
   * 生成长链推理的增量摘要
   * 将多轮推理压缩为结构化摘要，保留关键逻辑链
   */
  generateChainSummary(rounds: number[]): string {
    const allMsgs = this.memory.getAllMessages();
    const roundMsgs = allMsgs.filter(m => {
      return rounds.some(r => m.content.includes(`[Round ${r}]`));
    });

    const proposals = roundMsgs.filter(m => m.type === 'proposal');
    const conflicts = roundMsgs.filter(m => m.type === 'question');
    const resolutions = roundMsgs.filter(m => m.type === 'decision');

    return [
      `## 推理链摘要（${rounds.length} 轮）`,
      '',
      '### 提案演进',
      ...proposals.map((p, i) => `${i + 1}. [${p.from}] ${p.content.slice(0, 200)}`),
      '',
      '### 冲突与质疑',
      conflicts.length > 0
        ? conflicts.map(c => `- [${c.from}] ${c.content.slice(0, 150)}`).join('\n')
        : '（本轮无争议）',
      '',
      '### 最终决议',
      resolutions.map(r => `- ${r.content.slice(0, 200)}`).join('\n'),
    ].join('\n');
  }
}
