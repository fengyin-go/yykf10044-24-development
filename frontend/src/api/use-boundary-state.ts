import { onBeforeUnmount, onMounted, ref } from 'vue'

import { listRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import { boundaryService } from '@/api/boundary-service'
import { BOUNDARY_STORAGE_KEY, ZONE_CODE, type BoundaryState } from '@/domain/boundary'

const ENTRIES_STORAGE_KEY = 'nursery-marker:entries'

/** 绑定界址复办状态：本页动作经服务订阅即时刷新；其他页面写 localStorage 时经 storage 事件刷新。 */
export function useBoundaryState() {
  const state = ref<BoundaryState>(boundaryService.snapshot())
  const zoneTodoRow = ref<EntryRow | null>(null)

  function refresh(): void {
    state.value = boundaryService.snapshot()
    zoneTodoRow.value = listRows('zone').find((row) => String(row['分区编号'] ?? '') === ZONE_CODE) ?? null
  }

  let unsubscribe: (() => void) | null = null

  function onStorage(event: StorageEvent): void {
    if (event.key === BOUNDARY_STORAGE_KEY || event.key === ENTRIES_STORAGE_KEY || event.key === null) {
      refresh()
    }
  }

  onMounted(() => {
    refresh()
    unsubscribe = boundaryService.subscribe(refresh)
    window.addEventListener('storage', onStorage)
  })

  onBeforeUnmount(() => {
    unsubscribe?.()
    window.removeEventListener('storage', onStorage)
  })

  return { state, zoneTodoRow, refresh }
}
