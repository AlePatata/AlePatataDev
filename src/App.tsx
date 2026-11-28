import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Cats } from './cats/Cats'
import { Hobbies } from './pages/Hobbies'
import { Portfolio } from './pages/Portfolio'

// La app se carga aparte: el portafolio no descarga su código
const AppShell = lazy(() => import('./app/AppShell'))
// Las wishlists navideñas de la familia, también aparte (plan/16-navidad.md)
const Navidad = lazy(() => import('./pages/Navidad'))
// La cuenta regresiva del cumple (plan/17-cumple.md)
const Cumple = lazy(() => import('./pages/Cumple'))

export function App() {
  return (
    <BrowserRouter>
      <Cats />
      <Routes>
        <Route path="/" element={<Portfolio />} />
        <Route path="/hobbies" element={<Hobbies />} />
        <Route
          path="/navidad"
          element={
            <Suspense fallback={null}>
              <Navidad />
            </Suspense>
          }
        />
        <Route
          path="/cum"
          element={
            <Suspense fallback={null}>
              <Cumple />
            </Suspense>
          }
        />
        <Route
          path="/app/*"
          element={
            <Suspense fallback={null}>
              <AppShell />
            </Suspense>
          }
        />
        {/* El nombre de antes, por si alguien guardó el link */}
        <Route path="/cumple" element={<Navigate to="/cum" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
