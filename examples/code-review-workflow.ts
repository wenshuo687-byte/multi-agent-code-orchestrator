// ============================================================
// 示例：多智能体代码审查工作流
// Example: Multi-Agent Code Review Workflow
//
// 运行: npx tsx examples/code-review-workflow.ts
// ============================================================

import { AgentOrchestrator } from '../src/orchestrator/AgentOrchestrator.js';
import type { WorkflowReport } from '../src/types/index.js';

async function main() {
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║  多智能体代码审查与架构治理平台 v1.0           ║');
  console.log('║  Multi-Agent Code Review & Governance Platform  ║');
  console.log('╚══════════════════════════════════════════════════╝');
  console.log();

  // ==========================================
  // 场景1：标准代码审查 - 深度推理模式
  // ==========================================
  console.log('━'.repeat(56));
  console.log('场景1：PR #1234 代码审查 - 深度推理模式');
  console.log('━'.repeat(56));
  console.log();

  const orchestrator1 = new AgentOrchestrator({
    reasoningDepth: 'deep',
    enableDebate: true,
    agents: ['architect', 'developer', 'reviewer', 'tester'],
    maxReasoningRounds: 6,
    enablePromptCaching: true,
  });

  const report1 = await orchestrator1.executeCodeReview(
    'PR #1234: 重构用户认证模块 - 从Session迁移到JWT Token',
  );

  printReport(report1);

  // ==========================================
  // 场景2：安全审查 - 穷举推理模式
  // ==========================================
  console.log('\n' + '━'.repeat(56));
  console.log('场景2：支付模块安全审查 - 穷举推理模式');
  console.log('━'.repeat(56));
  console.log();

  const orchestrator2 = new AgentOrchestrator({
    reasoningDepth: 'exhaustive',
    enableDebate: true,
    agents: ['architect', 'reviewer', 'tester'],
    maxReasoningRounds: 12,
  });

  const report2 = await orchestrator2.executeCodeReview(
    '安全审查：支付回调处理逻辑 - 防范重放攻击与金额篡改',
  );

  printReport(report2);

  // ==========================================
  // 场景3：架构决策 - 带辩论模式
  // ==========================================
  console.log('\n' + '━'.repeat(56));
  console.log('场景3：微服务拆分决策 - 多智能体辩论');
  console.log('━'.repeat(56));
  console.log();

  const orchestrator3 = new AgentOrchestrator({
    reasoningDepth: 'medium',
    enableDebate: true,
    debateConsensusThreshold: 0.75,
    agents: ['architect', 'developer', 'reviewer'],
  });

  const report3 = await orchestrator3.executeCodeReview(
    '架构决策：是否将订单服务拆分为独立微服务',
  );

  printReport(report3);
}

function printReport(report: WorkflowReport) {
  const duration = ((report.endTime - report.startTime) / 1000).toFixed(1);

  console.log(`📊 工作流报告: ${report.workflowId}`);
  console.log(`   执行时间: ${duration}s`);
  console.log(`   推理轮次: ${report.totalRounds}`);
  console.log(`   参与智能体: ${report.agentsInvolved.join(' → ')}`);
  console.log(`   消息总数: ${report.messages.length}`);
  console.log(`   审查发现: ${report.findings.length}`);
  console.log(`   架构决策: ${report.decisions.length}`);
  console.log(`   最终裁决: ${verdictEmoji(report.finalVerdict)} ${report.finalVerdict}`);
  console.log(`   Token使用: ${report.tokenUsage.total}（缓存命中: ${(report.tokenUsage.cacheHitRate * 100).toFixed(1)}%）`);
  console.log();

  // 按严重程度展示发现
  const bySeverity = report.findings.reduce((acc, f) => {
    (acc[f.severity] ??= []).push(f);
    return acc;
  }, {} as Record<string, typeof report.findings>);

  for (const sev of ['critical', 'error', 'warning', 'info'] as const) {
    const items = bySeverity[sev];
    if (items && items.length > 0) {
      console.log(`   ${severityIcon(sev)} ${sev.toUpperCase()}: ${items.length} 个`);
      for (const item of items.slice(0, 3)) {
        console.log(`      - ${item.title}`);
      }
      if (items.length > 3) console.log(`      ... 还有 ${items.length - 3} 个`);
    }
  }

  // 展示令牌消耗分布
  console.log();
  console.log('   📈 Token消耗分布:');
  for (const [agent, tokens] of Object.entries(report.tokenUsage.byAgent)) {
    const bar = '█'.repeat(Math.round(tokens / 2000));
    console.log(`      ${agent.padEnd(12)} ${String(tokens).padStart(6)} ${bar}`);
  }
}

function verdictEmoji(verdict: string): string {
  switch (verdict) {
    case 'approved': return '✅';
    case 'approved_with_changes': return '⚠️';
    case 'rejected': return '❌';
    default: return '❓';
  }
}

function severityIcon(sev: string): string {
  switch (sev) {
    case 'critical': return '🔴';
    case 'error': return '🟠';
    case 'warning': return '🟡';
    case 'info': return '🔵';
    default: return '⚪';
  }
}

main().catch(console.error);
