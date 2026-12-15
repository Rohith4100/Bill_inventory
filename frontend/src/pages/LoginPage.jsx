import { AlertCircle, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button, Input } from '../components/ui/UiPrimitives';
import { useAuth } from '../context/AuthContext';
import { getApiError } from '../lib/api';

export default function LoginPage() {
  const { user, login, sessionExpired } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!username.trim() || !password) {
      setErrorMsg('Please enter both username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedIn = await login(username.trim(), password);
      toast.success(`Signed in to ${loggedIn.counterName} as ${loggedIn.displayName}`);
      navigate('/', { replace: true });
    } catch (err) {
      setErrorMsg(getApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left Branding & Illustration Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-slate-900 p-10 text-white">
        <div className="flex items-center gap-3">
          <img
            src="/images/logo.jpg"
            alt="HardwareHub Logo"
            className="h-11 w-11 rounded-xl object-cover shadow-md ring-1 ring-white/20"
          />
          <div>
            <div className="text-xl font-bold tracking-tight">HardwareHub</div>
            <div className="text-xs text-slate-400">Retail Billing &amp; Inventory System</div>
          </div>
        </div>

        <div className="my-8 space-y-6">
          <div className="overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-800/60 shadow-2xl">
            <img
              src="/images/login-illustration.jpg"
              alt="HardwareHub Counter Illustration"
              className="h-80 w-full object-cover"
            />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold leading-snug">
              Fast, reliable GST billing for dual hardware counters.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Shared central MongoDB inventory, atomic stock control, sequential invoices, and
              real-time counter sales analytics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>HTTP-only cookie session &amp; counter-attributed billing</span>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="flex w-full items-center justify-center p-6 sm:p-10 lg:w-1/2">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="flex items-center gap-3 lg:hidden">
            <img
              src="/images/logo.jpg"
              alt="HardwareHub Logo"
              className="h-10 w-10 rounded-xl object-cover"
            />
            <div>
              <div className="text-lg font-bold text-slate-900">HardwareHub</div>
              <div className="text-xs text-slate-500">POS &amp; Inventory</div>
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900">Counter Sign In</h2>
            <p className="mt-1 text-sm text-slate-500">
              Sign in with your assigned counter credentials to start billing.
            </p>
          </div>

          {sessionExpired && !errorMsg && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>Your session has expired. Please sign in again to continue.</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. counter1 or counter2"
                  className="pl-9"
                  disabled={submitting}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="pl-9 pr-10"
                  disabled={submitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={submitting}
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </Button>
          </form>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
            <div className="font-semibold text-slate-800">Demo Counter Accounts</div>
            <div className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
              <div>
                <span className="font-medium text-slate-900">Counter 1:</span>{' '}
                <code>counter1</code> / <code>Counter1@123</code>
              </div>
              <div>
                <span className="font-medium text-slate-900">Counter 2:</span>{' '}
                <code>counter2</code> / <code>Counter2@123</code>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
