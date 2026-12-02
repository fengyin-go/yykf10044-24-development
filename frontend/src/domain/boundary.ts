/**
 * 分区界址确认恢复 —— 测界复办领域模型与核定规则。
 *
 * 业务主线：
 * 1. 样地 A2 的原测界（R1，4 亩）撤回，旧凭据仍保留原位置与经手人（撤回证据留存）。
 * 2. 苗圃分区拿着「原 A2 4 亩 + B1 3 亩 = 7 亩」草稿提交时，未取得样地复办签认新测界的 A2 不能核定；
 *    B1 已确认的 3 亩按原样地独立有效。
 * 3. 测绘人经「测界复办入口」在手机本机登记新界桩位置与 4 亩实测结果（现场已保存），
 *    重开同一次复办单只能恢复同一条实录，不得新增第二条办理，也不得被后来批次覆盖经手人与位置。
 * 4. 只有经「样地复办签认」的新界桩实录（R2）才可计入待核 A2；本机保存、迟到旧凭据都不能替代签认。
 * 5. 分区按签认状态选择此刻应采用的界桩版，逐块核定并把「实际采用的原样地号 + 逐块结果」写回原待办。
 */

export const BOUNDARY_STORAGE_KEY = 'nursery-marker:boundary-recovery:v1'

export const PLOT_A2 = 'A2'
export const PLOT_B1 = 'B1'
export const ZONE_CODE = 'ZONE-A2B1'
export const ZONE_TODO_REG_NO = 'ZONE-TODO-A2B1'

/** 固定业务编号：整条复办链路使用稳定编号，便于证据链与验收核对。 */
export const OLD_VERSION_ID = 'CJ-A2-OLD-001' // A2 原测界凭据（R1，已撤回）
export const NEW_VERSION_ID = 'CJ-A2-R2-001' // A2 样地复办新界桩实录（R2）
export const RECOVERY_CASE_ID = 'RB-A2-2026-001' // 唯一一次复办办理单
export const WITHDRAWAL_EVIDENCE_ID = 'WD-A2-001' // 旧 A2 撤回证据
export const B1_CONFIRM_EVIDENCE_ID = 'QR-B1-001' // B1 原确认凭据

/** 与 data/seed.ts 中场景行的稳定 id 对齐。 */
export const PLOT_A2_ROW_ID = 101
export const PLOT_B1_ROW_ID = 102
export const ZONE_TODO_ROW_ID = 201

export type StakePoint = {
  code: string
  name: string
  position: string
  coordinate: string
}

export type Handler = {
  name: string
  org: string
  role: string
}

export type VersionStatus =
  | '原测界有效'
  | '已撤回'
  | '现场已保存'
  | '已签认'
  | '已核定采用'

export type BoundaryVersion = {
  id: string
  plotNo: string
  generation: 1 | 2
  basisKind: '原测界凭据' | '样地复办新界桩实录'
  areaMu: number
  stakes: StakePoint[]
  locationText: string
  /** 经手人：首次登记后锁定，恢复或后来批次都不得覆盖。 */
  handler: Handler
  measuredAt: string
  status: VersionStatus
  batchId: string
  createdAt: string
  savedAt?: string
  savedDevice?: string
  /** 样地复办签认（现场人提交核验）。 */
  signoff?: { signer: string; at: string; note?: string }
  /** 旧版撤回证据。 */
  withdrawal?: { at: string; operator: string; reason: string; evidenceId: string }
  /** 旧凭据迟到送达登记（只入证据链，不改变采用判定）。 */
  lateDelivery?: { at: string; channel: string; note: string }
  adoptedAt?: string
}

export type RecoveryCase = {
  id: string
  plotNo: string
  entryName: string
  createdAt: string
  updatedAt: string
  recordId: string
  reopenedCount: number
  lastReopenedAt?: string
  closedCount: number
  lastClosedAt?: string
}

export type PlotConfirmation = {
  plotNo: string
  areaMu: number
  evidenceId: string
  confirmedAt: string
  confirmer: string
  status: '已确认'
  basis: string
}

export type TodoLine = {
  plotNo: string
  claimedAreaMu: number
  draftBasis: string
}

export type LineDecision = {
  plotNo: string
  claimedAreaMu: number
  decision: '通过' | '不予核定' | '独立有效'
  adoptedAreaMu: number
  adoptedVersionId?: string
  adoptedBasis?: string
  basisState: string
  missingSignoffs: string[]
  reason: string
}

export type SubmissionKind = 'draft' | 'late-old' | 'final'

export type Submission = {
  id: string
  at: string
  kind: SubmissionKind
  label: string
  trigger: string
  decisions: LineDecision[]
  adoptedPlotNos: string[]
  adoptedTotalMu: number
  allPassed: boolean
  message: string
}

export type WritebackPerPlot = {
  plotNo: string
  result: string
  areaMu: number
  versionId?: string
}

export type Writeback = {
  at: string
  submissionId: string
  adoptedPlotNos: string[]
  perPlot: WritebackPerPlot[]
  totalAdoptedMu: number
  summary: string
  todoStatus: string
}

export type TimelineEvent = {
  at: string
  type: string
  text: string
  ref?: string
}

export type ZoneTodoState = {
  rowId: number
  code: string
  regNo: string
  title: string
  claimedTotalMu: number
  lines: TodoLine[]
  status: '草稿' | '已提交（部分核定）' | '已核定'
  submissions: Submission[]
  latestSubmissionId?: string
  writeback: Writeback | null
}

export type BoundaryState = {
  schema: 1
  seededAt: string
  operators: {
    surveyor: Handler
    fieldSigner: string
    zoneOfficer: string
  }
  versions: BoundaryVersion[]
  recoveryCase: RecoveryCase | null
  confirmations: Record<string, PlotConfirmation>
  zoneTodo: ZoneTodoState
  lateOldReceived: boolean
  timeline: TimelineEvent[]
  submissionSeq: number
}

export type FieldDraftInput = {
  handlerName: string
  handlerOrg?: string
  areaMu: string
  locationText: string
  stakes: StakePoint[]
  signer?: string
}

export type ActionOutcome = { ok: boolean; message: string }

/** 本地墙钟时间戳（YYYY-MM-DD HH:mm:ss），保证演示与验收看到的时间口径一致。 */
export function nowStamp(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`
}

export function fmtTime(value?: string): string {
  if (!value) return '—'
  return value
}

export function roundMu(value: number): number {
  return Math.round(value * 100) / 100
}

/* ------------------------------------------------------------------ */
/* 初始场景：A2 旧测界（未撤回的起点，撤回动作由验收脚本第一步执行）、 */
/* B1 原确认、A2+B1=7 亩原待办草稿。                                  */
/* ------------------------------------------------------------------ */

export function createSeedState(): BoundaryState {
  const oldA2: BoundaryVersion = {
    id: OLD_VERSION_ID,
    plotNo: PLOT_A2,
    generation: 1,
    basisKind: '原测界凭据',
    areaMu: 4,
    locationText:
      'A2 样地（苗圃甲片区西界）四至：东至 A2/B1 交界沟、南至苗圃围栏、西至排灌渠、北至林间小路；旧界桩 A2-J1～A2-J4 围合。',
    stakes: [
      { code: 'A2-J1', name: '西北角原界桩', position: '西界排灌渠与北界林间小路交点', coordinate: 'E116.2041 N39.9128' },
      { code: 'A2-J2', name: '东北角原界桩', position: '北界林间小路与 A2/B1 交界沟交点', coordinate: 'E116.2058 N39.9130' },
      { code: 'A2-J3', name: '东南角原界桩', position: 'A2/B1 交界沟与南界苗圃围栏交点', coordinate: 'E116.2059 N39.9114' },
      { code: 'A2-J4', name: '西南角原界桩', position: '南界苗圃围栏与西界排灌渠交点', coordinate: 'E116.2042 N39.9113' },
    ],
    handler: { name: '赵原', org: '苗圃测绘组（原测界）', role: '测界经手人' },
    measuredAt: '2026-08-18 10:20:00',
    status: '原测界有效',
    batchId: 'BATCH-A2-OLD-20260818',
    createdAt: '2026-08-18 10:20:00',
  }

  const b1Confirmation: PlotConfirmation = {
    plotNo: PLOT_B1,
    areaMu: 3,
    evidenceId: B1_CONFIRM_EVIDENCE_ID,
    confirmedAt: '2026-09-05 14:00:00',
    confirmer: '周圃（苗圃负责人）',
    status: '已确认',
    basis: 'B1 原样地界址与 3 亩面积原确认，含 B1-J1～B1-J3 界桩位置记录。',
  }

  return {
    schema: 1,
    seededAt: '2026-12-02 07:30:00',
    operators: {
      surveyor: { name: '陈复', org: '苗圃测绘组（复办）', role: '测绘人 / 复办经手人' },
      fieldSigner: '韩实（样地现场负责人）',
      zoneOfficer: '钱核（苗圃分区核定人）',
    },
    versions: [oldA2],
    recoveryCase: null,
    confirmations: { [PLOT_B1]: b1Confirmation },
    zoneTodo: {
      rowId: ZONE_TODO_ROW_ID,
      code: ZONE_CODE,
      regNo: ZONE_TODO_REG_NO,
      title: '原待办草稿：原 A2（4 亩）与 B1（3 亩）相加的 7 亩分区核定',
      claimedTotalMu: 7,
      lines: [
        { plotNo: PLOT_A2, claimedAreaMu: 4, draftBasis: `原 A2 测界 4 亩（${OLD_VERSION_ID}，撤回前凭据）` },
        { plotNo: PLOT_B1, claimedAreaMu: 3, draftBasis: `B1 已确认 3 亩（${B1_CONFIRM_EVIDENCE_ID}）` },
      ],
      status: '草稿',
      submissions: [],
      writeback: null,
    },
    lateOldReceived: false,
    submissionSeq: 0,
    timeline: [
      {
        at: '2026-08-18 10:20:00',
        type: '原测界',
        text: `A2 原测界完成并登记 4 亩：旧界桩 A2-J1～A2-J4 的位置与经手人赵原入册，凭据 ${OLD_VERSION_ID}。`,
        ref: OLD_VERSION_ID,
      },
      {
        at: '2026-09-05 14:00:00',
        type: '原确认',
        text: `B1 原样地 3 亩经周圃确认（${B1_CONFIRM_EVIDENCE_ID}），此后按原样地独立有效。`,
        ref: B1_CONFIRM_EVIDENCE_ID,
      },
      {
        at: '2026-11-28 16:00:00',
        type: '原待办',
        text: `苗圃分区建立原待办 ${ZONE_TODO_REG_NO}：拿着原 A2 与 B1 相加的 7 亩草稿等待分区界址核定。`,
        ref: ZONE_TODO_REG_NO,
      },
      {
        at: '2026-12-02 08:10:00',
        type: '复办入口',
        text: '样地登记补齐「分区界址确认恢复」：新增测界复办入口，测绘人手机重开可恢复同一次测界现场稿。',
      },
    ],
  }
}

/* ------------------------------------------------------------------ */
/* 核定规则：此刻应采用哪一版界桩、还缺哪项签认。                      */
/* ------------------------------------------------------------------ */

export function findVersion(state: BoundaryState, id: string): BoundaryVersion | undefined {
  return state.versions.find((item) => item.id === id)
}

/** A2 的逐块核定结论：只有已样地复办签认的 R2 才能通过。 */
export function evaluateA2(state: BoundaryState): LineDecision {
  const next = findVersion(state, NEW_VERSION_ID)
  const old = findVersion(state, OLD_VERSION_ID)

  if (next?.signoff && (next.status === '已签认' || next.status === '已核定采用')) {
    return {
      plotNo: PLOT_A2,
      claimedAreaMu: 4,
      decision: '通过',
      adoptedAreaMu: roundMu(next.areaMu),
      adoptedVersionId: next.id,
      adoptedBasis: `样地复办新界桩实录 ${next.id}（${next.basisKind}）；经手人 ${next.handler.name}；${next.signoff.signer} 已于 ${fmtTime(next.signoff.at)} 完成样地复办签认。`,
      basisState: next.status,
      missingSignoffs: [],
      reason: `已取得经样地复办签认的新界桩实录，按实际实测 ${roundMu(next.areaMu)} 亩计入待核 A2；新旧两版虽同为 4 亩，采用依据是 R2 复办版而非撤回的 R1。`,
    }
  }

  const missingSignoffs: string[] = []
  let reason = '未取得新测界的 A2 不能核定：只有经样地复办签认的新界桩实录才可计入待核 A2。'

  if (next && next.status === '现场已保存') {
    missingSignoffs.push('样地复办签认：现场人从样地重开、恢复原复办界桩实录并提交核验')
    reason += ` 新界桩实录 ${next.id} 已登记到本机（实测 ${roundMu(next.areaMu)} 亩、经手人 ${next.handler.name}、${next.stakes.length} 个新界桩），但状态仅为「现场已保存」；现场保存不能替代签认。`
  } else if (!next) {
    missingSignoffs.push('测界复办现场登记（新界桩位置 + 4 亩实测）')
    missingSignoffs.push('样地复办签认（现场人提交核验）')
    reason += ' 尚未经原复办入口登记新界桩实录。'
  }

  if (old?.withdrawal) {
    reason += ` 旧 A2 测界 ${roundMu(old.areaMu)} 亩（${old.id}）已于 ${fmtTime(old.withdrawal.at)} 撤回，撤回证据 ${old.withdrawal.evidenceId}；旧凭据原位置与经手人 ${old.handler.name} 仍保留，但不得作为核定依据。`
  } else if (old) {
    reason += ` 旧凭据 ${old.id} 是撤回前的原测界，按分区界址确认恢复流程不能继续跟着撤回前面积计算。`
  }

  if (old?.lateDelivery) {
    reason += ' 迟到的旧 A2 测界资料只登记进证据链，收到旧凭据同样不能替代样地复办签认。'
  }

  return {
    plotNo: PLOT_A2,
    claimedAreaMu: 4,
    decision: '不予核定',
    adoptedAreaMu: 0,
    basisState: next ? next.status : '无复办实录',
    missingSignoffs,
    reason,
  }
}

/** B1 的结论：原确认一直独立有效。 */
export function evaluateB1(state: BoundaryState): LineDecision {
  const confirmation = state.confirmations[PLOT_B1]
  return {
    plotNo: PLOT_B1,
    claimedAreaMu: 3,
    decision: '独立有效',
    adoptedAreaMu: confirmation?.areaMu ?? 3,
    adoptedVersionId: confirmation?.evidenceId ?? B1_CONFIRM_EVIDENCE_ID,
    adoptedBasis: `B1 原样地原确认 ${confirmation?.evidenceId ?? B1_CONFIRM_EVIDENCE_ID}（${confirmation?.confirmer ?? '周圃'}，${fmtTime(confirmation?.confirmedAt)}）`,
    basisState: '已确认',
    missingSignoffs: [],
    reason: 'B1 已确认的 3 亩仍按原样地独立有效，不随 A2 撤回、A2 复办或旧凭据迟到而变化。',
  }
}

export function evaluateLine(state: BoundaryState, plotNo: string): LineDecision {
  return plotNo === PLOT_A2 ? evaluateA2(state) : evaluateB1(state)
}

export function buildSubmission(
  state: BoundaryState,
  kind: SubmissionKind,
  label: string,
  trigger: string,
  at: string,
  id: string,
): Submission {
  const decisions = state.zoneTodo.lines.map((line) => evaluateLine(state, line.plotNo))
  const adopted = decisions.filter((item) => item.decision !== '不予核定')
  const adoptedPlotNos = adopted.map((item) => item.plotNo)
  const adoptedTotalMu = roundMu(adopted.reduce((sum, item) => sum + item.adoptedAreaMu, 0))
  const a2 = decisions.find((item) => item.plotNo === PLOT_A2)
  const b1 = decisions.find((item) => item.plotNo === PLOT_B1)
  const allPassed = !!a2 && a2.decision === '通过' && !!b1 && b1.decision !== '不予核定'

  let message: string
  if (allPassed) {
    message =
      `逐块核定通过：A2 采用已签认的复办界桩版 ${a2?.adoptedVersionId}（${a2?.adoptedAreaMu} 亩），` +
      `B1 采用原确认 ${b1?.adoptedVersionId}（${b1?.adoptedAreaMu} 亩，独立有效）；` +
      `实际采用的原样地号：${adoptedPlotNos.join('、')}，核定合计 ${adoptedTotalMu} 亩。`
  } else {
    const parts: string[] = []
    parts.push(`本次逐块核定只核 B1 的 ${b1?.adoptedAreaMu ?? 3} 亩（${b1?.adoptedVersionId}，按原样地原确认独立有效）`)
    if (a2?.decision === '不予核定') {
      parts.push(`A2 的 ${a2.claimedAreaMu} 亩逐块结论为「不予核定」：${a2.reason}`)
    }
    parts.push(`实际采用的原样地号：${adoptedPlotNos.join('、') || '无'}；合计采用 ${adoptedTotalMu} 亩；旧 7 亩草稿不能整体核定。`)
    message = parts.join('。')
  }

  return {
    id,
    at,
    kind,
    label,
    trigger,
    decisions,
    adoptedPlotNos,
    adoptedTotalMu,
    allPassed,
    message,
  }
}

export function toWriteback(state: BoundaryState, submission: Submission, todoStatus: Writeback['todoStatus']): Writeback {
  return {
    at: submission.at,
    submissionId: submission.id,
    adoptedPlotNos: submission.adoptedPlotNos,
    perPlot: submission.decisions.map((decision) => ({
      plotNo: decision.plotNo,
      result:
        decision.decision === '不予核定'
          ? `不予核定（主张 ${decision.claimedAreaMu} 亩；${decision.missingSignoffs.join('；') || '缺少新测界签认'}）`
          : `${decision.decision}：按${decision.adoptedVersionId}核定 ${decision.adoptedAreaMu} 亩`,
      areaMu: decision.adoptedAreaMu,
      versionId: decision.adoptedVersionId,
    })),
    totalAdoptedMu: submission.adoptedTotalMu,
    summary: submission.message,
    todoStatus,
  }
}

/** 分区页顶部「此刻判定」面板数据。 */
export function adoptionStatus(state: BoundaryState) {
  const a2 = evaluateA2(state)
  const b1 = evaluateB1(state)
  const next = findVersion(state, NEW_VERSION_ID)
  const old = findVersion(state, OLD_VERSION_ID)

  let a2Headline: string
  if (a2.decision === '通过' && a2.adoptedVersionId) {
    a2Headline = `此刻应采用 A2 界桩版：${a2.adoptedVersionId}（R2 复办新界桩版，${a2.adoptedAreaMu} 亩，已样地复办签认）`
  } else if (next?.status === '现场已保存') {
    a2Headline = `此刻尚无可采用的 A2 界桩版：R2 实录 ${NEW_VERSION_ID} 仅本机保存、未签认；旧 R1 ${OLD_VERSION_ID} 已撤回不得采用`
  } else if (old?.withdrawal) {
    a2Headline = `此刻应采用的 A2 界桩版：无；旧 R1 ${OLD_VERSION_ID} 已撤回（证据 ${WITHDRAWAL_EVIDENCE_ID}），新 R2 尚未登记签认`
  } else {
    a2Headline = `此刻应采用的 A2 界桩版：无；须先经测界复办入口登记并完成样地复办签认`
  }

  const missingText = a2.missingSignoffs.length
    ? `还缺签认：${a2.missingSignoffs.join('；')}`
    : '签认齐全：样地复办签认已完成，A2 可计入待核并参与最终 7 亩核定。'

  return { a2, b1, a2Headline, missingText, next, old }
}
