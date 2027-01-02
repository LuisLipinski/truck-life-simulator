import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import BackendLoadingOverlay from './components/BackendLoadingOverlay.jsx'
import { AuthProvider } from './components/auth/AuthProvider.jsx'
import CareerServerProvider from './components/auth/CareerServerProvider.jsx'
import { EntitlementProvider } from './components/premium/EntitlementProvider.jsx'
import SessionNavigation from './components/auth/SessionNavigation.jsx'
import SessionRouter from './components/auth/SessionRouter.jsx'
import { ConfirmProvider } from './components/ConfirmProvider.jsx'
import { TutorialProvider } from './components/GuidedTutorial.jsx'
import { ToastProvider } from './components/ToastProvider.jsx'
import '@fontsource-variable/overpass/index.css'
import './styles/base.css'
import './styles/components.css'
import './styles/pages.css'
import './styles/career.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <EntitlementProvider>
        <CareerServerProvider>
          <ToastProvider>
            <ConfirmProvider>
              <TutorialProvider>
                <BackendLoadingOverlay />
                <SessionNavigation />
                <SessionRouter>
                  <App />
                </SessionRouter>
              </TutorialProvider>
            </ConfirmProvider>
          </ToastProvider>
        </CareerServerProvider>
      </EntitlementProvider>
    </AuthProvider>
  </StrictMode>,
)
