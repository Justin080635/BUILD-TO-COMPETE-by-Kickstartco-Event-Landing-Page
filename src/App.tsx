/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ScrollProgressBar } from './components/ScrollProgressBar';
import { StickyMobileCta } from './components/StickyMobileCta';
import { PublicTicketPage } from './components/ticket/PublicTicketPage';
import { EventSettingsProvider } from './contexts/EventSettingsContext';
import { AdminPage } from './pages/AdminPage';
import { FaqPage } from './pages/FaqPage';
import { HomePage } from './pages/HomePage';
import { ProgrammePage } from './pages/ProgrammePage';
import { SpeakerDetailPage } from './pages/SpeakerDetailPage';
import { UnsubscribePage } from './pages/UnsubscribePage';
import { WhoIsItForPage } from './pages/WhoIsItForPage';
import { logSessionVisit } from './services/registrationService';
import { captureFirstTouchAttribution } from './utils/attribution';
import { captureReferredBy } from './utils/ticketGenerator';

function PageTransition({ children }: { children: ReactNode }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: shouldReduceMotion ? 0.2 : 0.26, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

function AppShell() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (isAdminRoute) return;
    captureFirstTouchAttribution();
    captureReferredBy();
    void logSessionVisit();
  }, [isAdminRoute, location.search]);

  useEffect(() => {
    const hash = location.hash?.replace(/^#/, '');
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    const timer = window.setTimeout(() => {
      const target = document.getElementById(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash]);

  if (isAdminRoute) {
    return (
      <Routes location={location} key={location.pathname}>
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/*" element={<AdminPage />} />
      </Routes>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0A0F] text-white">
      <ScrollProgressBar />
      <Navbar />

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route
              path="/"
              element={
                <PageTransition>
                  <HomePage />
                </PageTransition>
              }
            />
            <Route
              path="/programme"
              element={
                <PageTransition>
                  <ProgrammePage />
                </PageTransition>
              }
            />
            <Route
              path="/speakers/:slug"
              element={
                <PageTransition>
                  <SpeakerDetailPage />
                </PageTransition>
              }
            />
            <Route
              path="/faq"
              element={
                <PageTransition>
                  <FaqPage />
                </PageTransition>
              }
            />
            <Route
              path="/who-is-it-for"
              element={
                <PageTransition>
                  <WhoIsItForPage />
                </PageTransition>
              }
            />
            <Route
              path="/ticket/:number"
              element={
                <PageTransition>
                  <PublicTicketPage />
                </PageTransition>
              }
            />
            <Route
              path="/unsubscribe"
              element={
                <PageTransition>
                  <UnsubscribePage />
                </PageTransition>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AnimatePresence>
      </main>

      <Footer />
      <StickyMobileCta />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EventSettingsProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </EventSettingsProvider>
    </ErrorBoundary>
  );
}
