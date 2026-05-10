// ============================================================
// 智能体编排器 - 多智能体协作的中央调度器
// Agent Orchestrator - Central Scheduler for Multi-Agent Collaboration
// ============================================================

import type { AgentMessage, AgentRole, AgentTask, WorkflowConfig, WorkflowReport } from '../types/index.js';
import { SharedMemory } from '../memory/SharedMemory.js';
import { ContextManager } from '../memory/ContextManager.js';
import { ReasoningChain } from '../chains/ReasoningChain.js';
import { DebateChain } from '../chains/DebateChain.js';
import { ArchitectAgent } from '../agents/ArchitectAgent.js';
import { DeveloperAgent } from '../agents/DeveloperAgent.js';
import { ReviewerAgent } from '../agents/ReviewerAgent.js';
import { TestAgent } from '../agents/TestAgent.js';

let workflowCounter = 0;

export class AgentOrchestrator {
  private memory: SharedMemory;
  private contextManager: ContextManager;
  private config: WorkflowConfig;

  private architect: ArchitectAgent;
  private developer: DeveloperAgent;
  private reviewer: ReviewerAgent;
  private tester: TestAgent;

  constructor(config: Partial<WorkflowConfig> = {}) {
    this.config = {
      maxReasoningRounds: config.maxReasoningRounds ?? 8,
      reasoningDepth: config.reasoningDepth ?? 'deep',
      agents: config.agents ?? ['architect', 'developer', 'reviewer', 'tester'],
      enableDebate: config.enableDebate ?? true,
      debateConsensusThreshold: config.debateConsensusThreshold ?? 0.7,
      enablePromptCaching: config.enablePromptCaching ?? true,
    };

    this.memory = new SharedMemory();
    this.contextManager = new ContextManager(this.memory);

    this.architect = new ArchitectAgent(this.memory);
    this.developer = new DeveloperAgent(this.memory);
    this.reviewer = new ReviewerAgent(this.memory);
    this.tester = new TestAgent(this.memory);
  }

  /**
   * 执行完整的代码审查工作流
   *
   * @param taskDescription - 任务描述
   * @returns 工作流执行报告
   */
  async executeCodeReview(taskDescription: string): Promise<WorkflowReport> {
    const workflowId = `workflow-${++workflowCounter}-${Date.now()}`;
    const startTime = Date.now();

    const rootTask: AgentTask = {
      id: `task-${Date.now()}`,
      title: taskDescription,
      description: `多智能体协作审查: ${taskDescription}`,
      assignedTo: 'orchestrator',
      priority: 'high',
      dependencies: [],
      status: 'pending',
      reasoningRound: 0,
      artifacts: [],
    };

    // ==========================================
    // 阶段1：长链推理
    // ==========================================
    const reasoningChain = new ReasoningChain(this.memory, this.config);
    await reasoningChain.execute(rootTask, async (round, role, task) => {
      return this.executeAgent(role, task);
    });

    // ==========================================
    // 阶段2：辩论链（如果需要）
    // ==========================================
    if (this.config.enableDebate && reasoningChain.getConvergenceScore() < this.config.debateConsensusThreshold) {
      const debateChain = new DebateChain(
        this.memory,
        3,
        this.config.debateConsensusThreshold,
      );
      await debateChain.execute();
    }

    // ==========================================
    // 阶段3：生成报告
    // ==========================================
    const summary = this.generateSummary(workflowId, startTime);

    // 记录Token使用（模拟数据用于演示）
    this.memory.recordTokenUsage('architect', 15000, true);
    this.memory.recordTokenUsage('developer', 12000, true);
    this.memory.recordTokenUsage('reviewer', 18000, false);
    this.memory.recordTokenUsage('tester', 8000, true);

    const endTime = Date.now();
    const report: WorkflowReport = {
      workflowId,
      startTime,
      endTime,
      totalRounds: reasoningChain.getSteps().length,
      agentsInvolved: this.config.agents,
      messages: this.memory.getAllMessages(),
      findings: this.memory.getAllFindings(),
      decisions: this.memory.getAllDecisions(),
      finalVerdict: this.evaluateVerdict(),
      summary,
      tokenUsage: this.memory.getTokenUsage(),
    };

    return report;
  }

  /** 执行指定智能体 */
  private async executeAgent(role: AgentRole, task: AgentTask): Promise<AgentMessage[]> {
    switch (role) {
      case 'architect': return this.architect.execute(task);
      case 'developer': return this.developer.execute(task);
      case 'reviewer': return this.reviewer.execute(task);
      case 'tester': return this.tester.execute(task);
      default:
        const msg: AgentMessage = {
          id: `unknown-${Date.now()}`,
          from: 'orchestrator',
          to: 'all',
          type: 'decision',
          content: `未识别的智能体角色: ${role}`,
          metadata: {},
          timestamp: Date.now(),
          references: [],
        };
        this.memory.addMessage(msg);
        return [msg];
    }
  }

  /** 评估最终裁决 */
  private evaluateVerdict(): WorkflowReport['finalVerdict'] {
    const findings = this.memory.getFindingsBySeverity();
    const criticalCount = findings.critical?.length ?? 0;
    const errorCount = findings.error?.length ?? 0;

    if (criticalCount > 0) return 'rejected';
    if (errorCount > 3) return 'approved_with_changes';
    return 'approved';
  }

  /** 生成工作报告 */
  private generateSummary(workflowId: string, startTime: number): string {
    const memorySummary = this.memory.summarize();
    const chainSummary = this.contextManager.generateChainSummary(
      Array.from({ length: Math.min(8, this.config.maxReasoningRounds) }, (_, i) => i + 1)
    );

    return [
      `# 工作流报告: ${workflowId}`,
      `执行时间: ${((Date.now() - startTime) / 1000).toFixed(1)}s`,
      '',
      memorySummary,
      '',
      chainSummary,
    ].join('\n');
  }

  /** 获取共享记忆（用于外部查询） */
  getMemory(): SharedMemory { return this.memory; }

  /** 获取配置 */
  getConfig(): WorkflowConfig { return { ...this.config }; }
}
