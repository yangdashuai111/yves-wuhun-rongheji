#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");

const skillRoot = path.resolve(__dirname, "..");
const script = path.join(skillRoot, "scripts", "synthesize_workflow.js");

const tempDir = mkdtempSync(path.join(tmpdir(), "wuhun-synthesis-test-"));
try {
  const reviewPath = path.join(tempDir, "review.json");
  writeFileSync(
    reviewPath,
    JSON.stringify({
      status: "reviewed",
      source: "github",
      installation: "notPerformed",
      repo: {
        name: "example/agent-workflow",
        url: "https://github.com/example/agent-workflow",
        description: "Composable agent workflow tools",
        license: "MIT",
      },
      reusablePatterns: ["规划器", "执行器", "审查器", "examples 可复用示例"],
      safety: {
        riskNotes: ["外部代码未受信任", "不要安装", "审计前不要运行"],
        allowedUse: "思路、模式、API 形态、工作流拆解",
        forbiddenUse: "自动安装、clone、执行，或复制 license 不兼容代码",
      },
    }),
    "utf8"
  );

  const output = execFileSync(
    "node",
    [
      script,
      "--task",
      "搭建一个 Agent 工作流路由器",
      "--review-file",
      reviewPath,
      "--out-dir",
      tempDir,
    ],
    { encoding: "utf8" }
  );
  const parsed = JSON.parse(output);
  const draft = readFileSync(parsed.file, "utf8");

  assert.equal(parsed.status, "draftWritten");
  assert.equal(parsed.installation, "notPerformed");
  assert.ok(parsed.contracts >= 3);
  assert.ok(draft.includes("requires_review: true"));
  assert.ok(draft.includes("能力契约"));
  assert.ok(draft.includes("规划器"));
  assert.ok(draft.includes("执行器"));
  assert.ok(draft.includes("审查器"));
  assert.ok(draft.includes("验证计划"));
  assert.ok(draft.includes("不是 verified evidence"));
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

console.log("synthesize workflow tests passed");
