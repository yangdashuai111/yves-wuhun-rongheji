#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, writeFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");

const skillRoot = path.resolve(__dirname, "..");
const script = path.join(skillRoot, "scripts", "discover_capabilities.js");

const tempDir = mkdtempSync(path.join(tmpdir(), "wuhun-discovery-test-"));
try {
  const fixturePath = path.join(tempDir, "github-search.json");
  writeFileSync(
    fixturePath,
    JSON.stringify({
      items: [
        {
          full_name: "example/agent-workflow",
          html_url: "https://github.com/example/agent-workflow",
          description: "Composable agent workflow tools for local automation",
          stargazers_count: 1200,
          forks_count: 80,
          language: "JavaScript",
          updated_at: "2026-06-01T00:00:00Z",
          pushed_at: "2026-06-02T00:00:00Z",
          archived: false,
          disabled: false,
          license: { spdx_id: "MIT" },
        },
      ],
    }),
    "utf8"
  );

  const output = execFileSync("node", [script, "组合 agent 工作流", "--include-network", "--network-fixture", fixturePath], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.network.status, "searched");
  assert.equal(parsed.network.candidates.length, 1);
  assert.equal(parsed.network.candidates[0].name, "example/agent-workflow");
  assert.equal(parsed.network.candidates[0].source, "github");
  assert.ok(parsed.network.candidates[0].score > 0);
  assert.ok(parsed.network.candidates[0].riskNotes.includes("外部代码未受信任"));
  assert.ok(parsed.network.candidates[0].nextAction.includes("审查"));
  assert.equal(parsed.network.installation, "notPerformed");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

console.log("discover capabilities tests passed");
