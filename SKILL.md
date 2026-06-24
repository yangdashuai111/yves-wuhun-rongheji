---
name: yves-wuhun-rongheji
description: "当 Codex 收到非琐碎任务，需要在选择 skill、tool、workflow、web research、implementation、写作、审查、自动化或项目开发路线前，先经过稳定的能力规划器时使用。适用于多技能组合、能力证据、审批边界、后续工作流或 skill 沉淀。跳过一句话修改、简单翻译、时间日期查询，以及用户已明确指定 exact command 或 exact skill 的任务。"
---

# Yves 武魂融合技

## 目标

在开始实质工作前，先运行确定性的任务路由器，判断当前任务应该走已验证本地能力、可测试组合、审批阻塞路径，还是最小安全兜底。

## 必跑路由

选择具体实现 skill 前，先运行：

```bash
node "${CODEX_HOME:-$HOME/.codex}/skills/yves-wuhun-rongheji/scripts/route_task.js" "<user task>"
```

如果当前目录不是 Skill OS 项目根目录，传入 `--skill-os <path/to/bin/skill-os.js>`，或设置 `SKILL_OS_CLI`。

然后按返回的 `route` 执行：

- `direct`：优先使用已验证实现，再验证任务结果。
- `composition`：把组合当作候选工作流执行，完成后验证，必要时再记录 evidence。
- `blocked`：涉及写入、安装、删除、账号访问、付费操作、联网扩展或全局 skill 变更时，先问用户。
- `fallback`：说明缺口，采用最小安全方案。

除非用户要求，不要贴完整 JSON。只用一两句话说明选定路线，并把路线写进任务清单和验证步骤。

## 能力发现

本地候选不清楚时，运行：

```bash
node "${CODEX_HOME:-$HOME/.codex}/skills/yves-wuhun-rongheji/scripts/discover_capabilities.js" "<user task>"
```

网络发现必须先得到明确许可。得到许可后运行：

```bash
node "${CODEX_HOME:-$HOME/.codex}/skills/yves-wuhun-rongheji/scripts/discover_capabilities.js" "<user task>" --include-network
```

这只查询公开项目 metadata，并返回带评分和风险提示的候选。不安装、不 clone、不执行、不信任外部代码。

要对某个已批准的网络候选做更深的只读审查，运行：

```bash
node "${CODEX_HOME:-$HOME/.codex}/skills/yves-wuhun-rongheji/scripts/review_candidate.js" --repo "<owner/name>"
```

它会读取 GitHub metadata、README、license 和根目录列表，只用于提炼可复用工作流思路。没有单独审查和批准前，不复制代码、不安装依赖、不执行仓库里的命令。

要把已批准的候选审查结果转成本地工作流草案，运行：

```bash
node "${CODEX_HOME:-$HOME/.codex}/skills/yves-wuhun-rongheji/scripts/synthesize_workflow.js" \
  --task "<user task>" \
  --review-file "<review_candidate output json>"
```

这会写入一个本地草案，包含能力契约、工作流步骤、验证计划和安全边界。草案不是 verified evidence，也不是已安装 skill。

## 经验沉淀

任务成功后，如果路线可复用，生成本地沉淀草案：

```bash
node "${CODEX_HOME:-$HOME/.codex}/skills/yves-wuhun-rongheji/scripts/capture_learning.js" \
  --task "<user task>" \
  --route "<direct|composition|fallback>" \
  --outcome "<what worked>" \
  --artifact "<optional output path>"
```

草案不是 verified evidence，也不是已安装 skill。正式成长仍然要走 Skill OS 的 evidence / proposal / install 审批链路。

## 证据规则

默认只读。

普通任务路由中，不要运行 `validate-composition --confirm`、`proposal --write-draft`、`install-draft --confirm` 或 `rollback-install --confirm`。只有用户明确要求记录 evidence、生成本地草案、安装草案或回滚安装时才使用这些命令。

永远不要把未验证组合叫作 verified。记录 evidence 前，只能称为组合候选。

需要输出格式时，再读取 [references/routing-schema.md](references/routing-schema.md)。
