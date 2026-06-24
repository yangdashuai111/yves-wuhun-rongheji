#!/usr/bin/env node
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");

function main() {
  const args = process.argv.slice(2);
  const task = readOption(args, "--task") || "";
  const reviewFile = readOption(args, "--review-file") || "";
  const outDir = readOption(args, "--out-dir") || path.join(process.cwd(), ".skill-os", "workflow-drafts");
  if (!task) fail("synthesize_workflow 需要 --task");
  if (!reviewFile) fail("synthesize_workflow 需要 --review-file");

  const review = JSON.parse(readFileSync(reviewFile, "utf8"));
  const draft = buildDraft(task, review);
  mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `${timestamp()}-${slugify(task).slice(0, 60) || "workflow"}.md`);
  writeFileSync(file, renderDraft(draft), "utf8");
  console.log(
    JSON.stringify(
      {
        status: "draftWritten",
        installation: "notPerformed",
        file,
        contracts: draft.contracts.length,
        steps: draft.steps.length,
      },
      null,
      2
    )
  );
}

function readOption(args, key) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === key) return args[i + 1] || "";
    if (args[i].startsWith(`${key}=`)) return args[i].slice(key.length + 1);
  }
  return "";
}

function buildDraft(task, review) {
  const patterns = Array.isArray(review.reusablePatterns) ? review.reusablePatterns : [];
  const contracts = patterns.map(patternToContract).filter(Boolean);
  const uniqueContracts = dedupeBy(contracts, (item) => item.id);
  const steps = uniqueContracts.map((contract, index) => ({
    order: index + 1,
    capabilityId: contract.id,
    action: stepAction(contract),
    output: contract.expectedOutputs[0],
    verification: contract.verificationMethod,
  }));
  return {
    task,
    status: "draft",
    requiresReview: true,
    installation: "notPerformed",
    sourceRepo: review.repo || {},
    sourceSafety: review.safety || {},
    sourcePatterns: patterns,
    contracts: uniqueContracts,
    steps,
    validationPlan: [
      "先在低风险本地任务上试跑工作流。",
      "按 quality gate 检查每个能力输出。",
      "只有用户或 QA 接受后，才记录 evidence。",
      "本地验证通过前，不要把外部项目模式标记为 verified。",
    ],
  };
}

function patternToContract(pattern) {
  const normalized = String(pattern).toLowerCase();
  if (normalized.includes("planner") || normalized.includes("规划器")) {
    return {
      id: "cap.workflow-planning",
      name: "工作流规划",
      intent: "plan",
      targetObject: "task",
      requiredInputs: ["user_task", "available_capabilities"],
      expectedOutputs: ["workflow_plan"],
      qualityGate: ["步骤顺序清楚", "能力有输入和输出", "风险可见"],
      riskLevel: "read-only",
      verificationMethod: "plan_review",
    };
  }
  if (normalized.includes("executor") || normalized.includes("执行器")) {
    return {
      id: "cap.workflow-execution",
      name: "工作流执行",
      intent: "execute",
      targetObject: "workflow_plan",
      requiredInputs: ["workflow_plan", "approved_tools"],
      expectedOutputs: ["task_artifact"],
      qualityGate: ["只使用已批准工具", "输出可追溯", "失败会被报告"],
      riskLevel: "depends-on-tools",
      verificationMethod: "artifact_review",
    };
  }
  if (normalized.includes("reviewer") || normalized.includes("review") || normalized.includes("审查器")) {
    return {
      id: "cap.workflow-review",
      name: "工作流审查",
      intent: "verify",
      targetObject: "task_artifact",
      requiredInputs: ["task_artifact", "quality_gate"],
      expectedOutputs: ["review_findings"],
      qualityGate: ["列出阻塞问题", "列出证据缺口", "下一步清楚"],
      riskLevel: "read-only",
      verificationMethod: "checklist_review",
    };
  }
  if (normalized.includes("browser") || normalized.includes("浏览器")) {
    return {
      id: "cap.browser-automation",
      name: "浏览器自动化",
      intent: "operate",
      targetObject: "web_app",
      requiredInputs: ["target_url", "user_goal", "approval_if_account_needed"],
      expectedOutputs: ["browser_result"],
      qualityGate: ["尽量保证操作可回退", "账号访问已获批准", "结果已验证"],
      riskLevel: "account-or-network",
      verificationMethod: "browser_result_review",
    };
  }
  if (normalized.includes("mcp") || normalized.includes("adapter") || normalized.includes("适配器")) {
    return {
      id: "cap.integration-adapter",
      name: "集成适配器",
      intent: "connect",
      targetObject: "external_tool",
      requiredInputs: ["tool_schema", "auth_boundary", "user_approval"],
      expectedOutputs: ["adapter_plan"],
      qualityGate: ["认证边界明确", "命令范围受控", "知道回滚或撤销路径"],
      riskLevel: "permissioned",
      verificationMethod: "integration_plan_review",
    };
  }
  if (normalized.includes("cli")) {
    return {
      id: "cap.cli-workflow",
      name: "CLI 工作流",
      intent: "automate",
      targetObject: "local_command",
      requiredInputs: ["command", "working_directory", "risk_boundary"],
      expectedOutputs: ["command_result"],
      qualityGate: ["高风险执行前展示命令", "检查 exit code", "总结输出"],
      riskLevel: "local-execution",
      verificationMethod: "command_output_review",
    };
  }
  if (normalized.includes("examples") || normalized.includes("docs") || normalized.includes("source") || normalized.includes("示例") || normalized.includes("参考") || normalized.includes("模块")) {
    return {
      id: "cap.reference-mining",
      name: "参考提炼",
      intent: "extract",
      targetObject: "external_repository_metadata",
      requiredInputs: ["readme", "license", "directory_listing"],
      expectedOutputs: ["reusable_patterns"],
      qualityGate: ["考虑 license", "不盲目复制代码", "用抽象方式描述模式"],
      riskLevel: "read-only-network",
      verificationMethod: "pattern_review",
    };
  }
  return null;
}

function stepAction(contract) {
  if (contract.id === "cap.workflow-planning") return "创建有顺序的本地工作流计划。";
  if (contract.id === "cap.workflow-execution") return "按计划只运行已批准的本地工具。";
  if (contract.id === "cap.workflow-review") return "按明确 quality gate 审查产物。";
  if (contract.id === "cap.reference-mining") return "从外部 metadata 提炼可复用思路，不复制代码。";
  return `在审批边界内使用「${contract.name}」。`;
}

function renderDraft(draft) {
  return [
    "---",
    "status: draft",
    "source: yves-wuhun-rongheji",
    "requires_review: true",
    "installation: notPerformed",
    "---",
    "",
    "# 工作流草案",
    "",
    "> 这是本地合成草案，不是 verified evidence，也不是已安装 skill。",
    "",
    "## 任务",
    draft.task,
    "",
    "## 来源候选",
    `- repo: ${draft.sourceRepo.name || "unknown"}`,
    `- url: ${draft.sourceRepo.url || "unknown"}`,
    `- license: ${draft.sourceRepo.license || draft.sourceSafety.license || "unknown"}`,
    `- allowedUse: ${draft.sourceSafety.allowedUse || "仅限思路"}`,
    `- forbiddenUse: ${draft.sourceSafety.forbiddenUse || "自动安装、clone、执行或复制外部代码"}`,
    "",
    "## 来源模式",
    ...listOrNone(draft.sourcePatterns),
    "",
    "## 能力契约",
    ...draft.contracts.flatMap(renderContract),
    "",
    "## 工作流步骤",
    ...draft.steps.map((step) => `${step.order}. ${step.action} -> ${step.output} (${step.verification})`),
    "",
    "## 验证计划",
    ...draft.validationPlan.map((item) => `- ${item}`),
    "",
    "## 安全边界",
    "- 不要根据这个草案安装、clone 或执行外部项目。",
    "- 没有 license 审查前，不要把外部代码复制进本地 skills。",
    "- 先本地验证，再记录 Skill OS evidence。",
    "",
  ].join("\n");
}

function renderContract(contract) {
  return [
    `### ${contract.name}`,
    `- id: ${contract.id}`,
    `- intent: ${contract.intent}`,
    `- targetObject: ${contract.targetObject}`,
    `- requiredInputs: ${contract.requiredInputs.join(", ")}`,
    `- expectedOutputs: ${contract.expectedOutputs.join(", ")}`,
    `- qualityGate: ${contract.qualityGate.join("; ")}`,
    `- riskLevel: ${contract.riskLevel}`,
    `- verificationMethod: ${contract.verificationMethod}`,
  ];
}

function listOrNone(items) {
  if (!items.length) return ["- 无"];
  return items.map((item) => `- ${item}`);
}

function dedupeBy(items, keyFn) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const key = keyFn(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

main();
