# 站点清单核对记录

项目根目录的 `registry.json` 共收录 28 个站点入口。2026-12-05 首次整理了 26 条记录。2026-12-06 复核公开仓库和 GitHub 个人主页后，补入 iOS 限免和 AVScan。此次提供的 17 个域名均已收录。

来源为用户提供的域名与部署说明、[ice-a 的公开仓库列表](https://github.com/ice-a?tab=repositories)，以及实际请求得到的页面标题、内容和跳转结果。部署平台、IP 和 DNS 目标按用户原始说明保留，未逐项通过 DNS 查询重新验证。`createdAt` 表示本次清单条目的创建时间，不是站点上线时间。

## 主地址与别名

同一服务使用一个主地址，`www`、平台默认域名和已确认跳转的 Pages 地址保存在条目的 `description` 中。AV 服务和 AV API 用两个条目记录。这样既保留入口信息，也避免把同一服务重复展示为多个项目。

| 清单名称 | 主地址 | 别名、部署地址或核对说明 |
| --- | --- | --- |
| 爱喝水的木子 · 个人博客 | <https://020417.xyz> | 用户提供 <https://www.020417.xyz>、<https://less-is-more-cn.pages.dev>；当前内容为技术博客 |
| 人间使用手册 | <https://guide.020417.xyz> | <https://ice-a.github.io/fde-human-manual/> 本次跳转到主地址 |
| GitHub 日榜简报 | <https://info.020417.xyz> | <https://ice-a.github.io/fde-github-trading/> 本次跳转到主地址 |
| VPS 报价单 | <https://vps.020417.xyz> | <https://ice-a.github.io/fde-aff-vpsls/> 本次跳转到主地址 |
| 短链生成器 | <https://l.020417.xyz> | 用户提供的部署地址：<https://linklet-4jr.pages.dev> |
| 渡口 · 从这里去别处 | <https://nav.020417.xyz> | 用户提供的部署地址：<https://navcockpit.pages.dev> |
| MiSub · 订阅转换 | <https://sub.020417.xyz> | 用户提供的部署地址：<https://misub-eew9.pages.dev> |
| Sanyue ImgHub · 图床 | <https://img.020417.xyz> | 用户提供的部署地址：<https://cloudflare-imgbed-3om.pages.dev> |
| Waline 评论 API | <https://waline-api.020417.xyz> | 根路径返回 REST API 用途提示，未据此标记停用 |
| AV 服务 | <https://av.104303.xyz> | 本次返回 Vercel `404 DEPLOYMENT_NOT_FOUND`，待核对 |
| AV API | <https://av-api.104303.xyz> | 本次返回 Vercel `404 DEPLOYMENT_NOT_FOUND`，待核对 |
| Stock 服务 | <https://stock.hids.fun> | 用户提供 A 记录 `43.138.153.166`；本次 DNS 解析失败 |
| Yang 服务 | <https://yang.hids.fun> | 用户提供 A 记录 `43.128.102.120`；本次 DNS 解析失败 |
| Push 服务 | <https://push.hids.fun> | 用户提供 A 记录 `43.128.102.120`；本次 DNS 解析失败 |
| lideshan.cn 主站 | <https://lideshan.cn> | 用户提供 <https://www.lideshan.cn>、A 记录 `216.198.79.1`；本次 HTTPS 连接超时 |
| New API | <https://api.lideshan.cn> | 页面标题为 New API；用户提供 A 记录 `175.178.224.35` |
| 木子盘 | <https://pan.lideshan.cn> | 页面标题为「木子盘」；用户提供 A 记录 `175.178.224.35` |
| 服务器监控 · Beszel | <https://status.lideshan.cn> | 页面标题为 Beszel；用户提供 A 记录 `175.178.224.35`，监控产品待核对 |
| GitHub Pages 笔记 | <https://ice-a.github.io> | 当前为技术笔记博客，保留为独立入口 |
| Relay MCP · 项目介绍 | <https://ice-a.github.io/fde-tools-relay-mcp-agent/> | [仓库](https://github.com/ice-a/fde-tools-relay-mcp-agent) |
| Relay MCP · 工作台演示 | <https://ice-a.github.io/fde-tools-relay-mcp-agent/demo/> | 独立交互演示，使用虚构数据 |
| Session Bridge · 项目介绍 | <https://ice-a.github.io/fde-session/> | [仓库](https://github.com/ice-a/fde-session) |
| FDE 清单 · 项目介绍 | <https://ice-a.github.io/fde-todo/> | [仓库](https://github.com/ice-a/fde-todo) |
| Open Performance Ledger · 项目介绍 | <https://ice-a.github.io/fde-performance-system/> | [仓库](https://github.com/ice-a/fde-performance-system) |
| fde-clip · 离线剪贴板工具箱 | <https://ice-a.github.io/fde-clip/> | [仓库](https://github.com/ice-a/fde-clip) |
| Inkdown · 墨笺 | <https://ice-a.github.io/inkdown/> | [仓库](https://github.com/ice-a/inkdown) |
| iOS 限免 · 每日限免推送 | <https://ice-a.github.io/ios-deals/> | 2026-12-06 打开页面并核对标题。[仓库](https://github.com/ice-a/ios-deals) |
| AVScan · AV 识图 | <https://avscan.cc/> | 2026-12-06 打开页面并核对标题。[个人主页中的站点列表](https://github.com/ice-a/ice-a) |

2026-12-06 访问博客仓库列出的 Pages 地址 `https://ice-a.github.io/less_is_more_cn/` 时，GitHub Pages 返回 HTTP 404。当天仍可通过清单中的 `https://020417.xyz` 和 `https://ice-a.github.io` 访问技术笔记。[博客仓库](https://github.com/ice-a/less_is_more_cn)

## 与原说明的差异

- `020417.xyz` 当前展示个人技术博客，原说明为「主站（领航舱）」。
- `guide.020417.xyz` 当前标题为「人间使用手册」，对应 `fde-human-manual`，原说明为技术笔记。
- `vps.020417.xyz` 当前展示 VPS 报价单，对应 `fde-aff-vpsls`，按独立服务记录。
- `nav.020417.xyz` 当前标题为「渡口 · 从这里去别处」，原说明为领航舱导航站。未仅凭名称将其关联到某个仓库。
- `status.lideshan.cn` 当前标题为 Beszel，原说明为 Uptime Kuma，具体用途保留待核对标记。

## 状态与范围

`status: "active"` 表示清单中登记为在用，不代表实时在线探测成功。单次网络错误不会自动改变登记状态；有异常或说明冲突的地址使用「待核对」标签，并在备注中记录本次观察。调用方需要筛除待核对项时，可检查 `item.tags.includes('待核对')`。

Waline 的根路径返回接口提示，不等于评论 API 停用；Vercel 的 `DEPLOYMENT_NOT_FOUND` 则保留为部署异常线索。本次没有发送评论、生成短链、登录或调用其他写入接口。

GitHub 个人主页还列出 `home.020417.xyz`，但本次 DNS 解析失败，且不在用户提供的域名清单中，因此暂未加入正式数据。它保留在这里供后续确认。

核对公开仓库列表中可读到的仓库名对应的 Pages 根路径；部分页面已成功访问，其他返回 404 的候选路径未加入清单。这不表示这些仓库没有其他部署。未把 fork 的上游演示地址当作 ice-a 的部署，也未将仓库数量视为可用站点数量。

当前清单仅包含已提供或从公开页面确认的站点。订阅、eSIM、设备、银行卡仍可在后台添加；未提供的到期日全部留空，`examples/registry.json` 继续作为演示数据。
