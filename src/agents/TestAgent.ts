// ============================================================
// 测试智能体 - 测试用例生成与质量验证
// Test Agent - Test Case Generation & Quality Verification
// ============================================================

import type { AgentCapability, AgentMessage, AgentTask } from '../types/index.js';
import { BaseAgent } from './BaseAgent.js';
import { SharedMemory } from '../memory/SharedMemory.js';

const TESTER_CAPABILITY: AgentCapability = {
  role: 'tester',
  expertise: [
    '单元测试',
    '集成测试',
    '边界值分析',
    '覆盖率分析',
    '突变测试',
    '回归测试',
  ],
  tools: ['test-generator', 'coverage-analyzer', 'mutation-tester', 'fuzzer'],
  systemPrompt: `你是一位资深测试工程师，专注于：
1. 边界值测试：空值、零值、极大值、极小值
2. 等价类划分：有效/无效输入
3. 错误路径：网络故障、超时、资源耗尽
4. 回归防范：确保修改不破坏已有功能`,
};

export class TestAgent extends BaseAgent {
  constructor(memory: SharedMemory) {
    super('tester', TESTER_CAPABILITY, memory);
  }

  protected async reason(task: AgentTask, context: string): Promise<AgentMessage[]> {
    const messages: AgentMessage[] = [];

    const testMsg = this.sendMessage('all', 'proposal', `[测试计划] 为任务 "${task.title}" 生成测试策略`);
    messages.push(testMsg);

    // 从共享记忆获取Reviewer的发现，生成针对性测试
    const findings = this.memory.getAllFindings();
    const highRiskFindings = findings.filter(f => f.severity === 'critical' || f.severity === 'error');

    // 生成单元测试用例
    messages.push(...this.generateUnitTests(task, testMsg.id));

    // 针对发现的缺陷生成回归测试
    if (highRiskFindings.length > 0) {
      messages.push(...this.generateRegressionTests(highRiskFindings, testMsg.id));
    }

    // 边界值测试
    messages.push(...this.generateBoundaryTests(task, testMsg.id));

    return messages;
  }

  /** 生成单元测试 */
  private generateUnitTests(task: AgentTask, refId: string): AgentMessage[] {
    const testCases = [
      '正常输入 → 期望成功返回',
      '空输入 → 期望明确错误信息',
      '超长输入 → 期望截断或拒绝',
      '并发调用 → 期望线程安全',
    ];

    const content = testCases.map((tc, i) => `  test(${i + 1}): ${tc}`).join('\n');

    this.reportFinding(
      'correctness',
      'info',
      '测试用例已生成',
      `为任务 "${task.title}" 生成 ${testCases.length} 个测试场景`,
      `运行 npm test 验证所有用例通过`,
    );

    return [this.sendMessage('developer', 'proposal', `[单元测试]\n${content}`, [refId])];
  }

  /** 针对安全/严重缺陷的回归测试 */
  private generateRegressionTests(findings: import('../types/index.js').ReviewFinding[], refId: string): AgentMessage[] {
    const messages: AgentMessage[] = [];

    for (const finding of findings) {
      const testCase = this.sendMessage(
        'reviewer',
        'proposal',
        `[回归测试] 针对 "${finding.title}" (${finding.severity})\n` +
        `生成验证测试：复现 → 确认修复 → 加入回归套件`,
        [finding.id, refId],
      );
      messages.push(testCase);
    }

    return messages;
  }

  /** 边界值测试 */
  private generateBoundaryTests(task: AgentTask, refId: string): AgentMessage[] {
    const boundaryMsg = this.sendMessage(
      'all',
      'proposal',
      `[边界测试] 覆盖以下边界：\n` +
      `- 输入为 null / undefined\n` +
      `- 数组长度为 0 / 1 / MAX_LEN\n` +
      `- 数值为 Number.MIN_SAFE_INTEGER / 0 / Number.MAX_SAFE_INTEGER\n` +
      `- 字符串为空 / 含特殊字符 / Unicode`,
      [refId],
    );
    return [boundaryMsg];
  }
}
