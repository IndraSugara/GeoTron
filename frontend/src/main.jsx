import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App.jsx'
import { initOfflineModule } from './services/offlineModule.js'

initOfflineModule()

/**
 * QueryClient: state data server (backend Orang 1) untuk seluruh halaman.
 * retry: false agar error state tampil cepat dan jujur saat demo.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 60_000,
      // networkMode: 'always' agar queryFn tetap dieksekusi saat offline
      // sehingga fallback IndexedDB pada events.js & spatial.js dapat berjalan.
      networkMode: 'always',
    },
  },
})

// StrictMode dinonaktifkan: Cesium Viewer tidak kompatibel dengan double-invoke
// yang dilakukan StrictMode di development (menyebabkan crash/layar hitam).
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
)
