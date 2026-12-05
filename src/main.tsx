import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import '@/components/arc/foundation.css'
import 'nprogress/nprogress.css'
import './index.css'
import './store/themeStore'
import { QueryClientProvider } from '@tanstack/react-query'
import { createWebQueryClient } from './api/queryClient'
import { AppErrorBoundary } from './components/ui/ErrorBoundaries'

const queryClient = createWebQueryClient()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </AppErrorBoundary>
  </React.StrictMode>,
)
