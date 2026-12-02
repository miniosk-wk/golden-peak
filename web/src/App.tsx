import { lazy, Suspense } from 'react'
import { useRoute } from './lib/router'
import Home from './pages/Home'

const SitePage = lazy(() => import('./pages/Site'))
const About = lazy(() => import('./pages/About'))

export default function App() {
  const route = useRoute()
  const [page, id, tab] = route.path
  return (
    <div className="mx-auto min-h-dvh max-w-[480px]">
      <Suspense fallback={<div className="p-6 text-center text-sm text-mute">加载中…</div>}>
        {page === 'site' && id ? (
          <SitePage id={id} tab={tab} query={route.query} />
        ) : page === 'about' ? (
          <About query={route.query} />
        ) : (
          <Home query={route.query} />
        )}
      </Suspense>
    </div>
  )
}
