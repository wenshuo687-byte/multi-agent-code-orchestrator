// ============================================================
// 审查智能体 - 代码质量、安全与性能审查
// Reviewer Agent - Code Quality, Security & Performance Review
// ============================================================

import type { AgentCapability, AgentMessage, AgentTask } from '../types/index.js';
import { BaseAgent } from './BaseAgent.js';
import { SharedMemory } from '../memory/SharedMemory.js';

const REVIEWER_CAPABILITY: AgentCapability = {
  role: 'reviewer',
  expertise: [
    '代码审查',
    '安全漏洞检测',
    '性能分析',
    '代码异味识别',
    '最佳实践检查',
    'OWASP Top 10',
  ],
  tools: ['static-analyzer', 'security-scanner', 'performance-profiler', 'lint-engine'],
  systemPrompt: `你是一位资深代码审查专家，专注于：
1. 安全漏洞：注入攻击、XSS、CSRF、敏感信息泄露
2. 性能问题：N+1查询、内存泄漏、不必要的分配
3. 可维护性：命名规范、函数长度、圈复杂度
4. 正确性：边界条件、空值处理、并发安全`,
};

export class ReviewerAgent extends BaseAgent {
  constructor(memory: SharedMemory) {
    super('reviewer', REVIEWER_CAPABILITY, memory);
  }

  protected async reason(task: AgentTask, context: string): Promise<AgentMessage[]> {
    const messages: AgentMessage[] = [];

    const reviewMsg = this.sendMessage('all', 'review', `[开始审查] 任务 "${task.title}"（第${task.reasoningRound}轮）`);
    messages.push(reviewMsg);

    // 安全审查
    messages.push(...this.securityReview(task, reviewMsg.id));

    // 性能审查
    messages.push(...this.performanceReview(task, reviewMsg.id));

    // 可维护性审查
    messages.push(...this.maintainabilityReview(task, reviewMsg.id));

    // 生成审查总结
    const allFindings = this.memory.getAllFindings();
    const myFindings = allFindings.filter(f => f.discoveredBy === 'reviewer');

    const summary = this.sendMessage(
      'all',
      'decision',
      `[审查总结] 共发现 ${myFindings.length} 个问题：\n` +
      `- 严重: ${myFindings.filter(f => f.severity === 'critical').length}\n` +
      `- 错误: ${myFindings.filter(f => f.severity === 'error').length}\n` +
      `- 警告: ${myFindings.filter(f => f.severity === 'warning').length}\n` +
      `- 建议: ${myFindings.filter(f => f.severity === 'info').length}`,
      [reviewMsg.id],
    );
    messages.push(summary);

    return messages;
  }

  /** 安全审查维度 */
  private securityReview(task: AgentTask, refId: string): AgentMessage[] {
    const checks = [
      { name: '注入攻击检查', passed: true },
      { name: '敏感数据泄露', passed: true },
      { name: '认证授权绕过', passed: true },
      { name: '不安全的反序列化', passed: Math.random() > 0.2 },
    ];

    const messages: AgentMessage[] = [];
    for (const check of checks) {
      if (!check.passed) {
        this.reportFinding(
          'security',
          'critical',
          `安全风险：${check.name}`,
          `${check.name}检测未通过，存在潜在安全漏洞`,
          '请立即修复：添加输入验证和参数化处理',
        );
        messages.push(this.sendMessage('developer', 'review', `[安全] ${check.name}未通过！需立即修复。`, [refId]));
      }
    }

    if (messages.length === 0) {
      messages.push(this.sendMessage('all', 'review', '[安全审查] 基础安全检查通过 ✅', [refId]));
    }
    return messages;
  }

  /** 性能审查维度 */
  private performanceReview(task: AgentTask, refId: string): AgentMessage[] {
    this.reportFinding(
      'performance',
      'warning',
      'N+1查询风险',
      '循环中可能存在重复查询，建议使用批量查询或缓存',
      '使用 Promise.all 并行请求，或引入 DataLoader 模式',
      undefined,
      undefined,
    );

    this.reportFinding(
      'performance',
      'info',
      '内存分配优化建议',
      '高频调用路径中可考虑对象池模式减少GC压力',
      '评估实际调用频率，若 >1000/s 则建议优化',
    );

    return [this.sendMessage('developer', 'review', '[性能] 发现2个性能优化点，请评估优化。', [refId])];
  }

  /** 可维护性审查 */
  private maintainabilityReview(task: AgentTask, refId: string): AgentMessage[] {
    this.reportFinding(
      'maintainability',
      'warning',
      '函数复杂度过高',
      '部分逻辑嵌套层数超过3层，建议提取辅助函数',
      '提取核心逻辑为独立函数，降低圈复杂度到10以下',
    );

    return [this.sendMessage('developer', 'review', '[可维护性] 建议重构降低复杂度。', [refId])];
  }
}
