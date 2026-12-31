import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop';
const Home = lazy(() => import('./pages/Home'));
const FindMyCar = lazy(() => import('./pages/FindMyCar'));
const PhoneCamera = lazy(() => import('./pages/PhoneCamera'));
const Account = lazy(() => import('./pages/Account'));
const Privacy = lazy(() => import('./pages/Privacy'));
const HybridSim = lazy(() => import('./pages/HybridSim'));
const EntranceSign = lazy(() => import('./pages/EntranceSign'));
const DriveCompare = lazy(() => import('./pages/DriveCompare'));
const StaffAccounts = lazy(() => import('./pages/StaffAccounts'));
import StaffOnly from './components/SmartPark/StaffOnly';

const MosquePilot = lazy(() => import('./pages/MosquePilot'));

function App() {
  return (
    <QueryClientProvider client={queryClientInstance}>
      <Router>
        <ScrollToTop />
        <Suspense fallback={<div role="status" className="min-h-screen bg-[#0a1519] p-6 text-emerald-200">Opening SmartPark…</div>}>
        <Routes>
          <Route path="/mosque" element={<MosquePilot />} />
          <Route path="/mosque/staff" element={<StaffOnly><MosquePilot staff /></StaffOnly>} />
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<Home initialTab="explore" />} />
          <Route path="/find" element={<FindMyCar />} />
          <Route path="/phone-camera" element={<PhoneCamera />} />
          <Route path="/account" element={<Account />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/hybrid-sim" element={<StaffOnly><HybridSim /></StaffOnly>} />
          <Route path="/sign" element={<StaffOnly><EntranceSign /></StaffOnly>} />
          <Route path="/drive" element={<StaffOnly><DriveCompare /></StaffOnly>} />
          <Route path="/staff-account" element={<StaffAccounts />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </Router>
      <Toaster />
    </QueryClientProvider>
  )
}

export default App
