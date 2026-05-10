// ============================================================
// 多智能体辩论链 - 冲突检测与共识达成
// Multi-Agent Debate Chain - Conflict Detection & Consensus Building
// ============================================================

import type { AgentMessage, AgentRole, ArchitectureDecision } from '../types/index.js';
import { SharedMemory } from '../memory/SharedMemory.js';

interface DebateRound {
  round: number;
  /** 辩论议题 */
  topic: string;
  /** 正方（支持） */
  proponents: AgentRole[];
  /** 反方（反对） */
  opponents: AgentRole[];
  /** 本轮论据 */
  arguments: AgentMessage[];
  /** 是否达成共识 */
  consensusReached: boolean;
}

/**
 * 多智能体辩论链
 *
 * 触发条件：推理链收敛度 < 阈值（默认0.6）
 *
 * 辩论流程：
 * 1. 识别冲突点（Architect 与 Developer 意见不一致？）
 * 2. 分组辩论（正方 vs 反方）
 * 3. 结构化反驳（每条反驳必须包含理由）
 * 4. 投票收敛（Overruling投票机制）
 * 5. Orchestrator 最终裁定
 *
 * 这体现了"多Agent协作"中最重要的冲突解决机制。
 */
export class DebateChain {
  private memory: SharedMemory;
  private rounds: DebateRound[] = [];
  private maxDebateRounds: number;
  private consensusThreshold: number;

  constructor(memory: SharedMemory, maxRounds = 3, consensusThreshold = 0.66) {
    this.memory = memory;
    this.maxDebateRounds = maxRounds;
    this.consensusThreshold = consensusThreshold;
  }

  /**
   * 执行辩论链
   */
  async execute(): Promise<DebateRound[]> {
    this.rounds = [];

    // 1. 识别冲突
    const conflicts = this.detectConflicts();
    if (conflicts.length === 0) return [];

    for (const conflict of conflicts) {
      let round = 0;
      let resolved = false;

      while (round < this.maxDebateRounds && !resolved) {
        round++;

        const debateRound = await this.conductDebateRound(conflict, round);
        this.rounds.push(debateRound);

        resolved = debateRound.consensusReached;
      }

      // 最终裁定
      if (!resolved) {
        this.finalArbitration(conflict);
      }
    }

    return this.rounds;
  }

  /** 检测需要辩论的冲突点 */
  private detectConflicts(): ArchitectureDecision[] {
    const decisions = this.memory.getAllDecisions();

    // 找出有反对者的决策
    return decisions.filter(d => d.objectors.length > 0 && d.status !== 'rejected');
  }

  /** 执行一轮辩论 */
  private async conductDebateRound(
    decision: ArchitectureDecision,
    round: number,
  ): Promise<DebateRound> {
    const args: AgentMessage[] = [];

    // 正方论述
    for (const supporter of decision.supporters) {
      const msg: AgentMessage = {
        id: `debate-pro-${Date.now()}-${round}`,
        from: supporter,
        to: 'all',
        type: 'proposal',
        content: `[正方-第${round}轮] 支持 "${decision.pattern}"：${decision.rationale}`,
        metadata: { decisionId: decision.id, debateRound: round },
        timestamp: Date.now(),
        references: [],
      };
      this.memory.addMessage(msg);
      args.push(msg);
    }

    // 反方反驳
    for (const objector of decision.objectors) {
      const counterArg = this.generateCounterArgument(decision, objector, round);
      const msg: AgentMessage = {
        id: `debate-con-${Date.now()}-${round}`,
        from: objector,
        to: 'all',
        type: 'question',
        content: `[反方-第${round}轮] 质疑 "${decision.pattern}"：${counterArg}`,
        metadata: { decisionId: decision.id, debateRound: round },
        timestamp: Date.now(),
        references: args.map(a => a.id),
      };
      this.memory.addMessage(msg);
      args.push(msg);
    }

    // 判断共识
    const consensusReached = this.checkConsensus(decision, round);

    return {
      round,
      topic: decision.pattern,
      proponents: decision.supporters,
      opponents: decision.objectors,
      arguments: args,
      consensusReached,
    };
  }

  /** 生成反方论据 */
  private generateCounterArgument(
    decision: ArchitectureDecision,
    objector: AgentRole,
    round: number,
  ): string {
    const arguments_by_role: Record<string, string[]> = {
      developer: [
        '过度设计增加实现复杂度，当前需求不需要此抽象层',
        '引入新的抽象层会降低代码可读性，违反KISS原则',
        '建议先简单实现，后续根据实际需求重构',
      ],
      reviewer: [
        '此模式在该场景下存在已知的反模式风险',
        '安全审计发现此类设计可能引入新的攻击面',
      ],
      tester: [
        '此设计增加了测试复杂度，需要更多的集成测试覆盖',
        '扩展点过多导致组合爆炸，测试用例数量指数增长',
      ],
    };

    const args = arguments_by_role[objector] || ['需要更多讨论'];
    return args[(round - 1) % args.length];
  }

  /** 检查是否达成共识 */
  private checkConsensus(decision: ArchitectureDecision, round: number): boolean {
    // 少数服从多数：若反对者减少到 < 1/3，视为达成共识
    const total = decision.supporters.length + decision.objectors.length;
    const oppositionRatio = decision.objectors.length / total;

    if (oppositionRatio < 1 - this.consensusThreshold) {
      decision.status = 'accepted';
      return true;
    }

    // 第3轮强制收敛
    if (round >= this.maxDebateRounds) {
      return true;
    }

    return false;
  }

  /** Orchestrator最终裁定 */
  private finalArbitration(decision: ArchitectureDecision): void {
    const msg: AgentMessage = {
      id: `arbitration-${Date.now()}`,
      from: 'orchestrator',
      to: 'all',
      type: 'decision',
      content: `[最终裁定] 关于 "${decision.pattern}"：\n` +
        `正方(${decision.supporters.join(', ')}) vs 反方(${decision.objectors.join(', ')})\n` +
        `裁定：采用正方方案，但增补反方提出的约束条件。\n` +
        `理由：长期可维护性优先于短期开发速度。`,
      metadata: { decisionId: decision.id },
      timestamp: Date.now(),
      references: [],
    };
    this.memory.addMessage(msg);

    decision.status = 'accepted';
  }

  getRounds(): DebateRound[] { return [...this.rounds]; }
}
