import {
  BarChart3,
  Calendar,
  Menu,
  Monitor,
  Package,
  ReceiptText,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { getTodayISTLabel } from '../../lib/format';

const NAV_ITEMS = [
  { to: '/', label: 'Billing', icon: ReceiptText, end: true },
  { to: '/products', label: 'Inventory', icon: Package },
  { to: '/bills', label: 'Sales', icon: BarChart3 },
];

export default function AppLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [counter, setCounter] = useState(
    () => localStorage.getItem('hardwarehub_counter') || 'Counter 1'
  );

  const handleCounterChange = (value) => {
    setCounter(value);
    localStorage.setItem('hardwarehub_counter', value);
  };

  return (
    <div className="no-print flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile/Tablet overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-slate-900 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white">HardwareHub</div>
              <div className="text-[11px] font-medium text-slate-400">POS &amp; Inventory</div>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
          <div className="font-medium text-slate-300">Sri Ganesh Hardware</div>
          <div className="mt-0.5">GSTIN: 29AABCU9603R1ZM</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Calendar className="h-4 w-4 text-slate-400" />
              <span className="font-medium text-slate-800">{getTodayISTLabel()}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
              <Monitor className="h-3.5 w-3.5 text-blue-600" />
              <span className="hidden sm:inline text-slate-500">Shop Counter:</span>
              <select
                value={counter}
                onChange={(e) => handleCounterChange(e.target.value)}
                aria-label="Select shop counter"
                className="bg-transparent font-semibold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="Counter 1">Counter 1</option>
                <option value="Counter 2">Counter 2</option>
              </select>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
