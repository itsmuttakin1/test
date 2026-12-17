import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { fetchKeyInfo, MBoxApiError } from '../services/mboxApi';
import {
  DEFAULT_API_URL,
  getAdminPassword,
  getStoredApiConfig,
  isAdminAuthenticated,
  normalizeApiUrl,
  saveStoredApiConfig,
  setAdminAuthenticated,
  setAdminPassword,
} from '../services/storage';
import { KeyInfo } from '../types/mbox';

interface AdminPanelProps {
  onNavigateHome: () => void;
  onKeyVerified?: (info: KeyInfo) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  onNavigateHome,
  onKeyVerified,
}) => {
  const [authenticated, setAuthenticated] = useState<boolean>(() =>
    isAdminAuthenticated()
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const initialConfig = getStoredApiConfig();
  const [apiUrl, setApiUrl] = useState<string>(initialConfig.apiUrl || DEFAULT_API_URL);
  const [apiKey, setApiKey] = useState<string>(initialConfig.apiKey || '');
  const [showApiKey, setShowApiKey] = useState(false);

  const [testing, setTesting] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [keyInfo, setKeyInfo] = useState<KeyInfo | null>(null);

  // Change password state
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);

  const runKeyTest = async (urlToTest: string, keyToTest: string) => {
    const trimmedKey = keyToTest.trim();
    if (!trimmedKey) {
      setKeyInfo(null);
      setTestError('Please enter an API key before testing.');
      return;
    }

    setTesting(true);
    setTestError(null);
    setKeyInfo(null);

    try {
      const info = await fetchKeyInfo(urlToTest, trimmedKey);
      setKeyInfo(info);
      onKeyVerified?.(info);
    } catch (err) {
      if (err instanceof MBoxApiError && err.code === 'DOMAIN_LOCKED') {
        setTestError(err.message);
      } else {
        setTestError((err as Error).message || 'Failed to verify API key.');
      }
    } finally {
      setTesting(false);
    }
  };

  // Automatically check existing saved key once when opening authenticated panel
  useEffect(() => {
    if (authenticated && initialConfig.apiKey) {
      runKeyTest(initialConfig.apiUrl, initialConfig.apiKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = getAdminPassword();
    if (loginPassword === expected) {
      setAdminAuthenticated(true);
      setAuthenticated(true);
      setLoginPassword('');
      setLoginError(null);
    } else {
      setLoginError('Incorrect admin password.');
    }
  };

  const handleLogout = () => {
    setAdminAuthenticated(false);
    setAuthenticated(false);
    setSaveMessage(null);
    setTestError(null);
  };

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);

    const saved = saveStoredApiConfig(apiUrl || DEFAULT_API_URL, apiKey);
    setApiUrl(saved.apiUrl);
    setApiKey(saved.apiKey);
    setSaveMessage('Saved to browser storage.');

    await runKeyTest(saved.apiUrl, saved.apiKey);
  };

  const handleResetDefaultUrl = () => {
    setApiUrl(normalizeApiUrl(DEFAULT_API_URL));
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(null);

    const expected = getAdminPassword();
    if (currentPass !== expected) {
      setPassError('Current password is incorrect.');
      return;
    }
    if (newPass.trim().length < 4) {
      setPassError('New password must be at least 4 characters.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassError('New passwords do not match.');
      return;
    }

    setAdminPassword(newPass);
    setCurrentPass('');
    setNewPass('');
    setConfirmPass('');
    setPassSuccess('Admin password updated successfully.');
  };

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#0A0B0F] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12151D] p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Abox
            </a>
          </div>

          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-rose-600/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Abox Admin</h1>
              <p className="text-xs text-slate-400">
                Enter your admin password to manage API settings.
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Admin Password
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showLoginPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter password"
                  autoFocus
                  required
                  className="w-full rounded-lg border border-white/10 bg-[#0A0B0F] px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((s) => !s)}
                  aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                >
                  {showLoginPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              Unlock Admin
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0B0F] text-[#F4F5F7]">
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-[#0D0F15]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Abox
            </a>
            <span className="text-slate-700" aria-hidden="true">
              /
            </span>
            <h1 className="text-base font-bold text-white truncate">
              Abox Admin Settings
            </h1>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock Admin
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* API Configuration & Key Verification */}
        <section className="rounded-xl border border-white/10 bg-[#12151D] p-5 sm:p-6 space-y-6">
          <div className="border-b border-white/10 pb-4">
            <h2 className="text-base font-semibold text-white">
              Abox Streaming API Connection
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Paste your M BOX API Base URL and API Key. Saved in browser storage and applied immediately across Abox.
            </p>
          </div>

          <form onSubmit={handleSaveAndTest} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="mbox-api-url"
                    className="block text-xs font-medium text-slate-300"
                  >
                    API Base URL
                  </label>
                  <button
                    type="button"
                    onClick={handleResetDefaultUrl}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset default
                  </button>
                </div>
                <input
                  id="mbox-api-url"
                  type="url"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="https://mbox-api.onrender.com"
                  required
                  className="w-full rounded-lg border border-white/10 bg-[#0A0B0F] px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="mbox-api-key"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  API Key
                </label>
                <div className="relative">
                  <input
                    id="mbox-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Paste your x-api-key here"
                    className="w-full rounded-lg border border-white/10 bg-[#0A0B0F] px-3.5 py-2.5 pr-10 text-sm font-mono text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((s) => !s)}
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                  >
                    {showApiKey ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={testing}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                {testing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {testing ? 'Testing Connection...' : 'Save & Test'}
              </button>

              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateHome();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-sm font-medium text-slate-200 transition-colors"
              >
                Open Abox
              </a>

              {saveMessage && (
                <span className="text-xs text-emerald-400 font-medium">
                  {saveMessage}
                </span>
              )}
            </div>
          </form>

          {/* Key Test Result */}
          {testError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-rose-200">
                  API Key Verification Failed
                </h3>
                <p className="text-xs text-rose-300/90 mt-1">{testError}</p>
              </div>
            </div>
          )}

          {keyInfo && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-5 space-y-4">
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <h3 className="text-sm font-semibold">
                  API Key Verified & Active
                </h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-lg border border-white/10 bg-[#0A0B0F] p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Owner</p>
                  <p className="text-sm font-semibold text-white mt-1 truncate">
                    {keyInfo.owner}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#0A0B0F] p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Expiry</p>
                  <p className="text-sm font-semibold text-white mt-1 tabular-nums">
                    {keyInfo.expiryDate}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#0A0B0F] p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Days Left</p>
                  <p className="text-sm font-semibold text-white mt-1 font-mono tabular-nums">
                    {keyInfo.daysLeft}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#0A0B0F] p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Request Count</p>
                  <p className="text-sm font-semibold text-white mt-1 font-mono tabular-nums">
                    {keyInfo.requestCount}
                  </p>
                </div>
              </div>

              {/* Permissions Row */}
              <div className="rounded-lg border border-white/10 bg-[#0A0B0F] p-3.5">
                <p className="text-[11px] font-medium text-slate-400 mb-2">
                  Key Permissions
                </p>
                <div className="flex flex-wrap items-center gap-6 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    {keyInfo.permissions.tv ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span className={keyInfo.permissions.tv ? 'text-white' : 'text-slate-500'}>
                      Live TV ({keyInfo.permissions.tv ? 'Allowed' : 'Disabled'})
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    {keyInfo.permissions.movie ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span className={keyInfo.permissions.movie ? 'text-white' : 'text-slate-500'}>
                      Movies ({keyInfo.permissions.movie ? 'Allowed' : 'Disabled'})
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    {keyInfo.permissions.anime ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span className={keyInfo.permissions.anime ? 'text-white' : 'text-slate-500'}>
                      Anime ({keyInfo.permissions.anime ? 'Allowed' : 'Disabled'})
                    </span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Change Admin Password */}
        <section className="rounded-xl border border-white/10 bg-[#12151D] p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-white/10 pb-4">
            <ShieldCheck className="w-5 h-5 text-slate-300" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Admin Security
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Change the password required to access Abox Admin.
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4 max-w-xl">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="current-admin-pass"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Current Password
                </label>
                <input
                  id="current-admin-pass"
                  type="password"
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  required
                  className="w-full rounded-lg border border-white/10 bg-[#0A0B0F] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-admin-pass"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  New Password
                </label>
                <input
                  id="new-admin-pass"
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  required
                  className="w-full rounded-lg border border-white/10 bg-[#0A0B0F] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-admin-pass"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="confirm-admin-pass"
                  type="password"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  required
                  className="w-full rounded-lg border border-white/10 bg-[#0A0B0F] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>

            {passError && (
              <p className="text-xs text-rose-400 font-medium">{passError}</p>
            )}
            {passSuccess && (
              <p className="text-xs text-emerald-400 font-medium">{passSuccess}</p>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Update Password
            </button>
          </form>
        </section>
      </main>
    </div>
  );
};
