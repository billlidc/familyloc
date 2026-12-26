# familyloc

## 本地演示

使用 Node.js 22.13 或更新版本。无需安装依赖，node:sqlite 在部分版本会显示实验性警告。

```sh
cd ~/FamilyLocation
npm test
npm run build
npm run dev
```

打开 http://127.0.0.1:8787 ，点击「用虚构数据体验」。终端应显示 HTTP smoke test passed。点击林叔、阿梨可切换中心，点击「共享模拟位置」再「暂停并清除位置」。终端 a、b、c 属同一家庭，d 属另一家庭，退出后可粘贴对应演示访问码。最近与过期按首次建库时间计算，重启会保留数据；想重置时先停止服务并移走 demo.sqlite。演示码可预测，只能用于本地。Ctrl+C 停止进程。

默认不调用外部服务。可选复制 .env.example 为 .env 并填入已有高德 Web 服务 AMAP_KEY，重启后会向高德发送虚构坐标。无需 JS API Key。先取得用户同意再申请任何新账号或认证。无 Key 只有相对点位图。服务仅监听本机，手机测试需要可信 HTTPS 部署。勿转发本地端口。

## 云端预览流程（尚未上线）

1. 先确认可用的腾讯云账号、免费 Makers 套餐和 PostgreSQL 权益、地域、日志保留、域名与高德授权。涉及注册、实名、备案或费用先停下征求同意。只用虚构数据做预览。匿名临时部署无法验证正式数据库、域名和持续可用性。
2. npm run build 生成 dist 作为独立云项目源码。检查仅含 public、api.js、cloud-functions 和 package.json。**静态发布目录仅选 public**。不要把 dist 根目录直接当静态网站发布。按[官方快速开始](https://pages.edgeone.ai/zh/document/postgresql-quick-start)在项目中安装 @edgeone/makers-pg，预览前在 dist 中运行 npm install --save-exact @edgeone/makers-pg 并核对版本和 lockfile。将验证过的版本回填到 build.js 后再构建，当前 latest 仅用于首次解析。安装后需在干净目录重新构建，白名单检查会拒绝额外文件。
3. 通过控制台创建 Makers 项目，选择合适加速区、无前端框架、静态输出 public，使用 Node 云函数。创建并绑定免费 PostgreSQL，绑定变量 MY_PG_URL 与 MY_PG_SECRET_KEY，AMAP_KEY 为可选服务端环境变量。核实预览环境也有对应独立绑定。SQL 编辑器执行 schema.sql，保持表仅服务端私钥可访问，禁止匿名和浏览器直连，实测公开密钥不可读写。
4. 每位测试者运行一次 `node provision.js demoFamily 小满`，只将 INSERT 语句放入 SQL 编辑器。终端另行显示随机访问码，仅私下交本人。家庭编号相同即互相可见，须确保不同家庭编号不同。成员退出时按 id 删除该行；泄露时立即撤销设备、清空位置并更换 access_hash 或删除重建。
5. 获授权后安装官方 edgeone CLI，按[官方部署说明](https://pages.edgeone.ai/zh/document/edgeone-cli)执行 edgeone login，在独立云项目根目录执行 edgeone makers link 绑定项目，再执行 edgeone makers deploy -e preview。核实构建日志识别 cloud-functions/api/family.js。不得把未绑定数据库的匿名预览当作功能验证。不要公开生产密钥或把认证 token 放进命令历史。
6. 用 HTTPS 预览地址执行 TEST_PLAN.md。检查 /api.js、/.env、/package.json 不可下载，API 不缓存，网关保留 Authorization，限制请求体和访问频率，禁用敏感日志。验证 SDK 的 eq、lt、lte、update 后 select 返回行语义。出现错误先撤下预览并撤销测试凭证。
7. 只有两地测试和授权通过后再为正式项目配置自定义域名、DNS、证书和 HTTPS 跳转，使用独立生产库并发布。默认域名不适合长期分享。未满足条件时继续使用本地演示。

## 真机接入

正式 HTTPS 网页点击「允许并开始共享」才请求浏览器定位。刷新、退出和关闭页面停止网页采集，服务器位置仍保留。先暂停再退出可清除位置。若断网暂停，网页本地停止监听，但应在联网后再次暂停并核对服务器状态。

后台测试在网页展开「连接 OwnTracks」，授权后按显示的 URL 设置 HTTP 模式，用户名 family，密码使用设备码，启用 HTTPS 证书验证，不使用 MQTT 和额外消息加密。只显示一次，丢失则重新授权。每人同时只有一个有效设备，网页重新授权会撤销原生设备。暂停后还应关闭原生客户端定位，避免无效重试。当前仅验证模拟协议报文。

详见 [架构及费用](ARCHITECTURE.md)、[验收要求](REQUIREMENTS.md)、[测试计划](TEST_PLAN.md) 和 [维护规范](AGENTS.md)。
