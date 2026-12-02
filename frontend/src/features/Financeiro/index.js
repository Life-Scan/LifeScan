import { lazy } from 'react'

// Só o médico usa: fora do bundle inicial. O Suspense fica no Layout.
export const Financeiro = lazy(() => import('./pages/Financeiro'))
