import { Routes, Route, Navigate } from 'react-router-dom'
import AppShell from './components/layout/AppShell.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import EventsPage from './pages/EventsPage.jsx'
import EventDetailPage from './pages/EventDetailPage.jsx'
import MapExplorerPage from './pages/MapExplorerPage.jsx'
import OfflineAreaPage from './pages/OfflineAreaPage.jsx'
import SpatialReportPage from './pages/SpatialReportPage.jsx'
import WrappedPage from './pages/WrappedPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

/**
 * Peta rute GeoTron. Semua halaman berbagi AppShell (sidebar + header).
 * /events/:eventId mendukung deep-link dari peta maupun daftar.
 */
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="events/:eventId" element={<EventDetailPage />} />
        <Route path="map" element={<MapExplorerPage />} />
        <Route path="offline" element={<OfflineAreaPage />} />
        <Route path="spatial" element={<SpatialReportPage />} />
        <Route path="geofact" element={<WrappedPage />} />
        <Route path="wrapped" element={<Navigate to="/geofact" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
