import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import AppLayout from './components/layout/AppLayout';
import BillingPage from './pages/BillingPage';
import BillsPage from './pages/BillsPage';
import ProductsPage from './pages/ProductsPage';

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors closeButton />
      <AppLayout>
        <Routes>
          <Route path="/" element={<BillingPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/bills" element={<BillsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>
    </BrowserRouter>
  );
}
