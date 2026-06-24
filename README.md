# Yves 武魂融合技

这是一个 Codex skill，用来在非琐碎任务开始前做能力路由：先判断任务适合直接使用已验证能力、组合多个本地能力、先请求审批，还是走最小安全兜底。

## 适合什么任务

- 多 skill、多工具、多 workflow 的任务编排
- 需要判断是否联网、安装、写入、删除、访问账号或付费的任务
- 需要区分 verified capability、composition candidate 和 fallback 的任务
- 需要把成功经验沉淀成 Skill OS 草案的任务

简单翻译、改一句话、查时间、用户已经指定 exact command 或 exact skill 的任务，可以跳过。

## 安装

把仓库放进 Codex skills 目录：

```bash
mkdir -p "${CODEX_HOME:-$HOME/.codex}/skills"
git clone https://github.com/yangdashuai111/yves-wuhun-rongheji.git \
  "${CODEX_HOME:-$HOME/.codex}/skills/yves-wuhun-rongheji"
```

重启 Codex 后，skill 会被自动发现。

## 依赖

- Node.js
- 可选但推荐：本地 Skill OS CLI，路径形如 `bin/skill-os.js`

如果在 Skill OS 项目根目录运行，脚本会自动寻找 `./bin/skill-os.js`。否则用下面任一方式指定：

```bash
export SKILL_OS_CLI="/path/to/skill-os/bin/skill-os.js"
```

或在命令里传入：

```bash
node scripts/route_task.js "整理这个项目的开发路线" --skill-os "/path/to/skill-os/bin/skill-os.js"
```

## 用法

让 Codex 使用：

```text
使用 $yves-wuhun-rongheji 判断这个任务应该怎么走。
```

直接运行路由器：

```bash
node scripts/route_task.js "把这个本地工具整理成可发布的 GitHub 仓库"
```

输出里的 `route` 有四种：

- `direct`：优先使用已有 verified 实现，再验证结果。
- `composition`：把组合当候选工作流执行，完成后验证；验证前不能叫 verified。
- `blocked`：涉及写入、安装、删除、账号、付费、联网扩展等边界时，先获得用户确认。
- `fallback`：说明缺口，使用最小安全方案。

## 其他脚本

```bash
node scripts/discover_capabilities.js "任务文本"
node scripts/review_candidate.js --repo "owner/name"
node scripts/synthesize_workflow.js --task "任务文本" --review-file review.json
node scripts/capture_learning.js --task "任务文本" --route composition --outcome "结果"
```

`discover_capabilities.js --include-network` 只查询公开 GitHub metadata，不安装、不 clone、不执行外部代码。

## 安全边界

- 默认只读。
- 未经用户确认，不做联网扩展、安装、删除、账号访问或付费操作。
- 网络候选只能用于审查和提炼思路，不能自动复制代码或执行仓库命令。
- 本地草案不是 verified evidence，也不是已安装 skill。

## 验证

```bash
node tests/discover_capabilities.test.js
node tests/review_candidate.test.js
node tests/synthesize_workflow.test.js
python3 /path/to/skill-creator/scripts/quick_validate.py .
```
