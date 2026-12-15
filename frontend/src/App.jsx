import { Routes, Route } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import Navbar from "./components/navbar";
import Footer from "./components/footer";

import Home from "./pages/home";
import Login from "./pages/login";
import Register from "./pages/register";
import Dashboard from "./pages/dashboard";
import ReportIssue from "./pages/reportIssue";
import TrackComplaint from "./pages/trackComplaint";
import CivicPulse from "./pages/civicPulse";
import OfficerConsole from "./pages/officerConsole";

function App() {
  return (
    <AuthProvider>
      <Navbar />

      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/report-issue" element={<ReportIssue />} />
          <Route path="/track-complaint" element={<TrackComplaint />} />
          <Route path="/civic-pulse" element={<CivicPulse />} />
          <Route path="/officer-console" element={<OfficerConsole />} />
        </Routes>
      </main>

      <Footer />
    </AuthProvider>
  );
}

export default App;
