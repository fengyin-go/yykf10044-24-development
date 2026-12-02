import { listRows, resetRows, saveRows } from '@/data/local-store'
import { SEED_ROWS } from '@/data/seed'
import type { EntryRow } from '@/data/types'
import {
  BOUNDARY_STORAGE_KEY,
  B1_CONFIRM_EVIDENCE_ID,
  NEW_VERSION_ID,
  OLD_VERSION_ID,
  PLOT_A2,
  PLOT_B1,
  PLOT_A2_ROW_ID,
  PLOT_B1_ROW_ID,
  RECOVERY_CASE_ID,
  WITHDRAWAL_EVIDENCE_ID,
  ZONE_CODE,
  ZONE_TODO_ROW_ID,
  buildSubmission,
  createSeedState,
  evaluateA2,
  nowStamp,
  roundMu,
  toWriteback,
  type ActionOutcome,
  type BoundaryState,
  type FieldDraftInput,
  type Submission,
} from '@/domain/boundary'

const ENTRIES_STORAGE_KEY = 'nursery-marker:entries'

export type BoundaryApi = {
  snapshot: () => BoundaryState
  enterRecovery: (plotNo?: string) => BoundaryState
  saveFieldRecord: (input: FieldDraftInput) => ActionOutcome & { submission?: Submission }
  signoffRecovery: (input: { signer?: string; note?: string }) => ActionOutcome
  markScreenClosed: () => void
  withdrawOldA2: (operator?: string) => ActionOutcome
  submitZoneDraft: () => ActionOutcome & { submission?: Submission }
  receiveLateOldBasis: () => ActionOutcome & { submission?: Submission }
  verifyFinal: () => ActionOutcome & { submission?: Submission }
  canFinalize: () => boolean
  finalBlockMessage: () => string
  resetScenario: () => BoundaryState
  subscribe: (listener: () => void) => () => void
}

/* ------------------------------------------------------------------ */
/* 持久化：每次动作都从 localStorage 读最新状态再写回，天然支持多页面   */
/* （两个分区页面同时提交）与刷新/关屏后恢复。                         */
/* ------------------------------------------------------------------ */

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function loadState(): BoundaryState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createSeedState()
  }
  const raw = window.localStorage.getItem(BOUNDARY_STORAGE_KEY)
  if (!raw) {
    const seed = createSeedState()
    window.localStorage.setItem(BOUNDARY_STORAGE_KEY, JSON.stringify(seed))
    return seed
  }
  try {
    const parsed = JSON.parse(raw) as BoundaryState
    if (!parsed || parsed.schema !== 1 || !Array.isArray(parsed.versions) || !parsed.zoneTodo) {
      const seed = createSeedState()
      window.localStorage.setItem(BOUNDARY_STORAGE_KEY, JSON.stringify(seed))
      return seed
    }
    return parsed
  } catch {
    const seed = createSeedState()
    window.localStorage.setItem(BOUNDARY_STORAGE_KEY, JSON.stringify(seed))
    return seed
  }
}

function persist(state: BoundaryState): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  window.localStorage.setItem(BOUNDARY_STORAGE_KEY, JSON.stringify(state))
}

const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((listener) => {
    try {
      listener()
    } catch {
      /* 视图监听异常不影响落盘 */
    }
  })
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('boundary-recovery:changed'))
  }
}

function addTimeline(state: BoundaryState, type: string, text: string, ref?: string): void {
  state.timeline.push({ at: nowStamp(), type, text, ref })
}

/** 旧浏览器档案里可能还没有场景行：按稳定编号把 A2/B1/分区待办补进通用登记数据。 */
function ensureFixtureRows(): void {
  const requirements: Array<{ key: 'plot' | 'zone'; rowId: number; codeField: string; code: string }> = [
    { key: 'plot', rowId: PLOT_A2_ROW_ID, codeField: '样地编号', code: PLOT_A2 },
    { key: 'plot', rowId: PLOT_B1_ROW_ID, codeField: '样地编号', code: PLOT_B1 },
    { key: 'zone', rowId: ZONE_TODO_ROW_ID, codeField: '分区编号', code: ZONE_CODE },
  ]
  for (const key of ['plot', 'zone'] as const) {
    const missing = requirements
      .filter((item) => item.key === key)
      .map((req) => {
        const rows = listRows(key)
        const exists = rows.some((row) => Number(row.id) === req.rowId || String(row[req.codeField] ?? '') === req.code)
        if (exists) return null
        const canonical = SEED_ROWS[key]?.find((row) => Number(row.id) === req.rowId)
        return canonical ? clone(canonical) : null
      })
      .filter((row): row is EntryRow => row !== null)
    if (missing.length) {
      saveRows(key, [...listRows(key), ...missing])
    }
  }
}

function commit<T>(mutate: (state: BoundaryState) => T): { state: BoundaryState; value: T } {
  ensureFixtureRows()
  const state = loadState()
  const value = mutate(state)
  persist(state)
  emitChange()
  return { state, value }
}

/* ------------------------------------------------------------------ */
/* 通用登记行（local-service 的 plot / zone 表）回写                  */
/* ------------------------------------------------------------------ */

function taggedNote(existing: unknown, tag: string, segment: string): string {
  const base = String(existing ?? '').trim()
  const marker = `【${tag}】`
  const index = base.indexOf(marker)
  const head = index >= 0 ? base.slice(0, index).replace(/\s+$/, '') : base
  const piece = `${marker}${segment}`
  return head ? `${head} ${piece}` : piece
}

function patchEntryRow(
  key: 'plot' | 'zone',
  matcher: (row: EntryRow) => boolean,
  patch: (row: EntryRow) => EntryRow,
): void {
  const rows = listRows(key)
  const index = rows.findIndex(matcher)
  if (index < 0) return
  const next = [...rows]
  next[index] = patch({ ...next[index] })
  saveRows(key, next)
}

/** 把 A2 复办/撤回状态与证据同步到样地登记的 A2 行（表格「附注」列可见）。 */
function syncPlotA2Row(state: BoundaryState): void {
  const old = state.versions.find((item) => item.id === OLD_VERSION_ID)
  const next = state.versions.find((item) => item.id === NEW_VERSION_ID)
  patchEntryRow(
    'plot',
    (row) => Number(row.id) === PLOT_A2_ROW_ID || String(row['样地编号']) === PLOT_A2,
    (row) => {
      const updated: EntryRow = { ...row }
      updated['测界复办单'] = state.recoveryCase?.id ?? RECOVERY_CASE_ID
      updated['旧A2凭据'] = OLD_VERSION_ID
      updated['旧A2经手人'] = old?.handler.name ?? '赵原'
      updated['撤回证据编号'] = old?.withdrawal?.evidenceId ?? WITHDRAWAL_EVIDENCE_ID
      updated['当前A2界桩版'] = next?.signoff ? next.id : old?.withdrawal ? `${OLD_VERSION_ID}（已撤回）` : OLD_VERSION_ID
      updated['复办实录状态'] = next?.status ?? '未登记'

      if (old?.withdrawal) {
        updated['附注'] = taggedNote(
          row['附注'],
          '撤回证据',
          `${old.withdrawal.at} ${old.withdrawal.operator} 撤回旧 A2 测界 ${old.areaMu} 亩（${OLD_VERSION_ID}），证据 ${old.withdrawal.evidenceId}；旧界桩位置与经手人 ${old.handler.name} 原样保留。`,
        )
      }
      if (next) {
        if (next.status === '现场已保存') {
          updated['附注'] = taggedNote(
            updated['附注'],
            '测界复办',
            `${next.id} 已保存本机：新界桩 ${next.stakes.length} 个、实测 ${next.areaMu} 亩、经手人 ${next.handler.name}（${next.savedAt}）；待样地复办签认，尚不能计入待核 A2。`,
          )
        } else if (next.signoff) {
          updated['附注'] = taggedNote(
            updated['附注'],
            '样地复办签认',
            `${next.id} 已于 ${next.signoff.at} 经 ${next.signoff.signer} 完成样地复办签认，可计入待核 A2 并交苗圃分区核定。`,
          )
        }
        if (next.status === '已核定采用' && next.adoptedAt) {
          updated['附注'] = taggedNote(
            updated['附注'],
            '分区核定采用',
            `${next.id}（R2 新界桩版，${next.areaMu} 亩）已于 ${next.adoptedAt} 被苗圃分区核定采用，A2+B1 最终合计 7 亩。`,
          )
        }
      }
      return updated
    },
  )
}

/** 把「实际采用的原样地号 + 逐块核定结果」写回分区原待办行 ZONE-A2B1。 */
function syncZoneTodoRow(state: BoundaryState): void {
  const todo = state.zoneTodo
  const writeback = todo.writeback
  patchEntryRow(
    'zone',
    (row) => Number(row.id) === todo.rowId || String(row['分区编号']) === ZONE_CODE,
    (row) => {
      const updated: EntryRow = { ...row }
      if (todo.status === '已核定') {
        updated.status = '已确认'
        updated.pending = false
        updated.abnormal = false
      } else {
        updated.status = '待确认'
        updated.pending = true
        updated.abnormal = false
      }
      if (writeback) {
        updated['实际采用原样地号'] = writeback.adoptedPlotNos.join('、') || '无'
        updated['逐块核定结果'] = writeback.perPlot
          .map((item) => `${item.plotNo}：${item.result}`)
          .join('；')
        updated['核定合计亩数'] = String(writeback.totalAdoptedMu)
        updated['最近核定提交'] = writeback.submissionId
        updated['核定时间'] = writeback.at
        const a2 = writeback.perPlot.find((item) => item.plotNo === PLOT_A2)
        updated['当前A2界桩版'] = a2?.versionId ?? '无（旧版已撤回，新 R2 未签认）'
        updated['附注'] = taggedNote(row['附注'], '界址核定写回', writeback.summary)
      }
      return updated
    },
  )
}

/* ------------------------------------------------------------------ */
/* 对外服务                                                           */
/* ------------------------------------------------------------------ */

const api: BoundaryApi = {
  snapshot(): BoundaryState {
    ensureFixtureRows()
    return loadState()
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },

  enterRecovery(plotNo: string = PLOT_A2): BoundaryState {
    const { state } = commit((s) => {
      const at = nowStamp()
      if (!s.recoveryCase) {
        s.recoveryCase = {
          id: RECOVERY_CASE_ID,
          plotNo,
          entryName: '样地登记 · 测界复办入口',
          createdAt: at,
          updatedAt: at,
          recordId: NEW_VERSION_ID,
          reopenedCount: 0,
          closedCount: 0,
        }
        addTimeline(
          s,
          '复办入口',
          `测绘人用原复办入口重新到 ${plotNo}，建立唯一复办办理单 ${RECOVERY_CASE_ID}（同一次实录只办一次，不新增第二条界桩办理）。`,
          RECOVERY_CASE_ID,
        )
      } else {
        s.recoveryCase.reopenedCount += 1
        s.recoveryCase.lastReopenedAt = at
        s.recoveryCase.updatedAt = at
        addTimeline(
          s,
          '恢复实录',
          `现场人从样地重开 ${plotNo}，恢复同一次复办实录（办理单 ${s.recoveryCase.id} 的界桩实录，第 ${s.recoveryCase.reopenedCount} 次恢复）：不添第二条界桩办理，不用后来批次覆盖这次经手人与位置。`,
          s.recoveryCase.recordId,
        )
      }
    })
    return state
  },

  saveFieldRecord(input: FieldDraftInput): ActionOutcome {
    const handlerName = input.handlerName?.trim() ?? ''
    const area = Number(input.areaMu)
    if (!handlerName) return { ok: false, message: '请填写本次复办的测绘经手人' }
    if (!Number.isFinite(area) || area <= 0) return { ok: false, message: '请填写正确的实测面积（亩，例如 4）' }
    // 只保留真正登记了位置的界桩行；预填了桩号但位置为空的行视为空白行，不参与实录。
    const cleanStakes = (input.stakes ?? [])
      .map((stake) => ({
        code: stake.code?.trim() ?? '',
        name: stake.name?.trim() ?? '',
        position: stake.position?.trim() ?? '',
        coordinate: stake.coordinate?.trim() ?? '',
      }))
      .filter((stake) => stake.position.length > 0)
      .map((stake, index) => ({
        code: stake.code || `A2-XJ${index + 1}`,
        name: stake.name || `新界桩 ${index + 1}`,
        position: stake.position,
        coordinate: stake.coordinate,
      }))
    if (cleanStakes.length === 0) {
      return { ok: false, message: '请至少登记一个新界桩的位置（填写「位置」列后保存）' }
    }

    const { state } = commit((s) => {
      const at = nowStamp()
      const existing = s.versions.find((item) => item.id === NEW_VERSION_ID)
      const locationText =
        input.locationText?.trim() ||
        `A2 复办新界桩 ${cleanStakes.map((stake) => `${stake.code}（${stake.position}）`).join('；')} 围合位置。`

      if (!existing) {
        const record: BoundaryState['versions'][number] = {
          id: NEW_VERSION_ID,
          plotNo: PLOT_A2,
          generation: 2,
          basisKind: '样地复办新界桩实录',
          areaMu: roundMu(area),
          stakes: cleanStakes,
          locationText,
          handler: { name: handlerName, org: input.handlerOrg?.trim() || s.operators.surveyor.org, role: '测绘人 / 复办经手人' },
          measuredAt: at,
          status: '现场已保存',
          batchId: 'BATCH-R2-RECOVERY-001',
          createdAt: at,
          savedAt: at,
          savedDevice: '测绘人手机（本机浏览器 / localStorage 离线留存）',
        }
        s.versions.push(record)
        if (s.recoveryCase) {
          s.recoveryCase.recordId = record.id
          s.recoveryCase.updatedAt = at
        }
        addTimeline(
          s,
          '本机保存',
          `测绘人把新界桩 ${cleanStakes.length} 个位置与实测 ${record.areaMu} 亩登记到本机，手机明确显示「现场记录已保存」（${record.id}）；复办资料尚未交到分区，也尚未签认。`,
          record.id,
        )
      } else {
        if (existing.status === '已签认' || existing.status === '已核定采用') {
          // 已签认/已采用的实录锁定，后续批次不能覆盖经手人与位置。
          return
        }
        // 恢复同一次实录后的再次保存：更新测量内容，但经手人保持首次登记不变、版本号与批次不变。
        existing.areaMu = roundMu(area)
        existing.stakes = cleanStakes
        existing.locationText = locationText
        existing.savedAt = at
        existing.savedDevice = '测绘人手机（本机浏览器 / localStorage 离线留存）'
        if (s.recoveryCase) s.recoveryCase.updatedAt = at
        addTimeline(
          s,
          '本机保存',
          `同一次复办实录 ${existing.id} 再次保存到本机：新界桩位置与实测 ${existing.areaMu} 亩已更新（本次 ${cleanStakes.length} 个桩位）；仍为同一条界桩办理，经手人 ${existing.handler.name} 与本次位置不被后来批次覆盖。`,
          existing.id,
        )
      }
      syncPlotA2Row(s)
    })

    const record = state.versions.find((item) => item.id === NEW_VERSION_ID)
    if (record && (record.status === '已签认' || record.status === '已核定采用')) {
      // 若提交时实录已锁定，commit 内未改动；给出明确提示。
      return { ok: false, message: '该复办实录已经样地复办签认并锁定，不能再修改界桩位置或经手人。' }
    }
    return {
      ok: true,
      message: `现场记录已保存：${record?.stakes.length ?? cleanStakes.length} 个新界桩位置、${record?.areaMu ?? roundMu(Number(input.areaMu))} 亩实测结果已登记到本机（记录号 ${NEW_VERSION_ID}）。`,
    }
  },

  signoffRecovery(input: { signer?: string; note?: string }): ActionOutcome {
    let result: ActionOutcome = { ok: false, message: '请先保存新界桩现场记录，再进行样地复办签认。' }
    commit((s) => {
      const record = s.versions.find((item) => item.id === NEW_VERSION_ID)
      if (!record) {
        result = { ok: false, message: '没有可签认的复办实录：请先在复办入口登记并保存新界桩位置与实测面积。' }
        return
      }
      if (record.status === '已核定采用') {
        result = { ok: true, message: `复办凭据 ${record.id} 已被分区核定采用，无需重复签认。` }
        return
      }
      if (record.status === '已签认' && record.signoff) {
        result = { ok: true, message: `同一次实录已签认（${record.signoff.signer}，${record.signoff.at}），未重复生成办理。` }
        return
      }
      const at = nowStamp()
      const signer = input.signer?.trim() || s.operators.fieldSigner
      record.status = '已签认'
      record.signoff = { signer, at, note: input.note?.trim() || undefined }
      addTimeline(
        s,
        '复办签认',
        `现场人从样地重开并恢复原复办界桩实录 ${record.id}，完成样地复办签认（签认人 ${signer}）并提交核验；只有该签认后的新界桩实录可计入待核 A2。`,
        record.id,
      )
      syncPlotA2Row(s)
      result = { ok: true, message: `样地复办签认完成：${record.id}（${record.areaMu} 亩、${record.stakes.length} 个新界桩、经手人 ${record.handler.name}）已提交核验，可交苗圃分区受理。` }
    })
    return result
  },

  markScreenClosed(): void {
    commit((s) => {
      if (s.recoveryCase) {
        s.recoveryCase.closedCount += 1
        s.recoveryCase.lastClosedAt = nowStamp()
        addTimeline(s, '关屏', '测绘人保存现场记录后关屏；实录已持久化在本机，重新进入样地复办入口可恢复同一次实录。', s.recoveryCase.recordId)
      }
    })
  },

  withdrawOldA2(operator?: string): ActionOutcome {
    let result: ActionOutcome = { ok: true, message: '旧 A2 测界已是撤回状态，撤回证据与原位置、经手人继续保留。' }
    commit((s) => {
      const old = s.versions.find((item) => item.id === OLD_VERSION_ID)
      if (!old) {
        result = { ok: false, message: `没有找到旧 A2 测界凭据 ${OLD_VERSION_ID}` }
        return
      }
      if (old.status !== '已撤回' || !old.withdrawal) {
        const at = nowStamp()
        old.status = '已撤回'
        old.withdrawal = {
          at,
          operator: operator?.trim() || s.operators.zoneOfficer,
          reason:
            '样地登记缺少分区界址确认恢复环节：原 A2 测界 4 亩撤回，不再跟着撤回前面积继续算；旧凭据原位置与经手人保留，由测界复办重新测界后走样地复办签认。',
          evidenceId: WITHDRAWAL_EVIDENCE_ID,
        }
        addTimeline(
          s,
          '撤回',
          `依次撤回旧 A2：原测界 ${old.areaMu} 亩凭据 ${old.id} 置为「已撤回」，撤回证据 ${WITHDRAWAL_EVIDENCE_ID}（${old.withdrawal.operator}）；旧凭据仍保留 ${old.stakes.length} 个界桩的原位置与经手人 ${old.handler.name}。`,
          WITHDRAWAL_EVIDENCE_ID,
        )
        syncPlotA2Row(s)
        result = { ok: true, message: `旧 A2 测界 ${old.id} 已撤回并生成证据 ${WITHDRAWAL_EVIDENCE_ID}，原位置与经手人 ${old.handler.name} 保留。` }
      }
    })
    return result
  },

  submitZoneDraft(): ActionOutcome & { submission?: Submission } {
    let submission: Submission | undefined
    const { state } = commit((s) => {
      s.submissionSeq += 1
      const id = `HD-${String(s.submissionSeq).padStart(3, '0')}`
      const at = nowStamp()
      submission = buildSubmission(
        s,
        'draft',
        '提交旧 7 亩草稿（原 A2 + B1 相加）',
        '分区页拿着原 A2 与 B1 相加的 7 亩草稿提交界址核定',
        at,
        id,
      )
      s.zoneTodo.submissions.push(submission)
      s.zoneTodo.latestSubmissionId = id
      if (s.zoneTodo.status !== '已核定') {
        s.zoneTodo.status = submission.allPassed ? '已提交（部分核定）' : '已提交（部分核定）'
      }
      s.zoneTodo.writeback = toWriteback(s, submission, s.zoneTodo.status)
      addTimeline(s, '分区提交', `提交旧 7 亩草稿 → ${submission.message}`, id)
      syncZoneTodoRow(s)
    })
    void state
    return { ok: true, message: submission?.message ?? '草稿已提交', submission }
  },

  receiveLateOldBasis(): ActionOutcome & { submission?: Submission } {
    let submission: Submission | undefined
    commit((s) => {
      const old = s.versions.find((item) => item.id === OLD_VERSION_ID)
      const at = nowStamp()
      if (old) {
        old.lateDelivery = {
          at,
          channel: '分区第二页面 · 旧依据迟到补送',
          note: `旧 A2 的测界资料（${OLD_VERSION_ID}）迟到送达并登记；该版本已撤回，只进入证据链，不能替代样地复办签认，也不改变此刻应采用的界桩版。`,
        }
      }
      s.lateOldReceived = true
      addTimeline(
        s,
        '旧依据迟到',
        `分区另一页面登记迟到的旧 A2 测界资料（${OLD_VERSION_ID}）：旧凭据原位置与经手人保留，但现场保存或收到旧凭据均不能替代样地复办签认。`,
        OLD_VERSION_ID,
      )
      s.submissionSeq += 1
      const id = `HD-${String(s.submissionSeq).padStart(3, '0')}`
      submission = buildSubmission(
        s,
        'late-old',
        '登记迟到的旧 A2 依据并重新核对',
        '分区两个页面同时操作：另一页重交旧 7 亩草稿，本页登记迟到的旧 A2 测界资料',
        at,
        id,
      )
      s.zoneTodo.submissions.push(submission)
      s.zoneTodo.latestSubmissionId = id
      if (s.zoneTodo.status !== '已核定') s.zoneTodo.status = '已提交（部分核定）'
      s.zoneTodo.writeback = toWriteback(s, submission, s.zoneTodo.status)
      addTimeline(s, '分区核对', `迟到旧依据到件后重新核对 → ${submission.message}`, id)
      syncZoneTodoRow(s)
    })
    return { ok: true, message: submission?.message ?? '迟到旧依据已登记并重新核对', submission }
  },

  canFinalize(): boolean {
    return evaluateA2(loadState()).decision === '通过'
  },

  finalBlockMessage(): string {
    const a2 = evaluateA2(loadState())
    const missing = a2.missingSignoffs.length ? a2.missingSignoffs.join('；') : '样地复办签认'
    return `最终 7 亩核定被拦截：${a2.reason} 还缺：${missing}。此刻核对仍只核 B1 的 3 亩，A2 不计入。`
  },

  verifyFinal(): ActionOutcome & { submission?: Submission } {
    const guard = evaluateA2(loadState())
    if (guard.decision !== '通过') {
      const missing = guard.missingSignoffs.length ? guard.missingSignoffs.join('；') : '样地复办签认'
      return {
        ok: false,
        message: `核定最终 7 亩未通过：${guard.reason} 还缺：${missing}。当前仍只核 B1 的 3 亩。`,
      }
    }
    let submission: Submission | undefined
    commit((s) => {
      const at = nowStamp()
      s.submissionSeq += 1
      const id = `HD-${String(s.submissionSeq).padStart(3, '0')}`
      submission = buildSubmission(
        s,
        'final',
        '核定最终 7 亩（采用已签认的测界复办凭据）',
        '苗圃分区用测界复办凭据受理具体样地 A2/B1 的核定',
        at,
        id,
      )
      const next = s.versions.find((item) => item.id === NEW_VERSION_ID)
      if (next) {
        next.status = '已核定采用'
        next.adoptedAt = at
      }
      s.zoneTodo.submissions.push(submission)
      s.zoneTodo.latestSubmissionId = id
      s.zoneTodo.status = '已核定'
      s.zoneTodo.writeback = toWriteback(s, submission, '已核定')
      addTimeline(s, '最终核定', `分区核定最终 7 亩完成：${submission.message}`, id)
      syncZoneTodoRow(s)
      syncPlotA2Row(s)
    })
    return { ok: true, message: submission?.message ?? '最终 7 亩已核定', submission }
  },

  resetScenario(): BoundaryState {
    resetRows('plot')
    resetRows('zone')
    const seed = createSeedState()
    persist(seed)
    emitChange()
    return seed
  },
}

export const boundaryService: BoundaryApi = api

/** 供 local-service 的通用动作流水线调用的跨模块钩子。 */
export function isZoneTodoRow(row: EntryRow): boolean {
  return Number(row.id) === ZONE_TODO_ROW_ID || String(row['分区编号'] ?? '') === ZONE_CODE
}

export function guardGenericAction(key: string, row: EntryRow, action: string): ActionOutcome | null {
  if (key === 'zone' && action === '确认分区' && isZoneTodoRow(row) && !api.canFinalize()) {
    return { ok: false, message: api.finalBlockMessage() }
  }
  return null
}

export function afterGenericAction(key: string, row: EntryRow, action: string): void {
  try {
    if (key === 'plot' && action === '撤回记录' && String(row['样地编号'] ?? '') === PLOT_A2) {
      api.withdrawOldA2()
    } else if (key === 'zone' && action === '提交确认' && isZoneTodoRow(row)) {
      api.submitZoneDraft()
    } else if (key === 'zone' && action === '确认分区' && isZoneTodoRow(row)) {
      api.verifyFinal()
    }
  } catch (error) {
    console.error('[boundary] 通用动作联动失败', error)
  }
}

declare global {
  interface Window {
    __BOUNDARY__?: BoundaryApi
  }
}

if (typeof window !== 'undefined') {
  window.__BOUNDARY__ = api
}
