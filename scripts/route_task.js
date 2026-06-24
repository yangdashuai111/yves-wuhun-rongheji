#!/usr/bin/env node
const { execFileSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");

function main() {
  const args = process.argv.slice(2);
  const task = readTask(args);
  const skillOs = readOption(args, "--skill-os") || process.env.SKILL_OS_CLI || findDefaultSkillOs();
  if (!task) fail("route_task 需要任务文本");

  const planResult = loadPlan(skillOs, task);
  if (!planResult.ok) {
    console.log(JSON.stringify(buildFallback(task, planResult.error), null, 2));
    return;
  }

  console.log(JSON.stringify(buildRoute(planResult.plan), null, 2));
}

function readTask(args) {
  const parts = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      if (args[i + 1] && !args[i + 1].startsWith("--")) i++;
      continue;
    }
    parts.push(args[i]);
  }
  return parts.join(" ").trim();
}

function readOption(args, key) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === key) return args[i + 1];
    if (args[i].startsWith(`${key}=`)) return args[i].slice(key.length + 1);
  }
  return "";
}

function loadPlan(skillOs, task) {
  if (!skillOs) {
    return { ok: false, error: "找不到 Skill OS CLI。请传入 --skill-os 或设置 SKILL_OS_CLI。" };
  }
  if (!existsSync(skillOs)) {
    return { ok: false, error: `找不到 Skill OS CLI：${skillOs}` };
  }
  try {
    const output = execFileSync("node", [skillOs, "plan", "--json", task], {
      encoding: "utf8",
      cwd: path.dirname(path.dirname(skillOs)),
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, plan: JSON.parse(output) };
  } catch (error) {
    return { ok: false, error: error.stderr?.toString() || error.message };
  }
}

function findDefaultSkillOs() {
  const candidate = path.join(process.cwd(), "bin", "skill-os.js");
  return existsSync(candidate) ? candidate : "";
}

function buildRoute(plan) {
  const blocked = (plan.gapLedger || []).filter((gap) => gap.approvalRequired || gap.type === "permissionBlocked");
  const verified = [];
  const candidates = [];
  for (const item of plan.resolutionItems || []) {
    const capability = item.contract?.name || item.contract?.id || "unknown";
    for (const candidate of item.candidates || []) {
      const record = {
        capability,
        implementation: candidate.name || candidate.implementationId,
        fitLevel: candidate.fitLevel,
        fitScore: candidate.fitScore,
        evidenceRefs: candidate.evidenceRefs || [],
        reasons: candidate.reasons || [],
      };
      if (candidate.fitLevel === "verified") verified.push(record);
      else if (candidate.fitLevel === "plausible") candidates.push(record);
    }
  }

  const compositions = (plan.compositionHypotheses || []).map((item) => ({
    id: item.id,
    capabilityId: item.capabilityId,
    targetCapability: item.targetCapability,
    components: item.components || [],
    weakestLink: item.weakestLink,
    validationPlanId: item.validationPlanId,
    validationPlan: item.validationPlan,
  }));

  let route = "fallback";
  if (blocked.length) route = "blocked";
  else if (verified.length) route = "direct";
  else if (compositions.length) route = "composition";

  return {
    schemaVersion: 1,
    route,
    task: plan.task,
    goal: plan.taskUnderstanding?.goal || "",
    summary: buildSummary(route, verified, candidates, compositions, blocked),
    verified,
    candidates: candidates.slice(0, 12),
    gaps: summarizeGaps(plan.gapLedger || []),
    compositions,
    approvalRequests: plan.approvalRequests || [],
    executionRecommendation: plan.executionRecommendation || "",
    nextAction: buildNextAction(route),
  };
}

function summarizeGaps(gaps) {
  return gaps.map((gap) => ({
    capabilityId: gap.capabilityId,
    type: gap.type,
    reason: gap.reason,
    nextAction: gap.nextAction,
    approvalRequired: Boolean(gap.approvalRequired),
  }));
}

function buildSummary(route, verified, candidates, compositions, blocked) {
  if (route === "blocked") return `存在 ${blocked.length} 个需要审批的缺口，先不要继续执行。`;
  if (route === "direct") return `优先使用 ${verified.length} 个 verified 实现。`;
  if (route === "composition") return `使用 ${compositions.length} 个组合候选；验证前不能称为 verified。`;
  if (candidates.length) return "没有 verified 实现；可走候选兜底，但必须说明风险。";
  return "没有强匹配的本地实现；先走人工最小兜底，扩展范围前询问用户。";
}

function buildNextAction(route) {
  if (route === "blocked") return "写入、安装、删除、账号访问、付费操作或联网扩展前，先向用户确认。";
  if (route === "direct") return "调用 verified 实现，然后验证任务结果。";
  if (route === "composition") return "把组合作为候选工作流执行，验证产物后再考虑记录 evidence。";
  return "说明缺口，选择最小安全兜底，不要声称已验证。";
}

function buildFallback(task, error) {
  return {
    schemaVersion: 1,
    route: "fallback",
    task,
    summary: "Skill OS 预检不可用。",
    error,
    verified: [],
    candidates: [],
    gaps: [
      {
        type: "preflightUnavailable",
        reason: error,
        nextAction: "手动列出所需能力，映射本地 skills/tools，识别风险，再按最安全路线继续。",
        approvalRequired: false,
      },
    ],
    compositions: [],
    approvalRequests: [],
    executionRecommendation: "需要手动做轻量路由。",
    nextAction: "说明 CLI 预检不可用，然后保守继续。",
  };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

main();
