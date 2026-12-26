import React, { useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SunoSidebar } from './components/SunoSidebar';
import { HomePage } from './pages/HomePage';
import { AuthPage } from './pages/AuthPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { LegalPage } from './pages/LegalPage';
import { VocalProductionHubPage } from './pages/VocalProductionHubPage';
import { IntelligentProducerPage } from './pages/IntelligentProducerPage';

function AppShell() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [path, setPath] = useState<string>(() => window.location.pathname || '/');

  const navigate = useCallback((to: string) => {
    if (to !== window.location.pathname) {
      window.history.pushState({}, '', to);
    }
    setPath(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const renderPage = () => {
    if (path === '/' || path === '') {
      return <HomePage navigate={navigate} />;
    }
    if (path.startsWith('/producer')) {
      return <IntelligentProducerPage navigate={navigate} />;
    }
    if (path.startsWith('/studios/songs')) {
      return <VocalProductionHubPage initialStudio="song" navigate={navigate} />;
    }
    if (path.startsWith('/studios/zaffa')) {
      return <VocalProductionHubPage initialStudio="zaffa" navigate={navigate} />;
    }
    if (path.startsWith('/studios/shayla') || path.startsWith('/studios')) {
      return <VocalProductionHubPage initialStudio="shayla" navigate={navigate} />;
    }
    if (path.startsWith('/auth')) {
      return <AuthPage navigate={navigate} />;
    }
    if (path.startsWith('/profile')) {
      return <ProfilePage navigate={navigate} />;
    }
    if (path.startsWith('/admin')) {
      return <AdminDashboardPage navigate={navigate} />;
    }
    if (path.startsWith('/legal')) {
      return <LegalPage />;
    }
    return <HomePage navigate={navigate} />;
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F2EB] flex flex-col">
      <SunoSidebar currentPath={path} navigate={navigate} />

      <main className={`flex-1 min-w-0 transition-[padding] ${isAr ? 'lg:pr-60' : 'lg:pl-60'}`}>
        {renderPage()}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
