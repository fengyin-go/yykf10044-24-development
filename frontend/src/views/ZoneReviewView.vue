<template>
  <section class="boundary-page zone-page" data-testid="zone-review-page">
    <header class="page-head zone-head">
      <div>
        <h2>苗圃分区 · 分区界址确认核定台</h2>
        <p class="page-desc">
          苗圃分区用<strong>测界复办凭据</strong>受理具体样地的核定，并把实际采用的原样地号和逐块核定结果写回原待办
          {{ todo.regNo }}（分区行 {{ todo.code }} / id {{ todo.rowId }}）。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/field/A2" data-testid="goto-field-from-zone">去样地复办入口恢复 / 签认 A2</RouterLink>
        <RouterLink class="btn" to="/zone" data-testid="back-zone-workbench">回苗圃分区登记页</RouterLink>
        <button class="btn ghost" type="button" data-testid="reset-boundary-scenario" @click="onReset">重置演练数据</button>
      </div>
    </header>

    <!-- 此刻采用判定：应采用哪一版界桩、还缺哪项签认 -->
    <section class="panel adoption-panel" data-testid="zone-adoption-panel">
      <h3>此刻应采用的界桩版 ＆ 还缺哪项签认</h3>
      <div class="adoption-grid">
        <article class="adopt-card" :class="adoption.a2.decision === '通过' ? 'adopt-ok' : 'adopt-block'" data-testid="adopt-a2">
          <header>
            <strong>A2（原样地号）</strong>
            <span class="area-tag">草稿主张 {{ adoption.a2.claimedAreaMu }} 亩</span>
          </header>
          <p class="adopt-headline" data-testid="a2-adopted-version">{{ adoption.a2Headline }}</p>
          <p class="adopt-missing" data-testid="a2-missing-signoff">{{ adoption.missingText }}</p>
          <ul class="flag-list">
            <li v-if="adoption.old?.withdrawal" data-testid="a2-old-withdrawn">
              旧 R1 {{ OLD_VERSION_ID }}：{{ adoption.old.areaMu }} 亩已撤回，证据 {{ adoption.old.withdrawal.evidenceId }}，经手人 {{ adoption.old.handler.name }} / 原位置保留
            </li>
            <li v-if="state.lateOldReceived" data-testid="a2-late-received">
              迟到的旧 A2 依据已登记（{{ adoption.old?.lateDelivery?.at }}）：旧凭据只入证据链，不能替代签认
            </li>
            <li v-if="adoption.next?.status === '现场已保存'" data-testid="a2-saved-unsigned">
              新 R2 {{ NEW_VERSION_ID }}：新界桩 {{ adoption.next.stakes.length }} 个、{{ adoption.next.areaMu }} 亩已本机保存，未签认
            </li>
            <li v-if="adoption.a2.decision === '通过'" data-testid="a2-signed-ready">
              新 R2 {{ NEW_VERSION_ID }}：已样地复办签认（{{ adoption.next?.signoff?.signer }}），可计入待核 A2
            </li>
          </ul>
          <button
            v-if="adoption.old && !adoption.old.withdrawal"
            type="button"
            class="btn small withdraw-old-btn"
            data-testid="zone-withdraw-old-a2"
            @click="onWithdrawOld"
          >
            撤回旧 A2 测界（登记撤回证据，保留原位置与经手人）
          </button>
        </article>

        <article class="adopt-card adopt-ok" data-testid="adopt-b1">
          <header>
            <strong>B1（原样地号）</strong>
            <span class="area-tag">已确认 {{ b1Confirmation?.areaMu ?? 3 }} 亩</span>
          </header>
          <p class="adopt-headline" data-testid="b1-adopted-version">
            采用 B1 原确认凭据 {{ B1_CONFIRM_EVIDENCE_ID }}（{{ b1Confirmation?.confirmedAt }}，{{ b1Confirmation?.confirmer }}）
          </p>
          <p class="adopt-missing ok-text" data-testid="b1-independence">
            B1 已确认的 3 亩仍按原样地独立有效；A2 撤回、复办或旧凭据迟到都不影响 B1。
          </p>
        </article>
      </div>
    </section>

    <!-- 原待办草稿与操作 -->
    <section class="panel todo-panel" data-testid="zone-todo-card">
      <div class="panel-title-row">
        <h3>原待办：{{ todo.title }}</h3>
        <span class="todo-status" :data-status="todo.status" data-testid="todo-status">{{ todo.status }}</span>
      </div>

      <table class="data-table decision-table" data-testid="draft-lines-table">
        <thead>
          <tr><th>原样地号</th><th>草稿主张面积</th><th>草稿依据</th><th>此刻核定规则</th></tr>
        </thead>
        <tbody>
          <tr v-for="line in todo.lines" :key="line.plotNo" :data-testid="`draft-line-${line.plotNo}`">
            <td><strong>{{ line.plotNo }}</strong></td>
            <td>{{ line.claimedAreaMu }} 亩</td>
            <td>{{ line.draftBasis }}</td>
            <td>{{ line.plotNo === 'A2' ? '须有经样地复办签认的新 R2 界桩实录，否则不予核定' : '凭原确认 QR-B1-001 独立通过' }}</td>
          </tr>
          <tr class="total-row">
            <td><strong>合计</strong></td>
            <td><strong>{{ todo.claimedTotalMu }} 亩（A2 4 + B1 3）</strong></td>
            <td colspan="2">旧草稿把两块地相加为 7 亩，但不能在 A2 缺新测界签认时整体核定</td>
          </tr>
        </tbody>
      </table>

      <div class="latest-result" :class="latest?.allPassed ? 'result-ok' : 'result-block'" data-testid="latest-result">
        <template v-if="!latest">
          <span data-testid="latest-result-text">尚未提交：旧 7 亩草稿等待分区提交。</span>
        </template>
        <template v-else-if="latest.allPassed">
          <span data-testid="latest-result-text">
            最新核对（{{ latest.id }}，{{ latest.kind === 'final' ? '最终核定' : latest.label }}）：
            实际采用原样地号 {{ latest.adoptedPlotNos.join('、') }}，逐块核定全部通过，合计 <strong>{{ latest.adoptedTotalMu }} 亩</strong>。
          </span>
        </template>
        <template v-else>
          <span data-testid="latest-result-text">
            最新核对（{{ latest.id }}）结论：<strong>仍只核 B1 的 {{ b1Area }} 亩</strong>；
            A2 的 4 亩未取得经样地复办签认的新测界，不能核定。
          </span>
        </template>
      </div>

      <div class="zone-actions">
        <button type="button" class="btn primary" data-testid="zone-submit-draft" @click="onSubmitDraft">
          提交旧 7 亩草稿（A2+B1）
        </button>
        <button type="button" class="btn" data-testid="zone-receive-late-old" @click="onReceiveLate">
          登记迟到的旧 A2 依据并重新核对
        </button>
        <button type="button" class="btn primary btn-final" data-testid="zone-final-verify" @click="onFinal">
          核定最终 7 亩（采用已签认复办凭据）
        </button>
      </div>
      <p v-if="actionMessage" class="form-message" :class="actionMessage.ok ? 'ok' : 'err'" data-testid="zone-action-message">
        {{ actionMessage.text }}
      </p>

      <!-- 写回原待办的结构化结果 -->
      <div class="writeback-box" data-testid="todo-writeback">
        <h4>写回原待办的核定结果（localStorage：nursery-marker:entries → zone#{{ todo.rowId }}）</h4>
        <template v-if="todo.writeback">
          <dl class="kv">
            <dt>实际采用的原样地号</dt>
            <dd data-testid="writeback-adopted-plots">{{ todo.writeback.adoptedPlotNos.join('、') || '无' }}</dd>
            <dt>逐块核定结果</dt>
            <dd data-testid="writeback-per-plot">
              <span v-for="item in todo.writeback.perPlot" :key="item.plotNo" class="wb-line">
                <strong>{{ item.plotNo }}</strong>：{{ item.result }}（采用 {{ item.areaMu }} 亩<template v-if="item.versionId">，依据 {{ item.versionId }}</template>）
              </span>
            </dd>
            <dt>核定合计</dt>
            <dd data-testid="writeback-total">{{ todo.writeback.totalAdoptedMu }} 亩 ｜ 提交 {{ todo.writeback.submissionId }} ｜ {{ todo.writeback.at }}</dd>
          </dl>
          <details class="row-writeback" data-testid="todo-row-raw">
            <summary>查看分区登记行 {{ todo.code }} 的回写字段（样地登记工作台「苗圃分区」可见）</summary>
            <dl class="kv" v-if="zoneTodoRow">
              <dt>当前状态</dt><dd data-testid="row-status">{{ String(zoneTodoRow.status) }}</dd>
              <dt>实际采用原样地号</dt><dd data-testid="row-adopted">{{ String(zoneTodoRow['实际采用原样地号'] ?? '—') }}</dd>
              <dt>逐块核定结果</dt><dd data-testid="row-per-plot">{{ String(zoneTodoRow['逐块核定结果'] ?? '—') }}</dd>
              <dt>核定合计亩数</dt><dd data-testid="row-total">{{ String(zoneTodoRow['核定合计亩数'] ?? '—') }}</dd>
              <dt>附注</dt><dd data-testid="row-note">{{ String(zoneTodoRow['附注'] ?? '—') }}</dd>
            </dl>
          </details>
        </template>
        <p v-else class="hint" data-testid="writeback-empty">尚未提交核定，原待办还没有逐块写回结果。</p>
      </div>
    </section>

    <!-- 历次提交与逐块结论 -->
    <section class="panel submissions-panel">
      <h3>分区提交记录与逐块核定结果</h3>
      <div v-if="submissionsDesc.length === 0" class="empty-state" data-testid="submissions-empty">暂无分区提交记录</div>
      <article
        v-for="submission in submissionsDesc"
        :key="submission.id"
        class="submission-card"
        :class="submission.allPassed ? 'sub-ok' : 'sub-block'"
        :data-testid="`submission-${submission.id}`"
      >
        <header class="sub-head">
          <span class="sub-id">{{ submission.id }}</span>
          <span class="sub-label">{{ submission.label }}</span>
          <span class="sub-time">{{ fmtTime(submission.at) }}</span>
          <span class="sub-badge" :class="submission.allPassed ? 'badge-ok' : 'badge-block'" data-testid="submission-badge">
            {{ submission.allPassed ? `全部通过 · ${submission.adoptedTotalMu} 亩` : `仅核 ${submission.adoptedPlotNos.join('、') || '无'} · ${submission.adoptedTotalMu} 亩` }}
          </span>
        </header>
        <p class="sub-trigger">触发：{{ submission.trigger }}</p>
        <table class="data-table decision-table">
          <thead>
            <tr><th>原样地号</th><th>主张</th><th>结论</th><th>采用面积</th><th>采用依据 / 缺口</th></tr>
          </thead>
          <tbody>
            <tr v-for="decision in submission.decisions" :key="decision.plotNo" :data-testid="`decision-${submission.id}-${decision.plotNo}`">
              <td><strong>{{ decision.plotNo }}</strong></td>
              <td>{{ decision.claimedAreaMu }} 亩</td>
              <td>
                <span class="decision-tag" :class="decision.decision === '不予核定' ? 'tag-block' : 'tag-ok'">{{ decision.decision }}</span>
              </td>
              <td>{{ decision.adoptedAreaMu }} 亩</td>
              <td class="reason-cell">
                <template v-if="decision.adoptedVersionId">{{ decision.adoptedBasis }}</template>
                <template v-else>{{ decision.reason }}<span v-if="decision.missingSignoffs.length" class="missing">（缺：{{ decision.missingSignoffs.join('；') }}）</span></template>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="sub-message" data-testid="submission-message">{{ submission.message }}</p>
      </article>
    </section>

    <!-- 展开：新旧两个同为 4 亩的 A2 版本 + 撤回证据 + B1 原确认 -->
    <section class="panel evidence-panel" data-testid="version-compare">
      <button type="button" class="btn" data-testid="toggle-version-evidence" :aria-expanded="showEvidence" @click="showEvidence = !showEvidence">
        {{ showEvidence ? '收起证据对比' : '展开查看：新旧同为 4 亩的两个 A2 版本、原撤回证据及 B1 原确认' }}
      </button>
      <div v-show="showEvidence" class="evidence-body" data-testid="version-evidence-body">
        <p class="compare-rule" data-testid="compare-equal-area-rule">
          新旧 A2 都是 <strong>4 亩</strong>，面积相等仍须区分测界依据：分区此刻只采用经样地复办签认的 R2 新界桩版；
          旧 R1 已撤回，仅保留原位置与经手人作为撤回证据，迟到的旧凭据也不能顶替 R2 签认。
        </p>
        <div class="evidence-grid">
          <article
            v-for="version in a2Versions"
            :key="version.id"
            class="version-card"
            :class="{ 'version-withdrawn': version.status === '已撤回', 'version-adopted': version.status === '已核定采用', 'version-signed': version.status === '已签认' }"
            :data-testid="`version-${version.id}`"
          >
            <h4>
              {{ version.generation === 1 ? '旧 A2 测界版 R1（撤回前）' : '新 A2 复办界桩版 R2（样地复办）' }}
              <span class="version-id">{{ version.id }}</span>
            </h4>
            <p class="version-area" data-testid="version-area">实测面积：<strong>{{ version.areaMu }} 亩</strong>（两版面积相等，依据不同）</p>
            <p>测界依据：{{ version.basisKind }} ｜ 批次 {{ version.batchId }}</p>
            <p data-testid="version-handler">经手人：<strong>{{ version.handler.name }}</strong>（{{ version.handler.org }} / {{ version.handler.role }}）</p>
            <p data-testid="version-location">界址位置：{{ version.locationText }}</p>
            <table class="mini-table" :data-testid="`version-stakes-${version.id}`">
              <thead><tr><th>界桩号</th><th>桩名</th><th>位置</th><th>坐标</th></tr></thead>
              <tbody>
                <tr v-for="stake in version.stakes" :key="stake.code">
                  <td>{{ stake.code }}</td><td>{{ stake.name }}</td><td>{{ stake.position }}</td><td>{{ stake.coordinate || '—' }}</td>
                </tr>
              </tbody>
            </table>
            <p class="version-status">状态：<span class="status-pill" :class="pillClass(version.status)">{{ version.status }}</span></p>

            <div v-if="version.withdrawal" class="evidence-block withdrawal-block" data-testid="withdrawal-evidence-block">
              <h5>原撤回证据 {{ version.withdrawal.evidenceId }}</h5>
              <p>撤回时间：{{ fmtTime(version.withdrawal.at) }} ｜ 操作人：{{ version.withdrawal.operator }}</p>
              <p>撤回原因：{{ version.withdrawal.reason }}</p>
            </div>
            <div v-if="version.signoff" class="evidence-block signoff-block" data-testid="signoff-evidence-block">
              <h5>样地复办签认</h5>
              <p>签认人：{{ version.signoff.signer }} ｜ 时间：{{ fmtTime(version.signoff.at) }}<template v-if="version.signoff.note"> ｜ 备注：{{ version.signoff.note }}</template></p>
            </div>
            <div v-if="version.lateDelivery" class="evidence-block late-block" data-testid="late-delivery-block">
              <h5>旧凭据迟到登记</h5>
              <p>{{ fmtTime(version.lateDelivery.at) }} ｜ {{ version.lateDelivery.channel }}</p>
              <p>{{ version.lateDelivery.note }}</p>
            </div>
            <div v-if="version.adoptedAt" class="evidence-block adopted-block" data-testid="adopted-block">
              <h5>分区核定采用</h5>
              <p>采用时间：{{ fmtTime(version.adoptedAt) }}</p>
            </div>
          </article>

          <article class="version-card version-b1" data-testid="version-QR-B1-001">
            <h4>B1 原样地原确认 <span class="version-id">{{ B1_CONFIRM_EVIDENCE_ID }}</span></h4>
            <p class="version-area">确认面积：<strong>{{ b1Confirmation?.areaMu ?? 3 }} 亩</strong></p>
            <p>确认时间：{{ fmtTime(b1Confirmation?.confirmedAt) }} ｜ 确认人：{{ b1Confirmation?.confirmer }}</p>
            <p data-testid="b1-basis">{{ b1Confirmation?.basis }}</p>
            <div class="evidence-block b1-block" data-testid="b1-confirmation-evidence">
              <h5>B1 原确认证据（独立有效）</h5>
              <p>B1 已确认的 3 亩仍按原样地独立有效：分区核定 7 亩时 B1 不依赖 A2 新测界，也不受旧 A2 草稿、迟到旧凭据影响。</p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- 全链路时间线 -->
    <section class="panel timeline-panel">
      <h3>证据与流转时间线</h3>
      <ol class="timeline-list" data-testid="boundary-timeline">
        <li v-for="(event, index) in state.timeline" :key="index" :data-testid="`timeline-event-${index}`">
          <time>{{ fmtTime(event.at) }}</time>
          <span class="t-type">{{ event.type }}</span>
          <span class="t-text">{{ event.text }}</span>
          <span v-if="event.ref" class="t-ref">{{ event.ref }}</span>
        </li>
      </ol>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import { boundaryService } from '@/api/boundary-service'
import { useBoundaryState } from '@/api/use-boundary-state'
import {
  B1_CONFIRM_EVIDENCE_ID,
  NEW_VERSION_ID,
  OLD_VERSION_ID,
  adoptionStatus,
  fmtTime,
} from '@/domain/boundary'

const { state, zoneTodoRow, refresh } = useBoundaryState()

const showEvidence = ref(false)
const actionMessage = ref<{ ok: boolean; text: string } | null>(null)

const todo = computed(() => state.value.zoneTodo)
const submissionsDesc = computed(() => [...todo.value.submissions].reverse())
const latest = computed(() => {
  const list = todo.value.submissions
  return list.length ? list[list.length - 1] : null
})
const adoption = computed(() => adoptionStatus(state.value))
const a2Versions = computed(() => state.value.versions.filter((version) => version.plotNo === 'A2').sort((a, b) => a.generation - b.generation))
const b1Confirmation = computed(() => state.value.confirmations.B1)
const b1Area = computed(() => b1Confirmation.value?.areaMu ?? 3)

function onSubmitDraft(): void {
  const result = boundaryService.submitZoneDraft()
  actionMessage.value = { ok: result.ok, text: result.message }
  refresh()
}

function onReceiveLate(): void {
  const result = boundaryService.receiveLateOldBasis()
  actionMessage.value = { ok: result.ok, text: result.message }
  refresh()
}

function onFinal(): void {
  const result = boundaryService.verifyFinal()
  actionMessage.value = { ok: result.ok, text: result.message }
  refresh()
}

function onReset(): void {
  boundaryService.resetScenario()
  showEvidence.value = false
  actionMessage.value = null
  refresh()
}

function onWithdrawOld(): void {
  const result = boundaryService.withdrawOldA2()
  actionMessage.value = { ok: result.ok, text: result.message }
  refresh()
}

function pillClass(status: string): string {
  if (status === '已签认') return 'pill-signed'
  if (status === '已核定采用') return 'pill-adopted'
  if (status === '现场已保存') return 'pill-saved'
  if (status === '已撤回') return 'pill-withdrawn'
  if (status === '原测界有效') return 'pill-active'
  return 'pill-muted'
}
</script>
