import { lazy } from 'react'

export { default as FormularioConta } from './components/FormularioConta'

// Só o médico usa: fora do bundle inicial. O Suspense fica no Layout.
export const Usuarios = lazy(() => import('./pages/Usuarios'))
