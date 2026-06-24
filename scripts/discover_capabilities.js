#!/usr/bin/env node
const { execFileSync } = require("node:child_process");
const { existsSync, readFileSync } = require("node:fs");
const https = require("node:https");
const path = require("node:path");

async function main() {
  const args = process.argv.slice(2);
  const task = readTask(args);
  const includeNetwork = args.includes("--include-network");
  const networkFixture = readOption(args, "--network-fixture");
  const networkLimit = Number(readOption(args, "--network-limit") || 8);
  const skillOs = readOption(args, "--skill-os") || process.env.SKILL_OS_CLI || findDefaultSkillOs();
  if (!task) fail("discover_capabilities 需要任务文本");

  const local = scanLocal(skillOs);
  const matches = rankLocal(local.skills || [], task);
  const network = includeNetwork
    ? await discoverNetwork(task, { fixture: networkFixture, limit: networkLimit })
    : {
        status: "notRequested",
        reason: "当前只做本地发现。用户批准后，可传入 --include-network 查询公开项目 metadata。",
      };
  const result = {
    schemaVersion: 1,
    task,
    local: {
      roots: local.roots || [],
      count: local.count || 0,
      matches,
    },
    network,
  };
  console.log(JSON.stringify(result, null, 2));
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

function scanLocal(skillOs) {
  if (!skillOs) return { roots: [], count: 0, skills: [] };
  if (!existsSync(skillOs)) return { roots: [], count: 0, skills: [] };
  try {
    const output = execFileSync("node", [skillOs, "scan"], {
      encoding: "utf8",
      cwd: path.dirname(path.dirname(skillOs)),
      stdio: ["ignore", "pipe", "pipe"],
    });
    return JSON.parse(output);
  } catch {
    return { roots: [], count: 0, skills: [] };
  }
}

function findDefaultSkillOs() {
  const candidate = path.join(process.cwd(), "bin", "skill-os.js");
  return existsSync(candidate) ? candidate : "";
}

function rankLocal(skills, task) {
  const tokens = tokenize(task);
  return skills
    .map((skill) => {
      const text = `${skill.name || ""} ${skill.description || ""} ${(skill.inferredCapabilities || []).join(" ")}`.toLowerCase();
      const score = tokens.reduce((sum, token) => sum + (text.includes(token) ? 1 : 0), 0);
      return {
        name: skill.name,
        path: skill.path,
        type: skill.type,
        score,
        riskHints: skill.riskHints || [],
        evidenceRefs: skill.evidenceRefs || [],
        weakDescription: Boolean(skill.weakDescription),
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 12);
}

function tokenize(task) {
  const lower = task.toLowerCase();
  const raw = lower.match(/[a-z0-9-]+|[\u4e00-\u9fa5]{2,}/g) || [];
  const extra = [];
  if (/文章|写|稿|公众号|推文/.test(task)) extra.push("write", "writing", "doc", "wechat");
  if (/代码|项目|仓库|架构|开发/.test(task)) extra.push("code", "repo", "architecture", "development");
  if (/搜索|研究|资料|网络/.test(task)) extra.push("search", "research", "web");
  if (/图片|封面|设计|前端|网页/.test(task)) extra.push("image", "design", "frontend");
  return [...new Set([...raw, ...extra].filter((item) => item.length > 1))];
}

function buildNetworkQueries(task) {
  return [
    `${task} GitHub tool`,
    `${task} open source workflow`,
    `${task} Codex skill`,
  ];
}

async function discoverNetwork(task, options) {
  const queries = buildNetworkQueries(task);
  try {
    const rawItems = options.fixture
      ? readFixtureItems(options.fixture)
      : await searchGithub(queries, options.limit);
    const candidates = rankGithubCandidates(rawItems, task).slice(0, options.limit);
    return {
      status: "searched",
      provider: options.fixture ? "fixture" : "github",
      installation: "notPerformed",
      reason: "只读取公开项目 metadata。未经单独审查和批准，不安装、不 clone、不执行、不信任外部代码。",
      suggestedQueries: queries,
      candidates,
    };
  } catch (error) {
    return {
      status: "failed",
      provider: options.fixture ? "fixture" : "github",
      installation: "notPerformed",
      reason: error.message,
      suggestedQueries: queries,
      candidates: [],
    };
  }
}

function readFixtureItems(file) {
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  return Array.isArray(parsed) ? parsed : parsed.items || [];
}

async function searchGithub(queries, limit) {
  const collected = [];
  for (const query of queries) {
    const response = await githubRequest(`/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=${Math.min(limit, 10)}`);
    collected.push(...(response.items || []));
  }
  const byName = new Map();
  for (const item of collected) {
    if (!item?.full_name || byName.has(item.full_name)) continue;
    byName.set(item.full_name, item);
  }
  return [...byName.values()];
}

function githubRequest(route) {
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
            reject(new Error(`GitHub search failed with HTTP ${response.statusCode}`));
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
    request.on("timeout", () => {
      request.destroy(new Error("GitHub search timed out"));
    });
    request.on("error", reject);
    request.end();
  });
}

function rankGithubCandidates(items, task) {
  const tokens = tokenize(task);
  return items
    .filter((item) => item && !item.disabled)
    .map((item) => {
      const text = `${item.full_name || ""} ${item.description || ""} ${item.language || ""}`.toLowerCase();
      const keywordHits = tokens.filter((token) => text.includes(token));
      const stars = Number(item.stargazers_count || 0);
      const forks = Number(item.forks_count || 0);
      const recent = isRecentlyUpdated(item.pushed_at || item.updated_at) ? 10 : 0;
      const archivedPenalty = item.archived ? -30 : 0;
      const score = keywordHits.length * 12 + Math.min(40, Math.log10(stars + 1) * 12) + Math.min(10, Math.log10(forks + 1) * 4) + recent + archivedPenalty;
      return {
        source: "github",
        name: item.full_name,
        url: item.html_url,
        description: item.description || "",
        language: item.language || "unknown",
        stars,
        forks,
        updatedAt: item.pushed_at || item.updated_at || "",
        license: item.license?.spdx_id || "unknown",
        archived: Boolean(item.archived),
        score: Math.round(score),
        reasons: buildCandidateReasons(keywordHits, item, recent),
        riskNotes: ["外部代码未受信任", "复用前审查 license", "审计前不要运行"],
        nextAction: "先审查 README、license、维护状态和实现模式，只复用思路；不要自动安装或执行",
      };
    })
    .sort((a, b) => b.score - a.score || b.stars - a.stars);
}

function isRecentlyUpdated(value) {
  if (!value) return false;
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return false;
  const days = (Date.now() - timestamp) / 86400000;
  return days <= 730;
}

function buildCandidateReasons(keywordHits, item, recent) {
  const reasons = [];
  if (keywordHits.length) reasons.push(`命中关键词：${keywordHits.slice(0, 6).join(", ")}`);
  if (item.stargazers_count) reasons.push(`GitHub stars：${item.stargazers_count}`);
  if (recent) reasons.push("两年内更新过");
  if (item.license?.spdx_id) reasons.push(`license: ${item.license.spdx_id}`);
  if (item.archived) reasons.push("仓库已归档");
  return reasons;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

main().catch((error) => fail(error.message));
