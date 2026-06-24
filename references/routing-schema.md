# Yves 武魂融合技路由格式

`scripts/route_task.js` 输出 JSON：

- `route`：`direct`、`composition`、`blocked` 或 `fallback`
- `summary`：给 Agent 的一句路由摘要
- `verified`：已有验证证据的能力实现
- `candidates`：本地候选能力实现
- `gaps`：缺口类型、原因、下一步和是否需要审批
- `compositions`：可测试的组合候选，不能直接叫 verified
- `approvalRequests`：写入、安装、删除、账号、付费、联网等审批动作
- `executionRecommendation`：Skill OS 给出的执行建议
- `nextAction`：Agent 下一步动作

执行规则：

- `direct`：先用 verified implementation，再验证任务结果。
- `composition`：按组合候选执行，完成后验证；未记录 evidence 前只能叫 candidate。
- `blocked`：先问用户，不能继续写入、安装、删除、联网或访问账号。
- `fallback`：说明缺口，采用最小安全方案。

沉淀规则：

- 任务完成后，如果流程可复用，可运行 `scripts/capture_learning.js` 生成本地草案。
- 草案不是正式 Skill，也不是 verified evidence。
- 正式沉淀仍走 Skill OS 的 evidence / proposal / install 审批链路。

`scripts/discover_capabilities.js` 输出本地和网络能力发现：

- 默认只扫描本地 skills。
- `--include-network` 只在用户批准后使用，会查询公开 GitHub 项目 metadata。
- 网络候选包含 `score`、`stars`、`license`、`riskNotes` 和 `nextAction`。
- 网络发现永远不安装、不 clone、不执行外部代码；候选只能用于人工 review 和提炼思路。

`scripts/review_candidate.js` 对单个网络候选做只读精读：

- 输入：`--repo owner/name` 或 `--url https://github.com/owner/name`。
- 读取：GitHub metadata、README、license、根目录 contents。
- 输出：`readmeSignals`、`structureSignals`、`reusablePatterns`、`safety`、`nextAction`。
- 固定安全边界：`installation: notPerformed`；不能 clone、安装、执行，也不能直接复制许可证不兼容代码。

`scripts/synthesize_workflow.js` 把候选精读结果转成本地草案：

- 输入：`--task` 和 `--review-file`。
- 输出：本地 Markdown 草案，包含能力契约、工作流步骤、验证计划和安全边界。
- 草案固定 `requires_review: true` 和 `installation: notPerformed`。
- 草案不是 verified evidence，也不是正式 Skill；必须本地验证后才能进入 evidence / proposal / install 链路。
