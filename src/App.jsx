import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Generator from "./pages/Generator";
import Twins from "./pages/Twins";
import Testing from "./pages/Testing";
import Results from "./pages/Results";
import Analytics from "./pages/Analytics";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="generate" element={<Generator />} />
        <Route path="twins" element={<Twins />} />
        <Route path="test" element={<Testing />} />
        <Route path="results" element={<Results />} />
        <Route path="compare" element={<Navigate to="/results" replace />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
