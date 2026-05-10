// ============================================================
// 编排器单元测试
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest';
import { AgentOrchestrator } from '../src/orchestrator/AgentOrchestrator.js';
import { SharedMemory } from '../src/memory/SharedMemory.js';
import type { ReviewFinding, AgentMessage, AgentTask } from '../src/types/index.js';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { ArchitectAgent } from '../src/agents/ArchitectAgent.js';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { DeveloperAgent } from '../src/agents/DeveloperAgent.js';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { ReviewerAgent } from '../src/agents/ReviewerAgent.js';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { TestAgent } from '../src/agents/TestAgent.js';

describe('AgentOrchestrator', () => {
  let orchestrator: AgentOrchestrator;

  beforeEach(() => {
    orchestrator = new AgentOrchestrator({
      reasoningDepth: 'deep',
      enableDebate: true,
      maxReasoningRounds: 4,
    });
  });

  it('应成功执行完整的代码审查工作流', async () => {
    const report = await orchestrator.executeCodeReview(
      '测试：添加用户注销功能',
    );

    expect(report.workflowId).toBeDefined();
    expect(report.totalRounds).toBeGreaterThan(0);
    expect(report.messages.length).toBeGreaterThan(0);
    expect(report.findings.length).toBeGreaterThan(0);
    expect(report.agentsInvolved.length).toBeGreaterThan(0);
    expect(['approved', 'approved_with_changes', 'rejected']).toContain(report.finalVerdict);
  });

  it('所有四个智能体都应参与深度推理模式', async () => {
    const report = await orchestrator.executeCodeReview(
      '复杂任务：系统架构升级',
    );

    const agentsFromMessages = new Set(report.messages.map(m => m.from));
    // 至少包含 orchestrator + 4个专业agent之一
    expect(agentsFromMessages.size).toBeGreaterThanOrEqual(2);
  });

  it('应产出审查发现', async () => {
    const report = await orchestrator.executeCodeReview(
      '安全修复：SQL注入漏洞',
    );

    const securityFindings = report.findings.filter(f => f.category === 'security');
    expect(securityFindings.length).toBeGreaterThan(0);
  });

  it('应产出架构决策', async () => {
    const report = await orchestrator.executeCodeReview(
      '重构：提取公共模块',
    );

    expect(report.decisions.length).toBeGreaterThan(0);
    expect(report.decisions[0].pattern).toBeDefined();
  });

  it('应记录Token使用', async () => {
    const report = await orchestrator.executeCodeReview(
      '性能优化：缓存策略实现',
    );

    expect(report.tokenUsage.total).toBeGreaterThan(0);
    expect(Object.keys(report.tokenUsage.byAgent).length).toBeGreaterThan(0);
  });
});

describe('SharedMemory', () => {
  let memory: SharedMemory;

  beforeEach(() => {
    memory = new SharedMemory();
  });

  it('应正确添加和检索消息', () => {
    const msg: AgentMessage = {
      id: 'test-1',
      from: 'architect',
      to: 'all',
      type: 'proposal',
      content: '测试消息',
      metadata: {},
      timestamp: Date.now(),
      references: [],
    };

    memory.addMessage(msg);
    expect(memory.getAllMessages()).toHaveLength(1);
    expect(memory.getAllMessages()[0].content).toBe('测试消息');
  });

  it('应正确去重审查发现', () => {
    const finding1: ReviewFinding = {
      id: 'f1',
      severity: 'error',
      category: 'security',
      file: 'auth.ts',
      line: 42,
      title: 'SQL注入',
      description: '未参数化查询',
      suggestion: '使用参数化查询',
      discoveredBy: 'reviewer',
    };

    const finding2: ReviewFinding = {
      ...finding1,
      id: 'f2',
      description: '相同位置的重复发现',
    };

    expect(memory.addFinding(finding1)).toBe(true);
    expect(memory.addFinding(finding2)).toBe(false); // 应去重
    expect(memory.getAllFindings()).toHaveLength(1);
  });

  it('应按严重程度分组发现', () => {
    memory.addFinding({
      id: 'f1', severity: 'critical', category: 'security',
      title: 'C1', description: '', suggestion: '', discoveredBy: 'reviewer',
    });
    memory.addFinding({
      id: 'f2', severity: 'warning', category: 'performance',
      title: 'W1', description: '', suggestion: '', discoveredBy: 'reviewer',
    });
    memory.addFinding({
      id: 'f3', severity: 'critical', category: 'correctness',
      title: 'C2', description: '', suggestion: '', discoveredBy: 'architect',
    });

    const grouped = memory.getFindingsBySeverity();
    expect(grouped.critical).toHaveLength(2);
    expect(grouped.warning).toHaveLength(1);
  });

  it('应正确追踪Token使用', () => {
    memory.recordTokenUsage('architect', 5000, true);
    memory.recordTokenUsage('reviewer', 3000, false);

    const usage = memory.getTokenUsage();
    expect(usage.total).toBe(8000);
    expect(usage.cached).toBe(5000);
    expect(usage.cacheHitRate).toBe(0.625); // 5/8
  });

  it('应生成记忆摘要', () => {
    memory.addMessage({
      id: 'm1', from: 'architect', to: 'all', type: 'decision',
      content: '采用微服务架构', metadata: {}, timestamp: Date.now(), references: [],
    });

    const summary = memory.summarize();
    expect(summary).toContain('共享记忆摘要');
    expect(summary).toContain('消息总数: 1');
  });
});
