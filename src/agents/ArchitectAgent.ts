// ============================================================
// 架构智能体 - 系统架构分析与设计决策
// Architect Agent - System Architecture Analysis & Design Decisions
// ============================================================

import type { AgentCapability, AgentMessage, AgentTask, ArchitectureDecision } from '../types/index.js';
import { BaseAgent } from './BaseAgent.js';
import { SharedMemory } from '../memory/SharedMemory.js';

const ARCHITECT_CAPABILITY: AgentCapability = {
  role: 'architect',
  expertise: [
    '系统架构设计',
    '设计模式识别',
    '依赖关系分析',
    '可扩展性评估',
    '技术债务识别',
    '微服务/单体架构决策',
  ],
  tools: ['dependency-analyzer', 'pattern-detector', 'complexity-scorer'],
  systemPrompt: `你是一位资深系统架构师，专注于：
1. 识别代码中的架构反模式（上帝类、循环依赖、紧耦合）
2. 评估变更对系统模块化的影响
3. 提出可维护、可扩展的架构方案
4. 权衡性能与可维护性

在分析时，始终考虑：
- SOLID 原则
- 关注点分离
- 最少知识原则（Law of Demeter）
- 依赖倒置`,
};

let decisionCounter = 0;

export class ArchitectAgent extends BaseAgent {
  constructor(memory: SharedMemory) {
    super('architect', ARCHITECT_CAPABILITY, memory);
  }

  protected async reason(task: AgentTask, context: string): Promise<AgentMessage[]> {
    const messages: AgentMessage[] = [];

    // 阶段1：架构分析
    const analysisMsg = this.sendMessage(
      'all',
      'proposal',
      `[架构分析] 正在分析任务 "${task.title}" 对系统架构的影响...\n` +
      `分析维度：模块边界、数据流、依赖关系、扩展点\n` +
      `上下文：${context.slice(0, 500)}`,
    );
    messages.push(analysisMsg);

    // 阶段2：模式匹配与决策
    const decisions = this.analyzeArchitecture(task);
    for (const decision of decisions) {
      this.memory.recordDecision(decision);
      const decisionMsg = this.sendMessage(
        'all',
        'decision',
        `[架构决策] ${decision.pattern}\n理由：${decision.rationale}\n权衡：${decision.tradeoffs.join('; ')}`,
        [analysisMsg.id],
      );
      messages.push(decisionMsg);
    }

    // 阶段3：风险标记
    if (task.priority === 'high' || task.priority === 'critical') {
      this.reportFinding(
        'architecture',
        'warning',
        '高风险任务架构审查',
        `任务 "${task.title}" 标记为${task.priority === 'critical' ? '关键' : '高'}优先级，需特别关注架构影响面`,
        '建议：拆分任务为更小的可验证步骤，逐步交付',
      );
    }

    return messages;
  }

  /** 架构分析核心逻辑 */
  private analyzeArchitecture(task: AgentTask): ArchitectureDecision[] {
    const decisions: ArchitectureDecision[] = [];

    // 模式1：依赖方向检查
    decisions.push({
      id: `decision-${++decisionCounter}`,
      pattern: '依赖方向验证',
      rationale: '确保变更不引入反向依赖，维护分层架构的清晰边界',
      tradeoffs: ['严格分层 vs 开发便利性', '可能增加中间层代码'],
      alternatives: ['允许有限的反向依赖通过接口隔离'],
      supporters: ['architect'],
      objectors: [],
      status: 'proposed',
    });

    // 模式2：扩展点设计（仅对高风险任务）
    if (task.priority === 'high' || task.priority === 'critical') {
      decisions.push({
        id: `decision-${++decisionCounter}`,
        pattern: '扩展点预留策略',
        rationale: '高影响变更应预留扩展接口，降低未来修改成本',
        tradeoffs: ['初期开发成本 vs 长期维护成本', '过度设计 vs 扩展不足'],
        alternatives: ['YAGNI原则，按需扩展'],
        supporters: ['architect'],
        objectors: ['developer'],
        status: 'proposed',
      });
    }

    return decisions;
  }

  /** 跨智能体验证：特别关注Developer的方案是否违反架构约束 */
  protected async crossValidate(task: AgentTask): Promise<AgentMessage[]> {
    const msgs = await super.crossValidate(task);
    const devProposals = this.memory.getAllMessages().filter(
      m => m.from === 'developer' && m.type === 'proposal'
    );

    if (devProposals.length > 0) {
      const validation = this.sendMessage(
        'developer',
        'question',
        `[架构验证] 已审查 Developer 的方案。请确认以下方面：\n` +
        `1. 是否引入新的模块间直接依赖？\n` +
        `2. 变更是否影响现有公共接口？\n` +
        `3. 错误处理是否符合整体策略？`,
        devProposals.map(m => m.id),
      );
      msgs.push(validation);
    }

    return msgs;
  }
}
