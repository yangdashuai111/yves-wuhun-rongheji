#!/usr/bin/env node
const { mkdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");

function main() {
  const args = process.argv.slice(2);
  const task = readOption(args, "--task") || "";
  const route = readOption(args, "--route") || "composition";
  const outcome = readOption(args, "--outcome") || "";
  const artifact = readOption(args, "--artifact") || "";
  const outDir = readOption(args, "--out-dir") || path.join(process.cwd(), ".skill-os", "learning-drafts");
  if (!task || !outcome) fail("capture_learning 需要 --task 和 --outcome");

  mkdirSync(outDir, { recursive: true });
  const slug = slugify(task).slice(0, 60) || "task";
  const file = path.join(outDir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${slug}.md`);
  writeFileSync(file, renderDraft({ task, route, outcome, artifact }), "utf8");
  console.log(JSON.stringify({ status: "draftWritten", file }, null, 2));
}

function readOption(args, key) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === key) return args[i + 1];
    if (args[i].startsWith(`${key}=`)) return args[i].slice(key.length + 1);
  }
  return "";
}

function renderDraft({ task, route, outcome, artifact }) {
  return [
    "---",
    "status: draft",
    "source: yves-wuhun-rongheji",
    "requires_review: true",
    "---",
    "",
    "# 能力沉淀草案",
    "",
    "## 任务",
    task,
    "",
    "## 路由",
    route,
    "",
    "## 结果",
    outcome,
    "",
    "## 产物",
    artifact || "未记录",
    "",
    "## 待补证据",
    "- 验证命令或人工验收结果",
    "- 参与的 skills/tools/workflows",
    "- 可复用步骤",
    "- 风险和审批边界",
    "",
    "## 沉淀建议",
    "先人工审查；确认可复用后，再用 Skill OS 的 evidence / proposal / install 流程进入正式沉淀。",
    "",
  ].join("\n");
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

main();
