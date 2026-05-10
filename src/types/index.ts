// ============================================================
// 多智能体代码编排平台 - 类型定义
// Multi-Agent Code Orchestrator - Type Definitions
// ============================================================

/** 智能体角色 */
export type AgentRole = 'architect' | 'developer' | 'reviewer' | 'tester' | 'orchestrator';

/** 智能体状态 */
export type AgentStatus = 'idle' | 'thinking' | 'executing' | 'waiting' | 'done' | 'error';

/** 推理深度级别 */
export type ReasoningDepth = 'shallow' | 'medium' | 'deep' | 'exhaustive';

/** 任务优先级 */
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

/** 审查严重程度 */
export type Severity = 'info' | 'warning' | 'error' | 'critical';

/** 智能体消息 */
export interface AgentMessage {
  id: string;
  from: AgentRole;
  to: AgentRole | 'all';
  type: 'proposal' | 'review' | 'question' | 'answer' | 'decision' | 'revision';
  content: string;
  metadata: Record<string, unknown>;
  timestamp: number;
  /** 引用的前置消息ID，用于构建推理链 */
  references: string[];
}

/** 审查发现 */
export interface ReviewFinding {
  id: string;
  severity: Severity;
  category: 'security' | 'performance' | 'maintainability' | 'correctness' | 'architecture';
  file?: string;
  line?: number;
  title: string;
  description: string;
  suggestion: string;
  /** 发现来源（哪个智能体） */
  discoveredBy: AgentRole;
}

/** 架构决策记录 */
export interface ArchitectureDecision {
  id: string;
  pattern: string;
  rationale: string;
  tradeoffs: string[];
  alternatives: string[];
  /** 被哪些智能体支持/反对 */
  supporters: AgentRole[];
  objectors: AgentRole[];
  status: 'proposed' | 'debated' | 'accepted' | 'rejected';
}

/** 任务定义 */
export interface AgentTask {
  id: string;
  title: string;
  description: string;
  assignedTo: AgentRole;
  priority: TaskPriority;
  dependencies: string[];
  status: 'pending' | 'in_progress' | 'review' | 'done' | 'blocked';
  /** 关联的推理链轮次 */
  reasoningRound: number;
  artifacts: TaskArtifact[];
}

/** 任务产出物 */
export interface TaskArtifact {
  type: 'code' | 'document' | 'diagram' | 'test' | 'report';
  content: string;
  producedBy: AgentRole;
  reviewedBy: AgentRole[];
  version: number;
}

/** 工作流配置 */
export interface WorkflowConfig {
  /** 最大推理轮次 */
  maxReasoningRounds: number;
  /** 推理深度 */
  reasoningDepth: ReasoningDepth;
  /** 参与的智能体列表 */
  agents: AgentRole[];
  /** 是否启用多智能体辩论 */
  enableDebate: boolean;
  /** 辩论收敛阈值（0-1，达成一致的比例） */
  debateConsensusThreshold: number;
  /** 是否使用提示缓存 */
  enablePromptCaching: boolean;
}

/** 工作流执行报告 */
export interface WorkflowReport {
  workflowId: string;
  startTime: number;
  endTime: number;
  totalRounds: number;
  agentsInvolved: AgentRole[];
  messages: AgentMessage[];
  findings: ReviewFinding[];
  decisions: ArchitectureDecision[];
  finalVerdict: 'approved' | 'approved_with_changes' | 'rejected';
  summary: string;
  /** Token使用统计 */
  tokenUsage: TokenUsage;
}

/** Token使用统计 */
export interface TokenUsage {
  total: number;
  byAgent: Record<string, number>;
  cached: number;
  cacheHitRate: number;
}

/** 智能体能力声明 */
export interface AgentCapability {
  role: AgentRole;
  expertise: string[];
  tools: string[];
  /** 该智能体的系统提示词 */
  systemPrompt: string;
}
