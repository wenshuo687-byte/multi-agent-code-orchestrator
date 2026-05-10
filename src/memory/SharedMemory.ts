// ============================================================
// 共享记忆系统 - 多智能体知识积累与上下文管理
// Shared Memory System - Multi-Agent Knowledge Accumulation
// ============================================================

import type { AgentMessage, ArchitectureDecision, ReviewFinding, TokenUsage } from '../types/index.js';

/**
 * 共享记忆存储
 * 为所有智能体提供统一的知识视图，支持：
 * 1. 消息历史检索 - 构建长链推理上下文
 * 2. 决策记录查询 - 避免重复讨论
 * 3. 发现追踪 - 确保问题不遗漏
 */
export class SharedMemory {
  private messages: AgentMessage[] = [];
  private decisions: Map<string, ArchitectureDecision> = new Map();
  private findings: ReviewFinding[] = [];
  private tokenUsage: TokenUsage = {
    total: 0,
    byAgent: {} as Record<string, number>,
    cached: 0,
    cacheHitRate: 0,
  };

  /** 添加消息并建立推理链引用 */
  addMessage(msg: AgentMessage): void {
    this.messages.push(msg);
  }

  /** 获取某轮推理的完整上下文链 */
  getReasoningChain(round: number): AgentMessage[] {
    return this.messages.filter(m => {
      // 获取所有引用链中涉及该轮次的消息
      return this.traceChain(m.id).some(refId => {
        const ref = this.messages.find(x => x.id === refId);
        return ref !== undefined;
      });
    });
  }

  /** 递归追踪引用链，构建完整推理路径 */
  private traceChain(messageId: string, visited: Set<string> = new Set()): string[] {
    if (visited.has(messageId)) return [];
    visited.add(messageId);

    const msg = this.messages.find(m => m.id === messageId);
    if (!msg) return [messageId];

    const chain = [messageId];
    for (const refId of msg.references) {
      chain.push(...this.traceChain(refId, visited));
    }
    return chain;
  }

  /** 记录架构决策 */
  recordDecision(decision: ArchitectureDecision): void {
    this.decisions.set(decision.id, decision);
  }

  /** 查询相关决策 */
  queryDecisions(pattern?: string): ArchitectureDecision[] {
    const all = Array.from(this.decisions.values());
    if (!pattern) return all;
    return all.filter(d =>
      d.pattern.toLowerCase().includes(pattern.toLowerCase()) ||
      d.rationale.toLowerCase().includes(pattern.toLowerCase())
    );
  }

  /** 添加审查发现并去重 */
  addFinding(finding: ReviewFinding): boolean {
    const isDuplicate = this.findings.some(
      f => f.file === finding.file &&
           f.line === finding.line &&
           f.category === finding.category
    );
    if (!isDuplicate) {
      this.findings.push(finding);
      return true;
    }
    return false;
  }

  /** 按严重程度获取发现 */
  getFindingsBySeverity(): Record<string, ReviewFinding[]> {
    const grouped: Record<string, ReviewFinding[]> = {};
    for (const f of this.findings) {
      (grouped[f.severity] ??= []).push(f);
    }
    return grouped;
  }

  /** 统计Token使用 */
  recordTokenUsage(agent: string, tokens: number, cached: boolean): void {
    this.tokenUsage.total += tokens;
    this.tokenUsage.byAgent[agent] = (this.tokenUsage.byAgent[agent] || 0) + tokens;
    if (cached) this.tokenUsage.cached += tokens;
    this.tokenUsage.cacheHitRate = this.tokenUsage.total > 0
      ? this.tokenUsage.cached / this.tokenUsage.total
      : 0;
  }

  /** 生成记忆摘要供智能体使用 */
  summarize(): string {
    const criticalFindings = this.findings.filter(f => f.severity === 'critical');
    const debatePoints = this.messages
      .filter(m => m.type === 'question' || m.type === 'decision')
      .slice(-5);

    return [
      `## 共享记忆摘要`,
      `- 消息总数: ${this.messages.length}`,
      `- 架构决策: ${this.decisions.size} 条`,
      `- 审查发现: ${this.findings.length} 条（严重: ${criticalFindings.length}）`,
      `- Token使用: ${this.tokenUsage.total}（缓存命中: ${(this.tokenUsage.cacheHitRate * 100).toFixed(1)}%）`,
      debatePoints.length > 0 ? `\n### 最近争议点\n${debatePoints.map(m => `- [${m.from}] ${m.content.slice(0, 100)}`).join('\n')}` : '',
    ].join('\n');
  }

  getAllMessages(): AgentMessage[] { return [...this.messages]; }
  getAllFindings(): ReviewFinding[] { return [...this.findings]; }
  getAllDecisions(): ArchitectureDecision[] { return Array.from(this.decisions.values()); }
  getTokenUsage(): TokenUsage { return { ...this.tokenUsage, byAgent: { ...this.tokenUsage.byAgent } }; }
}
