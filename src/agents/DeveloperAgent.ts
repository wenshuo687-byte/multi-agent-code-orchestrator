// ============================================================
// 开发智能体 - 方案实施与代码生成
// Developer Agent - Implementation & Code Generation
// ============================================================

import type { AgentCapability, AgentMessage, AgentTask, TaskArtifact } from '../types/index.js';
import { BaseAgent } from './BaseAgent.js';
import { SharedMemory } from '../memory/SharedMemory.js';

const DEVELOPER_CAPABILITY: AgentCapability = {
  role: 'developer',
  expertise: [
    '代码实现',
    '算法优化',
    'API集成',
    '错误处理',
    '代码重构',
    '测试驱动开发',
  ],
  tools: ['code-generator', 'refactoring-engine', 'type-checker'],
  systemPrompt: `你是一位资深开发工程师，专注于：
1. 编写可读、可测试、高性能的代码
2. 遵循项目编码规范
3. 考虑边界条件和异常情况
4. 优先使用标准库和成熟方案`,
};

let artifactCounter = 0;

export class DeveloperAgent extends BaseAgent {
  constructor(memory: SharedMemory) {
    super('developer', DEVELOPER_CAPABILITY, memory);
  }

  protected async reason(task: AgentTask, context: string): Promise<AgentMessage[]> {
    const messages: AgentMessage[] = [];

    // 阶段1：检查架构约束（回应Architect的决策）
    const archDecisions = this.memory.queryDecisions();
    const constraints = archDecisions.filter(d => d.status === 'proposed' || d.status === 'accepted');

    const planningMsg = this.sendMessage(
      'all',
      'proposal',
      `[开发方案] 针对任务 "${task.title}"\n` +
      `架构约束：${constraints.length} 条决策需遵循\n` +
      `方案思路：先最小实现验证核心逻辑，再迭代增强`,
    );
    messages.push(planningMsg);

    // 阶段2：生成实现方案
    const artifact = this.generateArtifact(task);
    const implMsg = this.sendMessage(
      'all',
      'proposal',
      `[实现产出] 已生成 v${artifact.version} 版本\n` +
      `类型：${artifact.type}\n` +
      `内容：\n${artifact.content.slice(0, 500)}`,
      [planningMsg.id],
    );
    messages.push(implMsg);

    // 阶段3：自我审查
    const selfCheck = this.sendMessage(
      'reviewer',
      'proposal',
      `[自审请求] 请Reviewer审查以下实现：\n` +
      `- 是否涵盖所有边界条件\n` +
      `- 是否有潜在的性能问题\n` +
      `- 错误处理是否完善`,
      [implMsg.id],
    );
    messages.push(selfCheck);

    return messages;
  }

  /** 生成实现产出物 */
  private generateArtifact(task: AgentTask): TaskArtifact {
    // 根据task类型生成对应产出物
    const artifact: TaskArtifact = {
      type: 'code',
      content: this.draftImplementation(task),
      producedBy: 'developer',
      reviewedBy: [],
      version: ++artifactCounter,
    };
    return artifact;
  }

  /** 草拟实现代码 */
  private draftImplementation(task: AgentTask): string {
    // 这是一个模板方法，实际项目中会调用Claude API生成代码
    return [
      `// 实现方案：${task.title}`,
      `// 推理轮次：${task.reasoningRound}`,
      ``,
      `// 核心逻辑：`,
      `// 1. 输入验证与边界处理`,
      `// 2. 核心业务逻辑（遵循架构约束）`,
      `// 3. 错误处理与日志`,
      `// 4. 结果返回`,
      ``,
      `// 变更影响面评估：`,
      `// - 修改文件：待确定`,
      `// - 新增依赖：无`,
      `// - 破坏性变更：否`,
      `// - 向后兼容：是`,
    ].join('\n');
  }

  /** 跨验证：回应Architect的质疑 */
  protected async crossValidate(task: AgentTask): Promise<AgentMessage[]> {
    const msgs = await super.crossValidate(task);

    const questions = this.memory.getAllMessages().filter(
      m => m.to === 'developer' && m.type === 'question'
    );

    for (const q of questions.slice(-3)) {
      const answer = this.sendMessage(
        q.from,
        'answer',
        `[回复] 关于 "${q.content.slice(0, 100)}..."\n` +
        `已考虑此问题。当前方案的取舍：平衡短期交付与长期维护。` +
        `如需调整请告知具体方向。`,
        [q.id],
      );
      msgs.push(answer);
    }

    return msgs;
  }
}
