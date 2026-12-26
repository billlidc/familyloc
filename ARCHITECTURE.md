# 技术调研与决策 · 2026-12-26

## FamilyLoc 当前方案

Vercel 静态 public 目录和一个 Node 函数 api/family.js，使用 Supabase Data API 调用两个受限 RPC。familyloc.members 位于私有 schema，启用 RLS，浏览器角色不可调用 RPC。服务端密钥绕过 RLS，数据库按访问码摘要关联本家庭，单条查询完成授权和成员读取。API 只返回指定展示字段。只给可信生产部署配置密钥。前端无需 Supabase SDK。生产建库使用 supabase/setup.sql，本地演示使用 schema.sql。

iPhone 优先用 [Overland](https://overland.p3k.app/api) 的 Bearer 和 GeoJSON。取 locations 与 current 中最新有效点，不保留批次，最多接收 1 MiB。推荐 Only Latest。Android 可使用 OwnTracks。临时局域网接收器仅验证上传，不写入数据库。生产必须使用 HTTPS。

[Vercel Hobby](https://vercel.com/docs/plans/hobby) 和 [Supabase Free](https://supabase.com/pricing) 在符合限制的个人用途下预计新增 0 元。免费库闲置可能暂停。需实测大陆直连、加拿大访问和后台传输，不能依赖所有手机持续连接 VPN。备用 EdgeOne 数据库处于 Beta，需要申请审核。

## 早期备选方案与预算

本地演示 0 元。若已有合适的备案域名、获准开通免费数据库和地图服务，家庭规模的云资源有机会做到每月新增 0 元。尚未证实长期免费域名、国内外直连和可用性同时成立。域名续费、备案接入条件及可能的付费升级均未计入。下列为官方资料核对，未从两地运营商采样。

|平台|公开免费量与限制|域名、HTTPS 与两地访问|
|---|---|---|
|[EdgeOne Pages 已更名 Makers](https://pages.edgeone.ai/zh/resources/announcement-makers-rename)|[免费版周期额度](https://pages.edgeone.ai/zh/document/billing-plan-comparison) Edge Functions 300 万次，Cloud Functions 100 万次、5 万 GB-s、5 GB 传输，KV 1 GB、单值 25 MB。无免费 SLA。[免费功能](https://pages.edgeone.ai/zh/document/billing-free-plan)列出 PostgreSQL，独立容量、地域和实际开放资格未确认|[项目与部署域名](https://pages.edgeone.ai/zh/document/domain-overview)大陆需 3 小时预览链接，境外可直接访问。支持 HTTPS 和免费证书。含大陆节点的全球或大陆加速需备案自定义域名，全球不含大陆可免备案，跨境质量未知|
|腾讯云 CloudBase|[免费体验每月 3000 资源点](https://docs.cloudbase.net/quick-start/resource-point)，多项资源共享。[续期说明](https://developer.cloud.tencent.com/article/2811109)称到期前一个月内手动续 6 个月，须核对账号资格。[免费云托管闲置冻结](https://docs.cloudbase.net/changelog/announcement/cloudrun-inactive-freeze)针对云托管|[HTTP 网关](https://docs.cloudbase.net/service/introduce)支持 HTTPS，默认域名限频、有提示页，仅供开发。浏览器生产访问需自定义域名，按大陆接入准备备案。加拿大需测跨境延迟|
|阿里云 ESA Pages|[新版免费订阅](https://help.aliyun.com/zh/edge-security-acceleration/esa/user-guide/functions-and-pages-billing)每月 100 Credits，函数请求 25 Credits/百万次，构建、计算和 KV 另扣。用尽停服，订阅到期有资源释放风险|[测试域名](https://help.aliyun.com/zh/edge-security-acceleration/how-do-i-use-the-pages-test-environment)可能需 hosts 绑定。正式用自有域名配置 HTTPS，[含内地加速](https://help.aliyun.com/zh/edge-security-acceleration/esa/support/site-access-related-issues)需备案，境外节点不能推断内地质量|
|Cloudflare Workers + D1 备选|[Workers](https://developers.cloudflare.com/workers/platform/limits/) 免费每天 10 万请求，[D1](https://developers.cloudflare.com/d1/platform/pricing/)每天读 500 万行、写 10 万行，合计 5 GB|workers.dev HTTPS 可做境外测试，标准全球网络不含大陆节点，不能作为国内连通性保证。未实现此适配|

四人每 5 分钟一个样本，每月 30 天约 34,560 次写入。每人每天看 30 分钟、30 秒刷新约 7,200 次列表。每次刷新都重绘则多 7,200 个函数请求和至多 14,400 次高德请求，另计手动缩放、重试和初次打开。按图均 200 KB 约 1.44 GB 图像流量。网页采样最快约一分钟一次，四人全天前台可达 172,800 次写入。次数之外还需看内存时长、带宽、数据库与并发。免费不等于永久保证，禁用自动付费。

## 简化架构

浏览器原生 JS → 同源 POST /api/family → 一个 Node 函数 → 单表。开发用 node:sqlite 文件，早期候选为 [Makers Cloud Functions](https://pages.edgeone.ai/zh/document/node-functions) 与[托管 PostgreSQL](https://pages.edgeone.ai/zh/document/postgresql-quick-start)。不在函数临时磁盘保存 SQLite。[KV 最终一致](https://pages.edgeone.ai/zh/document/kv-storage)且边缘缓存最长 60 秒，无法依靠先读后写保证次序或即时撤权。保留单条条件 UPDATE 更简单。若已有可靠常驻主机，另一选择是把本地 SQLite 适配接入正式账号和 TLS，移除演示种子。Spring Boot 本身无法解决托管和域名限制。

访问码是 256 位随机持有者凭证，仅在页面内存保留，数据库存 SHA-256 摘要。服务器由摘要确定成员和家庭。设备授权原子换码、清空位置并写入授权时间。更新同时匹配设备摘要、采样时间大于当前值、采样时间不早于本次授权。依赖设备自动校时，恶意设备仍可能伪造自己的位置。设备更换会丢弃原位置。没有端到端加密，服务端与数据库管理员可见坐标，备份与日志须单独管理。轮询意味着其他已打开页面最多通常延迟约 30 秒，已获取的副本无法远程收回。

当前前端使用 Leaflet 1.9.4 和 [OpenStreetMap 图块](https://operations.osmfoundation.org/policies/tiles/)。地图使用原始 WGS84，浏览器请求视野内的图块，OSM 可获知地图区域和 IP。开启地图导航才向用户选择的提供方传递具体坐标。高德标注链接使用 coordinate=wgs84 和经度在前的顺序，Apple 与 Google 用纬度在前的顺序。地图不可用时仍可展示和复制位置。第三方底图不保证可用，尤其需测试大陆网络。

旧版备用接口（前端不调用）使用[高德静态图](https://lbs.amap.com/api/webservice/guide/api/staticmaps/)支持最多 10 个标注，点成员居中，四级缩放。仅接受 WGS84，按经度、纬度传入[官方 GPS 转换](https://lbs.amap.com/api/webservice/guide/api/convert)，中国大陆显示 GCJ-02，加拿大原样。东西半球分支只覆盖本项目两地假设，其他国家需另测。禁止重复转换已偏移坐标。服务端代理仅接受家庭成员 ID，不接受任意地图 URL。启用后高德收到同家庭坐标，未传姓名。[基础 LBS 配额](https://lbs.amap.com/upgrade)个人认证档每月 15 万次共享，须核对非商业授权、QPS、海外覆盖和当前控制台。没有 Key 或服务失败时显示相对位置，不能当街道地图。

## 客户端取舍

在常用工作目录未找到归灯源码，核对了 [归灯服务端](https://github.com/619dev/guideng)、[iOS](https://github.com/619dev/guideng-ios)、[Android](https://github.com/619dev/guideng-android) 仓库说明。借鉴原始 GPS 入库、地图展示再转换、原生单通道上传和失败退避，不引入轨迹和常驻管理后台。

[W3C Geolocation](https://www.w3.org/TR/geolocation/) 要求安全上下文和授权，位置更新受文档可见性限制。PWA 安装无法保证锁屏持续上传。Android 可用 [OwnTracks HTTP](https://owntracks.org/booklet/tech/http/) 的 Basic 认证和 JSON，设备码作为密码，忽略 tid/topic，成功与重复均回复空数组。无 MQTT。原生秒级时间戳使授权当秒样本可能被丢弃，等待下一点。[Traccar Client](https://www.traccar.org/osmand/) 支持 OsmAnd 协议，兼容时需额外验证客户端版本和认证，避免 URL 携带秘密，当前未接入。两端安装渠道、电量策略、后台授权和网络行为仍待验证。
