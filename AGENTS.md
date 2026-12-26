# 维护约定

- Node 22.13+，原生 ESM。先读 REQUIREMENTS.md 和 ARCHITECTURE.md。无运行时依赖。先用 npm ci 安装锁定版本的 PostgreSQL 测试依赖。
- 在 api.js 维护鉴权与请求分派，lib/http.js 统一限制请求体，overland.js 处理坐标校验和批次，local.js 与 api/family.js 只负责运行时、存储适配。本地 schema.sql，生产 supabase/setup.sql。结构调整给出增量迁移及回滚步骤。
- SQL 字段和操作符必须由程序固定，参数绑定。不得将更新拆为读后无条件覆盖。暂停必须原子撤销设备和清空位置。
- 禁止记录请求体、Authorization、坐标、访问码和含地图 Key 的 URL。不得将 .env、数据库、临时预览链接或个人数据放进版本库、部署包或截图。测试只用虚构数据。
- 只在明确同意后采集，保留易发现的暂停入口。任何新增外部数据接收方、历史保留或后台能力都要先评估并更新文档。
- 提交前执行 npm test、npm run build、npm run dev -- --verify-http，核对 HTTP 自检和 TEST_PLAN.md。修改前端后用手机尺寸检查。生产端通过 fetch 调用 RPC，复查免费额度、域名和日志策略。
- 未获用户同意不注册、实名、备案、付费或公开部署。勿把本地演示服务暴露在公网。
