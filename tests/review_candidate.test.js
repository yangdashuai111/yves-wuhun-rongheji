#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdirSync, mkdtempSync, writeFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");

const skillRoot = path.resolve(__dirname, "..");
const script = path.join(skillRoot, "scripts", "review_candidate.js");

const tempDir = mkdtempSync(path.join(tmpdir(), "wuhun-review-test-"));
try {
  mkdirSync(tempDir, { recursive: true });
  writeFileSync(
    path.join(tempDir, "repo.json"),
    JSON.stringify({
      full_name: "example/agent-workflow",
      html_url: "https://github.com/example/agent-workflow",
      description: "Composable agent workflow tools for local automation",
      stargazers_count: 1200,
      forks_count: 80,
      language: "JavaScript",
      pushed_at: "2026-06-02T00:00:00Z",
      license: { spdx_id: "MIT" },
      archived: false,
    }),
    "utf8"
  );
  writeFileSync(
    path.join(tempDir, "readme.md"),
    [
      "# Agent Workflow",
      "",
      "Compose agents into planner, executor, browser, and reviewer steps.",
      "Supports local CLI automation and MCP adapters.",
      "",
      "## Installation",
      "npm install agent-workflow",
      "",
      "## Usage",
      "Run `agent-workflow plan` then `agent-workflow execute`.",
    ].join("\n"),
    "utf8"
  );
  writeFileSync(
    path.join(tempDir, "contents.json"),
    JSON.stringify([
      { name: "README.md", type: "file" },
      { name: "package.json", type: "file" },
      { name: "src", type: "dir" },
      { name: "examples", type: "dir" },
      { name: "docs", type: "dir" },
    ]),
    "utf8"
  );
  writeFileSync(path.join(tempDir, "license.txt"), "MIT License", "utf8");

  const output = execFileSync("node", [script, "--repo", "example/agent-workflow", "--fixture-dir", tempDir], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "reviewed");
  assert.equal(parsed.repo.name, "example/agent-workflow");
  assert.equal(parsed.installation, "notPerformed");
  assert.ok(parsed.reusablePatterns.some((item) => item.includes("规划器")));
  assert.ok(parsed.structureSignals.includes("examples"));
  assert.ok(parsed.safety.riskNotes.includes("外部代码未受信任"));
  assert.ok(parsed.nextAction.includes("提炼工作流思路"));
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

console.log("review candidate tests passed");
