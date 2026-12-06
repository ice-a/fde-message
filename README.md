# 物记 Wuji

用一份公开 Gist 管理站点、订阅、设备和银行账户的持有信息。Vue 3 + TypeScript + Vite 纯前端应用，无需数据库或后端，构建后可部署到静态托管平台。

## 本地运行

需要 Node.js 22.12+ 或较新的 LTS 版本。

```sh
npm install
```

项目根目录已提供 `.env`。如果是新拉取的代码，先复制 `.env.example` 为 `.env`：macOS/Linux 使用 `cp .env.example .env`，PowerShell 使用 `Copy-Item .env.example .env`。填写下面的环境变量后执行 `npm run dev`。

浏览器打开终端显示的本地地址。默认首页是公开展示页，访客可以搜索、筛选、访问站点和读取 JSON，没有编辑功能。未配置 Gist 时展示明确标记的演示内容。

点击右上角「管理入口」（`#admin`），输入环境变量中设置的管理密码进入后台。全部配置留空时，可以先在本地设置密码，连接或创建公开 Gist，再导出 `.env`。选择「创建我的清单」后可从空白清单开始。示例内容不会自动发布。

```sh
npm run build
npm run preview
```

`build` 先进行 TypeScript 检查，再生成 `dist/`。把 `dist/` 部署到 GitHub Pages、Cloudflare Pages、Netlify 或 Vercel 等静态托管平台即可。Vite 使用相对资源路径，支持部署到子目录；无需 SPA 路由重写。生产环境使用 HTTPS，不要通过 `file://` 打开。

## 环境变量

本地配置保存在项目根目录 `.env`，线上配置填写到平台的**构建环境变量**中。变量名保持下表原样，不要添加 `VITE_` 前缀。`.env` 已被 `.gitignore` 忽略，仓库只保留不含实际配置的 `.env.example`。

| 变量 | 用途 | 默认值或要求 |
| --- | --- | --- |
| `WUJI_GIST_ID` | 固定的公开 Gist ID | 填写 Gist 地址末尾的十六进制 ID，不是完整 URL；留空用于本地初始化 |
| `WUJI_GIST_FILENAME` | Gist 内的文件名，支持内容为清单 JSON 的 `.json` 或 `.txt` 文件 | `registry.json` |
| `WUJI_ADMIN_PASSWORD` | 后台登录密码，用于构建时加密 Token | 12–256 个字符；启用密码后台时填写 |
| `WUJI_GITHUB_TOKEN` | 具有 Gists 读写权限的 GitHub Token | 与管理密码同时填写；只用于构建时生成密文 |
| `WUJI_ADMIN_CONFIG` | 后台导出的 Base64 加密配置 | 可替代密码和 Token；使用时将上面两个变量清空或删除 |

已有 Gist 时，最直接的配置方式是填写下面四项。示例中的占位文字须替换为自己的值：

```dotenv
WUJI_GIST_ID=你的Gist十六进制ID
WUJI_GIST_FILENAME=registry.json
WUJI_ADMIN_PASSWORD="替换为至少12个字符的独立密码"
WUJI_GITHUB_TOKEN=你的GitHubToken
WUJI_ADMIN_CONFIG=
```

如果不希望在部署平台保存明文管理密码和 Token，可先在本地后台设置密码、连接 Gist，然后在「清单设置」点击「导出环境变量」。将下载的 `wuji.env` 重命名为项目根目录的 `.env`，或将其中的变量填入部署平台。其中 `WUJI_ADMIN_CONFIG` 是加密配置，与 `WUJI_GIST_ID`、文件名绑定，更换目标后需重新导出。两种配置方式不能混用。

只设置 `WUJI_GIST_ID` 和文件名时，页面仅提供公开展示，访客无法初始化管理员。设置密码但不设置 Token 时，可以登录和整理草稿，发布时仍需补填 Token。设置 Token 却不设置密码、Gist ID 格式错误或加密配置不匹配时，开发启动或构建会报错。

环境变量在开发启动或构建时读取。平台环境变量优先于 `.env`；`.env.production` 中的同名值优先于 `.env`。修改本地 `.env` 后重启开发服务器，修改线上变量后重新构建部署。`npm run preview` 预览已有产物，不重新读取配置生成密文。只修改静态服务器或容器的运行时环境变量，不会改变已经生成的网页。

Vite 会展开 `.env` 中的 `$变量`；本地密码包含字面量 `$` 时写为 `\$`。通过平台控制台或系统环境变量传值时使用原值。后台导出的 Base64 配置不含 `$`，可直接粘贴。

构建过程将 Gist 目标和密码加密后的 Token 写入 `dist/site-config.json`。明文密码和 Token 不会进入前端 JavaScript 或该 JSON；`.env` 本身不复制到 `dist/`。不要把密码或 Token 改名为 `VITE_*`，因为这个前缀会向浏览器公开变量。构建环境有权读取输入的凭据，请只在受信任的构建环境中使用。

### Vercel

1. 导入项目，Framework Preset 选择 **Vite**；Build Command 为 `npm run build`，Output Directory 为 `dist`。
2. 打开项目的 **Settings → Environment Variables**，逐项添加 `WUJI_` 变量；值填写原始内容，不额外包裹引号。
3. 选择变量作用的 **Production**、**Preview** 或 **Development** 环境。正式站点至少配置 Production；预览部署需要单独勾选 Preview。
4. 将密码和 Token 标记为敏感变量（如平台提供此选项），或只填写导出的 `WUJI_ADMIN_CONFIG`。
5. 保存后创建新部署或执行 **Redeploy**，旧部署不会自动更新。

### Cloudflare Pages

1. 通过 Git 集成创建 Pages 项目，构建命令设为 `npm run build`，构建输出目录设为 `dist`。
2. 打开 **Workers & Pages → 你的 Pages 项目 → Settings** 中的 **Variables and Secrets / Environment variables**。
3. 在 Production 的构建环境变量中逐项添加 `WUJI_` 变量；Preview 使用自己的配置。密码和 Token 选择加密或 Secret 类型，并确认在构建阶段可用。
4. 重新运行部署，让构建读取新变量。只配置 Pages Functions 的运行时绑定不够；本项目没有 Functions。

如果使用 Direct Upload 手动上传 `dist/`，应在本地 `.env` 配好后先执行 `npm run build`，上传后平台不会再次替你构建。

### Netlify

1. 导入项目，Build command 设为 `npm run build`，Publish directory 设为 `dist`。
2. 打开 **Project configuration → Environment variables**，添加或从 `.env` 导入 `WUJI_` 变量。
3. 确保变量包含 **Builds** 作用域，并选择 Production、Deploy Previews 等需要的部署上下文。密码和 Token 使用敏感变量选项。
4. 触发新部署，使配置进入新的构建产物。不要把明文密码或 Token 写入提交到仓库的 `netlify.toml`。

### GitHub Pages

[`Deploy Pages` 工作流](.github/workflows/pages.yml) 将 `master` 分支的构建产物部署到 [物记站点](https://ice-a.github.io/fde-message/)。默认读取 [现有 Gist](https://gist.github.com/ice-a/a4aac86e3575ecbad80dfa23b562d7ab) 中的 `gistfile1.txt`，该文件内容为清单 JSON。

1. 在仓库的 **Settings → Pages → Build and deployment** 中选择 **GitHub Actions**。
2. 如需更换数据源，在 **Settings → Secrets and variables → Actions → Variables** 中同时设置 `WUJI_GIST_ID` 和 `WUJI_GIST_FILENAME`。
3. 如需启用在线编辑后台，在同一页面的 **Secrets** 中添加 `WUJI_ADMIN_PASSWORD` 和 `WUJI_GITHUB_TOKEN`，或只添加从后台导出的 `WUJI_ADMIN_CONFIG`。
4. 推送到 `master`，或在 **Actions → Deploy Pages** 中手动运行工作流。

`WUJI_GITHUB_TOKEN` 需要自行创建具有 Gists 权限的 PAT，不能直接替换成 Actions 内置的 `GITHUB_TOKEN`。修改仓库变量或 Secret 后，手动运行 workflow 或重新运行构建部署。

### 自建静态服务器、Docker 与手动上传

在本地或 CI 中通过 `.env` 或构建进程环境变量运行 `npm ci`、`npm run build`，然后只部署 `dist/` 到 Nginx、对象存储或其他静态服务。不要上传项目根目录的 `.env`。Docker 部署也需在构建阶段提供配置；容器启动时传入 `-e WUJI_GIST_ID=...` 不会重写已有 `dist/`。

平台配置参考：[Vite 环境变量](https://vite.dev/guide/env-and-mode)、[Vercel 环境变量](https://vercel.com/docs/environment-variables/managing-environment-variables)、[Cloudflare Pages 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/)、[Netlify 构建环境变量](https://docs.netlify.com/build/configure-builds/environment-variables/)、[GitHub Actions 变量](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables)、[GitHub Pages workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 创建公开 Gist

根目录的 `registry.json` 收录了 ice-a 的 28 个站点入口。别名、部署地址、来源及访问情况见 [站点核对记录](docs/site-inventory.md)。`examples/registry.json` 是演示数据。

使用这份站点清单时，在后台打开「JSON 数据 → 导入数据」，上传根目录的 `registry.json`，再选择「校验并导入草稿」。导入会替换当前草稿，已有数据可先导出备份。连接已有 Gist 后选择「发布修改」；尚未创建 Gist 时，按下列步骤创建。导入只更新本地草稿，发布后才会更新公开页面和其他项目读取的固定 Gist 地址。

1. 在应用中创建个人清单并添加条目；先用「JSON 数据」检查即将公开的内容。
2. 在 GitHub 设置中创建 Personal Access Token。Fine-grained Token 选择账户级 `Gists: Read and write` 权限；Classic Token 选择 `gist` scope。
3. 选择「连接 GitHub Gist → 创建公开 Gist」，填写 Token，保留文件名 `registry.json`。
4. 选择「创建并发布公开 Gist」。成功后，应用会记住 Gist ID、文件名和同步基线。
5. 在「JSON 数据 → 项目接入」中复制固定 JSON 地址。
6. 在「清单设置 → 公开页面与管理密码」中导出环境变量，将下载的内容保存到项目根目录 `.env`，或填入部署平台的构建环境变量中，重新构建部署。

也可以先在 GitHub 创建公开 Gist，把根目录 `registry.json` 的内容保存为同名文件，再在应用中连接已有 Gist。需要体验演示数据时可使用 `examples/registry.json`。已有文件必须是有效的 schemaVersion 1 JSON，不能是空文件或其他格式。

创建和发布需要 Token；公开清单读取不需要 Token。成功连接或发布后，Token 用管理密码加密保存；下载站点配置时会同步当前 Gist 和 Token 的加密配置。明文 Token 仅保留在已解锁页面的内存中，不写入草稿、`sessionStorage`、清单 JSON 或 Gist 内容。所有带 Token 的请求都发往 `https://api.github.com/gists`；读取 Raw 文件时不携带 Token。

公开 Gist 的内容与历史版本均可能被他人读取或保存。银行条目只记录名称、服务商、持有状态等公开信息；请勿添加卡号、CVV、密码、验证码、eSIM 激活码或账户凭据。误发布敏感信息后，仅修改当前 JSON 不能清除已经产生的泄露。

## 公开页面与密码后台

- 首页 `/`：匿名读取配置中的公开 Gist，只展示已经发布的数据。本地未发布草稿不会出现在公开页。
- 管理入口 `/#admin`：输入正确密码后进入后台，可以编辑、记录续费、导入 JSON 和发布修改。退出或刷新页面后需要重新输入密码。
- 通过环境变量配置 Gist 和密码后，首次部署即可跨设备读取同一 Gist、使用同一密码。若先在本地页面初始化，须导出 `.env` 并重新构建部署。

`site-config.json` 由构建过程生成，不再手动维护 `public/site-config.json`。从旧版升级时，删除以前复制到 `public/` 的同名配置文件，并改用 `.env`。已部署的配置优先于浏览器本地配置。更换 Gist、文件名、密码或 Token 后需更新环境变量并重新构建部署；日常修改清单内容只需发布到 Gist，无需重新构建网页。断开本机 Gist 连接保留公开展示目标，移除本机 Token 不会撤销已部署的凭据；撤销发布权限应在 GitHub 撤销旧 Token，再更新部署配置。

密码通过 PBKDF2-SHA256（600,000 次）派生不可导出的 AES-256-GCM 密钥。每次加密使用新的随机向量，密文绑定 Gist ID 和文件名。正确密码才能在浏览器中解密发布凭据，实际写入权限由 GitHub 验证。Token 和密钥不会通过“已登录”标志持久化。

这是纯前端的密码解锁方案，没有服务端会话认证。网页代码和加密配置可被下载，密码强度决定离线猜测的成本，因此应使用独立的长密码。公开展示的信息本身不受管理密码保护。忘记密码时，建议在 GitHub 撤销旧 Token，清空 `WUJI_ADMIN_CONFIG`，设置新的密码和 Token，再重新构建部署；无法从密文找回旧密码。

配置加载失败或格式无效时会显示错误，不会退回未设密码的初始化界面。若只想部署展示页，设置有效的 `WUJI_GIST_ID`、`WUJI_GIST_FILENAME`，其余配置留空即可；该站点不开放后台初始化。

## 固定地址与同步

固定 Raw 地址的形式为：

```text
https://gist.githubusercontent.com/用户名/GIST_ID/raw/registry.json
```

持续更新同一个 Gist 的同一个文件，地址就保持不变。不要使用带提交哈希的 `raw/版本号/registry.json` 地址，那会固定到历史内容。删除后重建 Gist 会产生新 ID，修改文件名也会改变读取地址。

编辑操作先保存到浏览器本地草稿。「发布修改」会更新已连接 Gist；「拉取」会用远端内容替换本地草稿。导入 JSON 也会替换草稿。执行替换前可先导出 JSON 备份。

发布前会比较远端文件与上次读取时的原始内容。发现修改冲突后，默认停止写入；可拉取远端，或显式勾选覆盖确认后再发布。检查与写入之间仍存在短暂竞争窗口，因此不适合多端同时编辑同一文件。Gist 中其他文件不会被覆盖。

Raw 内容可能有缓存。对更新时效要求较高时，可以读取：

```text
GET https://api.github.com/gists/GIST_ID
```

从 `files["registry.json"].content` 解析 JSON；如果 `truncated === true`，再读取对应的 `raw_url`。API 有请求额度限制，调用方应设置缓存和失败恢复。管理端对网络错误、Token 失效、无权限、找不到文件和额度耗尽会显示错误，并保留草稿。

## 其他项目接入

将 `public/registry-client.js` 复制到需要读取清单的项目，作为 ES module 使用。构建产物也会包含该文件，可自行托管。

```js
import {
  fetchRegistry,
  getActiveSites,
  getDueItems,
} from './registry-client.js'

const registry = await fetchRegistry(
  'https://gist.githubusercontent.com/用户名/GIST_ID/raw/registry.json',
)

const sites = getActiveSites(registry)
const reminders = getDueItems(registry)
const next30Days = getDueItems(registry, { days: 30 })

console.log(sites, reminders, next30Days)
```

`getActiveSites` 只返回状态为 `active` 且 URL 为 HTTP(S) 的站点。`getDueItems` 返回达到提醒条件的条目，附加 `daysLeft` 和 `overdue` 字段，并按到期顺序排列。已过期条目仍会返回；`paused` 和 `archived` 不产生提醒。默认采用各条目的 `reminderDays`，也可传入统一的 `days`。

渲染来自公开 JSON 的字符串时，应使用框架的文本插值或 `textContent`，不要直接拼接为 HTML。

## JSON 数据约定

完整示例见 `examples/registry.json`，JSON Schema 见 `public/registry.schema.json`。

```json
{
  "schemaVersion": 1,
  "title": "我的公开清单",
  "updatedAt": "2026-12-05T00:00:00.000Z",
  "items": [
    {
      "id": "chatgpt-plus",
      "category": "subscription",
      "name": "ChatGPT Plus",
      "status": "active",
      "expiresOn": "2027-01-05",
      "reminderDays": 7,
      "billingCycle": "monthly",
      "autoRenew": true
    }
  ]
}
```

| 字段                                | 约定                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `schemaVersion`                     | 当前为 `1`，不兼容版本会拒绝导入                                        |
| `id`                                | 每个条目的稳定、唯一标识；名称变化时保留 ID                             |
| `category`                          | `site`、`subscription`、`device`、`bank`                                |
| `status`                            | `active` 使用中、`paused` 已停用、`archived` 已归档                     |
| `provider` / `description` / `tags` | 服务商、公开备注和标签                                                  |
| `url`                               | 可选 HTTP(S) 链接，不允许内嵌用户名和密码                               |
| `expiresOn`                         | `YYYY-MM-DD` 日期，空字符串表示未设置；可用于订阅到期、保修或卡片有效期 |
| `reminderDays`                      | 提前多少天进入提醒，`0`–`365`，默认 `7`                                 |
| `cost` / `currency`                 | 可选费用；支持 `CNY`、`USD`、`HKD`、`EUR`、`GBP`、`JPY`                 |
| `billingCycle`                      | `monthly`、`quarterly`、`yearly`、`once`                                |
| `autoRenew`                         | 是否已开启自动续费，仅作记录，不会执行扣费                              |
| `model` / `acquiredOn`              | 设备型号、购入日期                                                      |
| `createdAt` / `updatedAt`           | ISO 8601 时间戳                                                         |

根对象必填 `schemaVersion` 和 `items`；每项必填 `id`、`category`、`name`。管理端会补齐可选默认值，只发布已知字段。文件最大 1 MB，最多 1000 个条目；导入会校验日期、重复 ID、枚举、费用、标签及 URL。

## 到期与提醒的边界

日期按照查看者设备的本地日历日期比较，按 UTC 日期序号计算天数，避免夏令时导致一天偏差。到期当天显示「今天到期」，到期之后仍保留提醒。不同币种的月均费用分别展示，不做隐含汇率换算。

「记录续费」只更新 JSON 中的到期日，不代表完成付款。按月、季、年顺延，月底会对齐目标月份的最后一天；过期订阅顺延到未来一期。一次性套餐需要手动设置新的到期日。

页面打开时每 30 秒刷新日期。纯前端页面关闭后不会继续运行提醒任务；可导出 `.ics` 日历，导入 Apple 日历或 Google 日历，由日历软件执行通知。导出的日历是快照，修改到期日后需重新导入或更新，重复导入的合并行为取决于日历客户端。

站点「使用中」代表手动记录的状态。浏览器受跨域策略限制，应用不会把跨域请求失败误判为站点下线。若需要自动检查是否仍可访问，可另加 GitHub Actions、Uptime Kuma 或外部定时任务来更新状态。

## 项目结构

```text
src/App.vue                  公开页、密码登录与后台入口
src/AdminWorkspace.vue       管理界面与编辑、发布流程
src/components/              展示页、密码表单、弹窗与编辑组件
src/lib/access.ts            加密配置、解锁与退出状态
src/lib/access-crypto.ts     密钥派生、加密与配置校验
src/lib/model.ts             数据模型、校验、到期与续期计算
src/lib/github.ts            Gist 创建、读取、更新及冲突检查
src/lib/store.ts             本地草稿与同步状态
src/lib/calendar.ts          日历导出
public/registry-client.js    其他项目使用的无依赖读取模块
public/registry.schema.json  数据结构约定
build/site-config.ts        读取环境变量并生成加密配置
.env.example                环境变量模板（.env 不提交仓库）
dist/site-config.json        自动生成的公开目标和加密发布凭据
examples/registry.json       可导入的示例清单
registry.json                ice-a 的实际站点清单
docs/site-inventory.md       站点来源、别名与核对记录
```

GitHub API 行为与权限以 [GitHub Gists 官方文档](https://docs.github.com/en/rest/gists/gists) 为准。界面图标来自 Lucide，GitHub 标记来自 Primer Octicons，见 `THIRD_PARTY_NOTICES.md`。
