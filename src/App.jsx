import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop';
import Home from './pages/Home';
import FindMyCar from './pages/FindMyCar';
import PhoneCamera from './pages/PhoneCamera';
import Account from './pages/Account';
import Privacy from './pages/Privacy';
import HybridSim from './pages/HybridSim';
import EntranceSign from './pages/EntranceSign';
import DriveCompare from './pages/DriveCompare';
import StaffAccounts from './pages/StaffAccounts';
import StaffOnly from './components/SmartPark/StaffOnly';

function App() {
  return (
    <QueryClientProvider client={queryClientInstance}>
      <Router>
        <ScrollToTop />
        <Routes>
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
      </Router>
      <Toaster />
    </QueryClientProvider>
  )
}

export default App
