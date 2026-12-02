# 苗木标记本

育苗技术员在田间离线标记苗木生长、虫害观测和土壤样本，回到网络后核对本机留存记录。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 样地登记 | `plot` | 样地 | 样地编号、地理位置、面积亩数 |
| 苗木标记 | `seedling` | 苗木 | 苗木编号、树种名称、种植日期 |
| 生长记录 | `growth` | 生长记录 | 记录日期、株高变化、胸径变化 |
| 虫害观测 | `pest` | 虫害观测 | 观测日期、虫害种类、危害等级 |
| 土壤样本 | `soil` | 土壤样本 | 采样日期、采样深度、酸碱度pH |
| 现场拍照 | `photo` | 现场拍照 | 拍摄日期、拍摄对象、照片描述 |
| 浇水日志 | `water` | 浇水日志 | 浇水日期、浇水量升、浇水方式 |
| 施肥记录 | `fertilizer` | 施肥记录 | 施肥日期、肥料种类、施用量克 |
| 移栽记录 | `transplant` | 移栽记录 | 移栽日期、移出样地、移入样地 |
| 死亡报告 | `death` | 死亡报告 | 死亡日期、死亡原因、处置方式 |
| 树种目录 | `species` | 树种 | 树种名称、科属分类、适宜土壤 |
| 供苗记录 | `supplier` | 供苗记录 | 供应商名称、供苗批次、供苗数量 |
| 苗圃分区 | `zone` | 苗圃分区 | 分区编号、分区面积、灌溉方式 |
| 气候记录 | `climate` | 气候记录 | 记录日期、最高温度、最低温度 |
| 修剪记录 | `pruning` | 修剪记录 | 修剪日期、修剪类型、修剪强度 |
| 支撑桩 | `stake` | 支撑桩 | 桩体编号、安装日期、桩体材质 |
| 覆根记录 | `mulch` | 覆根记录 | 覆根日期、覆盖材料、覆盖厚度 |
| 根系检查 | `root` | 根系检查 | 检查日期、根系深度、须根密度 |
| 冠幅测量 | `canopy` | 冠幅测量 | 测量日期、东西冠幅、南北冠幅 |
| 采种记录 | `seed` | 采种记录 | 采集日期、母树编号、种子数量 |

## 分区界址确认恢复（测界复办）

`样地登记(plot)` 与 `苗圃分区(zone)` 之间新增一条跨模块链路，业务规则全部在
`frontend/src/domain/boundary.ts`（纯领域规则/种子/核定结论）与
`frontend/src/api/boundary-service.ts`（localStorage 持久化、动作、跨页联动、写回原待办）中：

- 场景种子：样地 `A2`（原测界 R1 `CJ-A2-OLD-001`，4 亩，旧界桩 `A2-J1～J4`，经手人赵原，撤回证据 `WD-A2-001`）、
  样地 `B1`（原确认 `QR-B1-001`，3 亩，周圃确认，独立有效）；分区原待办 `ZONE-A2B1`（zone 行 id 201，
  「原 A2 4 亩 + B1 3 亩 = 7 亩」草稿）。
- 手机复办页路由 `/field/A2`（`src/views/FieldRecoveryView.vue`）：从样地页「测界复办入口」进入；
  登记新界桩位置与实测 4 亩到本机后显示「现场记录已保存」；关屏/刷新/重开都经同一张办理单
  `RB-A2-2026-001` 恢复同一条 R2 实录 `CJ-A2-R2-001`，不新增第二条办理，经手人与位置不被后来批次覆盖；
  只有点「样地复办签认 · 提交核验」后 R2 才变为「已签认」。
- 分区核定台路由 `/zone-boundary`（`src/views/ZoneReviewView.vue`）：
  - 顶部「此刻应采用的界桩版 ＆ 还缺哪项签认」实时给出采用版本与签认缺口；
  - 「提交旧 7 亩草稿」「登记迟到的旧 A2 依据并重新核对」「核定最终 7 亩」三个动作；
  - 规则：未取得已签认 R2 的 A2 一律「不予核定」，旧 R1 已撤回、迟到旧凭据只入证据链，均不能替代签认；
    B1 的 3 亩始终独立通过。草稿/迟到阶段结果恒为「仍只核 B1 的 3 亩」；R2 签认后最终核定 A2 4 + B1 3 = 7 亩；
  - 每次提交的逐块结论与「实际采用的原样地号、逐块核定结果、合计亩数」写回 zone#201 行
    （`nursery-marker:entries` 的 `逐块核定结果` 等字段与「附注」），并在页面展开新旧两个同为 4 亩的
    A2 版本卡、原撤回证据、迟到登记、签认/采用记录与 B1 原确认，以及全链路时间线。
- 通用工作台联动：样地 A2 行的「撤回记录」会落撤回证据并保留旧凭据；分区 ZONE-A2B1 行的
  「提交确认」即提交旧草稿并写回，未签认时「确认分区」会被规则拦截（不会误置为已确认）。
- 持久化键：`nursery-marker:boundary-recovery:v1`（链路状态）与 `nursery-marker:entries`（通用登记行写回）；
  每次动作都从 localStorage 读最新状态再写回，并监听 `storage` 事件，两个分区页面同时操作也不丢更新。
  浏览器控制台可用 `window.__BOUNDARY__` 直接调用 `snapshot/enterRecovery/saveFieldRecord/signoffRecovery/
  submitZoneDraft/receiveLateOldBasis/verifyFinal/resetScenario`；分区台「重置演练数据」或
  `resetModule('plot' | 'zone')` 可恢复整套起点。

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `nursery-marker:entries` 这一项，或调用 `resetModule(模块)`。
