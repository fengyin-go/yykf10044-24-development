<template>
  <section class="boundary-page field-page" data-testid="field-recovery-page" :data-plot="plotNo">
    <div class="phone-frame" data-testid="phone-frame">
      <div class="phone-notch" aria-hidden="true"></div>
      <div class="phone-statusbar">
        <span>测界复办 · 手机现场稿</span>
        <span>本机离线留存</span>
      </div>

      <header class="phone-head">
        <div>
          <p class="kicker">样地登记缺少分区界址确认恢复 · 新增复办入口</p>
          <h2>A2 样地界址复办现场稿</h2>
          <p class="case-id" data-testid="recovery-case-id">
            复办办理单 {{ caseId }} ｜ 原样地号 {{ plotNo }} ｜ 苗圃甲片区
          </p>
        </div>
        <RouterLink class="btn ghost phone-back" to="/plot" data-testid="field-back-plot">返回样地登记</RouterLink>
      </header>

      <div class="chip-row">
        <span class="chip chip-warn" data-testid="old-version-chip">旧 R1 {{ OLD_VERSION_ID }}：已撤回，位置/经手人保留</span>
        <span class="chip" :class="record ? statusChipClass(record.status) : 'chip-muted'" data-testid="field-record-status">
          新 R2 实录：{{ record ? record.status : '尚未登记' }}
        </span>
      </div>

      <div v-if="restoredAtMount && record" class="notice notice-restore" data-testid="recovery-restored">
        <strong>已恢复原复办的界桩实录</strong>：{{ record.id }} ｜ 新界桩 {{ record.stakes.length }} 个 ｜ 实测 {{ record.areaMu }} 亩 ｜
        经手人 {{ record.handler.name }}。恢复的是同一次复办办理单 {{ caseId }}，不添第二条界桩办理，也不用后来批次覆盖这次经手人与位置。
      </div>

      <details class="old-cred" data-testid="old-credential-card">
        <summary>原 A2 测界凭据（4 亩已撤回 · 原位置与经手人仍保留）</summary>
        <div class="old-cred-body">
          <dl class="kv">
            <dt>旧凭据编号</dt><dd data-testid="old-cred-id">{{ oldRecord?.id }}</dd>
            <dt>原测界面积</dt><dd>{{ oldRecord?.areaMu }} 亩（与新 R2 同为 4 亩，依据不同）</dd>
            <dt>原经手人</dt><dd data-testid="old-handler">{{ oldRecord?.handler.name }}（{{ oldRecord?.handler.org }}）</dd>
            <dt>原位置</dt><dd data-testid="old-location">{{ oldRecord?.locationText }}</dd>
            <dt>撤回证据</dt>
            <dd data-testid="withdrawal-evidence">
              {{ oldRecord?.withdrawal?.evidenceId ?? WITHDRAWAL_EVIDENCE_ID }} ｜
              {{ fmtTime(oldRecord?.withdrawal?.at) }} ｜ {{ oldRecord?.withdrawal?.operator }}
              <br />{{ oldRecord?.withdrawal?.reason }}
            </dd>
          </dl>
          <table class="mini-table" data-testid="old-stake-table">
            <thead><tr><th>旧界桩号</th><th>桩名</th><th>原位置</th><th>坐标</th></tr></thead>
            <tbody>
              <tr v-for="stake in oldRecord?.stakes ?? []" :key="stake.code">
                <td>{{ stake.code }}</td><td>{{ stake.name }}</td><td>{{ stake.position }}</td><td>{{ stake.coordinate }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>

      <form class="field-form" data-testid="field-form" @submit.prevent="onSave">
        <h3>登记新界桩位置与实测结果到本机</h3>
        <label class="field-line">
          <span>测绘人（本次复办经手人）</span>
          <input
            v-model="form.handler"
            data-testid="field-handler"
            type="text"
            autocomplete="off"
            :disabled="isLocked"
            placeholder="登记本次复办的测绘经手人"
          />
        </label>
        <label class="field-line">
          <span>4 亩实测结果（面积，单位：亩）</span>
          <input v-model="form.area" data-testid="field-area" type="number" step="0.01" min="0" inputmode="decimal" placeholder="例如：4" :disabled="isLocked" />
        </label>
        <label class="field-line">
          <span>界址位置说明</span>
          <textarea v-model="form.location" data-testid="field-location" rows="2" placeholder="例如：新界桩沿 A2 西界排灌渠与北界小路重新立桩围合" :disabled="isLocked"></textarea>
        </label>

        <fieldset class="stake-list" data-testid="stake-list">
          <legend>新界桩位置实录（新界桩已经立好，逐桩登记位置）</legend>
          <div v-for="(stake, index) in form.stakes" :key="index" class="stake-row" :data-testid="`stake-row-${index}`">
            <input v-model="stake.code" :data-testid="`stake-code-${index}`" type="text" placeholder="界桩编号" :disabled="isLocked" />
            <input v-model="stake.name" :data-testid="`stake-name-${index}`" type="text" placeholder="桩名" :disabled="isLocked" />
            <input v-model="stake.position" :data-testid="`stake-position-${index}`" type="text" placeholder="位置（交点/地物/里程）" :disabled="isLocked" />
            <input v-model="stake.coordinate" :data-testid="`stake-coordinate-${index}`" type="text" placeholder="坐标（可选）" :disabled="isLocked" />
          </div>
          <button type="button" class="btn small" data-testid="stake-add" @click="addStake" :disabled="isLocked">＋ 增加一个界桩</button>
        </fieldset>

        <p v-if="message" class="form-message" :class="message.ok ? 'ok' : 'err'" data-testid="field-message">{{ message.text }}</p>

        <div v-if="saveInfo" class="saved-tip" data-testid="field-saved-tip" role="status">
          <strong>✅ 现场记录已保存</strong>
          <p>
            新界桩 {{ saveInfo.count }} 个位置与 <strong>{{ saveInfo.area }}</strong> 亩实测结果已登记到本机，
            手机端记录号 {{ saveInfo.id }}，保存时间 {{ saveInfo.at }}。刷新、关屏或重开浏览器都能从样地复办入口恢复同一次实录。
          </p>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn primary" data-testid="field-save" :disabled="isLocked">保存现场记录到本机</button>
          <button type="button" class="btn" data-testid="field-close" @click="closeScreen">关屏（关闭页面）</button>
        </div>
      </form>

      <section class="signoff-panel" data-testid="signoff-panel">
        <h3>样地复办签认 · 提交核验</h3>
        <p class="rule-text">
          只有经<strong>样地复办签认</strong>的新界桩实录才可计入待核的 A2；现场保存或收到旧凭据均不能替代该签认。
          签认后复办凭据交给正办分区核定的人，分区才会按新界桩版核定，不用跟着撤回前的面积继续算。
        </p>

        <template v-if="record && record.signoff">
          <div class="signed-badge" data-testid="field-signed-badge">
            ✔ 已完成样地复办签认：{{ record.signoff.signer }} 于 {{ fmtTime(record.signoff.at) }} 签认；
            测界复办凭据 <strong>{{ record.id }}</strong>（{{ record.areaMu }} 亩）已提交核验，可交苗圃分区受理。
          </div>
          <RouterLink class="btn primary" to="/zone-boundary" data-testid="goto-zone-from-field">把测界复办凭据交给分区核定 →</RouterLink>
        </template>
        <template v-else>
          <label class="field-line">
            <span>现场签认人（现场人）</span>
            <input v-model="signer" data-testid="field-signer" type="text" placeholder="现场负责人姓名" />
          </label>
          <button type="button" class="btn primary" data-testid="field-signoff" :disabled="!record" @click="onSignoff">
            恢复实录后签认新 A2 并提交核验
          </button>
          <p v-if="!record" class="hint">请先在上方登记并保存新界桩现场记录。</p>
        </template>
      </section>

      <div v-if="locked" class="lock-screen" data-testid="field-lock-screen">
        <div class="lock-icon" aria-hidden="true">🔒</div>
        <p class="lock-title">屏幕已关闭</p>
        <p class="lock-sub">现场记录已保存在本机；重新进入样地复办入口即可恢复原复办的界桩实录。</p>
        <button type="button" class="btn primary" data-testid="field-unlock" @click="locked = false">重新点亮并恢复实录</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { boundaryService } from '@/api/boundary-service'
import { useBoundaryState } from '@/api/use-boundary-state'
import {
  NEW_VERSION_ID,
  OLD_VERSION_ID,
  RECOVERY_CASE_ID,
  WITHDRAWAL_EVIDENCE_ID,
  fmtTime,
  type StakePoint,
} from '@/domain/boundary'

const props = defineProps<{ plotNo?: string }>()
const plotNo = props.plotNo || 'A2'

const { state, refresh } = useBoundaryState()

const caseId = RECOVERY_CASE_ID
const record = computed(() => state.value.versions.find((item) => item.id === NEW_VERSION_ID) ?? null)
const oldRecord = computed(() => state.value.versions.find((item) => item.id === OLD_VERSION_ID) ?? null)
const isLocked = computed(() => record.value?.status === '已签认' || record.value?.status === '已核定采用')

type FormState = { handler: string; area: string; location: string; stakes: StakePoint[] }

function emptyStakes(): StakePoint[] {
  return [1, 2, 3, 4].map((index) => ({
    code: `A2-XJ${index}`,
    name: `新界桩 ${index}`,
    position: '',
    coordinate: '',
  }))
}

const form = ref<FormState>({
  handler: state.value.operators.surveyor.name,
  area: '',
  location: '',
  stakes: emptyStakes(),
})
const signer = ref(state.value.operators.fieldSigner)
const message = ref<{ ok: boolean; text: string } | null>(null)
const saveInfo = ref<{ id: string; area: number; count: number; at: string } | null>(null)
const locked = ref(false)
const restoredAtMount = ref(false)

function hydrateFromRecord(): void {
  const rec = boundaryService.snapshot().versions.find((item) => item.id === NEW_VERSION_ID)
  if (!rec) return
  form.value.handler = rec.handler.name
  form.value.area = String(rec.areaMu)
  form.value.location = rec.locationText
  const stakes = rec.stakes.map((stake) => ({ ...stake }))
  while (stakes.length < 4) {
    stakes.push({ code: `A2-XJ${stakes.length + 1}`, name: `新界桩 ${stakes.length + 1}`, position: '', coordinate: '' })
  }
  form.value.stakes = stakes
  if (rec.signoff?.signer) signer.value = rec.signoff.signer
  saveInfo.value = { id: rec.id, area: rec.areaMu, count: rec.stakes.length, at: rec.savedAt ?? rec.createdAt }
}

onMounted(() => {
  const existed = !!boundaryService.snapshot().versions.find((item) => item.id === NEW_VERSION_ID)
  boundaryService.enterRecovery(plotNo)
  refresh()
  restoredAtMount.value = existed
  if (existed) hydrateFromRecord()
})

function addStake(): void {
  const nextIndex = form.value.stakes.length + 1
  form.value.stakes.push({ code: `A2-XJ${nextIndex}`, name: `新界桩 ${nextIndex}`, position: '', coordinate: '' })
}

function onSave(): void {
  message.value = null
  const result = boundaryService.saveFieldRecord({
    handlerName: form.value.handler,
    handlerOrg: state.value.operators.surveyor.org,
    areaMu: form.value.area,
    locationText: form.value.location,
    stakes: form.value.stakes,
  })
  message.value = { ok: result.ok, text: result.message }
  if (result.ok) {
    refresh()
    hydrateFromRecord()
  }
}

function onSignoff(): void {
  message.value = null
  const result = boundaryService.signoffRecovery({ signer: signer.value })
  message.value = { ok: result.ok, text: result.message }
  refresh()
  hydrateFromRecord()
}

function closeScreen(): void {
  boundaryService.markScreenClosed()
  locked.value = true
}

function statusChipClass(status: string): string {
  if (status === '已签认') return 'chip-signed'
  if (status === '已核定采用') return 'chip-adopted'
  if (status === '现场已保存') return 'chip-saved'
  if (status === '已撤回') return 'chip-withdrawn'
  return 'chip-muted'
}
</script>
