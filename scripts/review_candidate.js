#!/usr/bin/env node
const { existsSync, readFileSync } = require("node:fs");
const https = require("node:https");
const path = require("node:path");

async function main() {
  const args = process.argv.slice(2);
  const repo = normalizeRepo(readOption(args, "--repo") || readOption(args, "--url") || "");
  const fixtureDir = readOption(args, "--fixture-dir");
  if (!repo) fail("review_candidate 需要 --repo owner/name 或 --url https://github.com/owner/name");

  const data = fixtureDir ? readFixture(fixtureDir, repo) : await readGithub(repo);
  console.log(JSON.stringify(review(data), null, 2));
}

function readOption(args, key) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === key) return args[i + 1] || "";
    if (args[i].startsWith(`${key}=`)) return args[i].slice(key.length + 1);
  }
  return "";
}

function normalizeRepo(value) {
  if (!value) return "";
  const match = value.match(/github\.com[/:]([^/\s]+)\/([^/\s#?]+)/);
  if (match) return `${match[1]}/${match[2].replace(/\.git$/, "")}`;
  return value.replace(/^\/+|\/+$/g, "").replace(/\.git$/, "");
}

function readFixture(dir, repoName) {
  const repo = readJsonIfExists(path.join(dir, "repo.json")) || { full_name: repoName };
  const contents = readJsonIfExists(path.join(dir, "contents.json")) || [];
  const readme = readTextIfExists(path.join(dir, "readme.md"));
  const licenseText = readTextIfExists(path.join(dir, "license.txt"));
  const license = readJsonIfExists(path.join(dir, "license.json")) || {};
  return { repo, contents, readme, license, licenseText };
}

async function readGithub(repoName) {
  const repo = await githubJson(`/repos/${repoName}`);
  const contents = await githubJson(`/repos/${repoName}/contents`);
  const readmeResponse = await githubJson(`/repos/${repoName}/readme`);
  const readme = decodeBase64(readmeResponse.content || "");
  let license = {};
  let licenseText = "";
  try {
    const licenseResponse = await githubJson(`/repos/${repoName}/license`);
    license = licenseResponse.license || {};
    licenseText = decodeBase64(licenseResponse.content || "");
  } catch {
    license = repo.license || {};
  }
  return { repo, contents, readme, license, licenseText };
}

function review(data) {
  const repo = data.repo || {};
  const readme = data.readme || "";
  const contents = Array.isArray(data.contents) ? data.contents : [];
  const structureSignals = contents.map((item) => item.name).filter(Boolean);
  const reusablePatterns = extractReusablePatterns(readme, structureSignals);
  const safety = buildSafety(repo, data.license, data.licenseText, readme);
  return {
    schemaVersion: 1,
    status: "reviewed",
    source: "github",
    installation: "notPerformed",
    repo: {
      name: repo.full_name || "",
      url: repo.html_url || `https://github.com/${repo.full_name || ""}`,
      description: repo.description || "",
      language: repo.language || "unknown",
      stars: Number(repo.stargazers_count || 0),
      forks: Number(repo.forks_count || 0),
      updatedAt: repo.pushed_at || repo.updated_at || "",
      license: data.license?.spdx_id || repo.license?.spdx_id || "unknown",
      archived: Boolean(repo.archived),
    },
    readmeSignals: extractReadmeSignals(readme),
    structureSignals,
    reusablePatterns,
    safety,
    nextAction: "只提炼工作流思路；把可复用模式映射成本地能力契约，用本地工具验证后再记录 evidence",
  };
}

function extractReadmeSignals(readme) {
  const lower = readme.toLowerCase();
  return {
    hasInstallInstructions: /install|setup|quickstart|getting started|安装|部署/.test(lower),
    hasUsageInstructions: /usage|example|run |cli|command|使用|示例/.test(lower),
    mentionsAgents: /agent|agents|智能体|代理/.test(lower),
    mentionsWorkflow: /workflow|pipeline|orchestrat|compose|planner|executor|reviewer|工作流|编排|组合/.test(lower),
    mentionsIntegrations: /mcp|api|plugin|adapter|browser|github|slack|notion|集成/.test(lower),
  };
}

function extractReusablePatterns(readme, structureSignals) {
  const lower = readme.toLowerCase();
  const patterns = [];
  const checks = [
    ["规划器", /planner|plan |planning|规划/],
    ["执行器", /executor|execute|runner|执行/],
    ["审查器", /reviewer|review|verify|quality|审查|验证/],
    ["浏览器自动化", /browser|playwright|selenium|网页|浏览器/],
    ["MCP 适配器", /mcp|adapter|connector|integration|适配器|连接器/],
    ["CLI 工作流", /cli|command|terminal|命令行/],
    ["examples 可复用示例", structureSignals.includes("examples")],
    ["docs 实现参考", structureSignals.includes("docs")],
    ["source 模块可研读", structureSignals.includes("src") || structureSignals.includes("lib")],
  ];
  for (const [label, test] of checks) {
    if (test === true || (test instanceof RegExp && test.test(lower))) patterns.push(label);
  }
  return patterns;
}

function buildSafety(repo, license, licenseText, readme) {
  const riskNotes = ["外部代码未受信任", "不要安装", "审计前不要运行"];
  if (!license?.spdx_id && !licenseText) riskNotes.push("license 未知");
  if (repo.archived) riskNotes.push("仓库已归档");
  if (/curl .*sh|wget .*sh|sudo|docker run/i.test(readme)) riskNotes.push("README 含高风险命令");
  return {
    riskNotes,
    license: license?.spdx_id || repo.license?.spdx_id || "unknown",
    reviewRequired: true,
    allowedUse: "思路、模式、API 形态、工作流拆解",
    forbiddenUse: "自动安装、clone、执行，或复制 license 不兼容代码",
  };
}

function readJsonIfExists(file) {
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8"));
}

function readTextIfExists(file) {
  if (!existsSync(file)) return "";
  return readFileSync(file, "utf8");
}

function githubJson(route) {
  return new Promise((resolve, reject) => {
    const request = https.request(
      {
        hostname: "api.github.com",
        path: route,
        method: "GET",
        headers: {
          "User-Agent": "yves-wuhun-rongheji",
          Accept: "application/vnd.github+json",
        },
        timeout: 8000,
      },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => {
          if (response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(`GitHub request failed with HTTP ${response.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch (error) {
            reject(new Error(`GitHub response was not JSON: ${error.message}`));
          }
        });
      }
    );
    request.on("timeout", () => request.destroy(new Error("GitHub request timed out")));
    request.on("error", reject);
    request.end();
  });
}

function decodeBase64(value) {
  return Buffer.from(String(value).replace(/\s/g, ""), "base64").toString("utf8");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

main().catch((error) => fail(error.message));
