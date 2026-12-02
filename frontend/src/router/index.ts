import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import FieldRecoveryView from '@/views/FieldRecoveryView.vue'
import ZoneReviewView from '@/views/ZoneReviewView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    // 分区界址确认恢复：测绘人手机端测界复办现场稿（原复办入口，默认 A2）。
    { path: '/field/:plotNo?', name: 'field-recovery', component: FieldRecoveryView, props: true },
    // 苗圃分区界址确认核定台。
    { path: '/zone-boundary', name: 'zone-boundary-review', component: ZoneReviewView },
    { path: '/boundary', redirect: '/zone-boundary' },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
