import React, { useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  Phone,
  ShieldCheck,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Store,
  KeyRound,
  Delete,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../services/AuthContext';
import { DEMO_STAFF_ACCOUNTS } from '../services/authService';
import { UserRole } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const {
    user,
    loading,
    error,
    authModalMode,
    openAuthModal,
    loginWithEmail,
    loginWithPin,
    registerWithEmail,
    loginWithGoogle,
    loginWithDemoRole,
    sendPasswordReset,
    clearError,
  } = useAuth();

  // Form states
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [staffPin, setStaffPin] = useState('1234');
  const [storeLocation, setStoreLocation] = useState('Nairobi Main Store');
  const [role, setRole] = useState<UserRole>('cashier');
  const [showPassword, setShowPassword] = useState(false);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
      onClose();
    } catch {
      // Error handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handlePinSignIn = async (e?: React.FormEvent, customPin?: string) => {
    if (e) e.preventDefault();
    const pinToSubmit = customPin || pin;
    if (!pinToSubmit || pinToSubmit.trim().length === 0) return;
    setSubmitting(true);
    try {
      await loginWithPin(pinToSubmit);
      setPin('');
      onClose();
    } catch {
      // Error handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handlePinDigit = (digit: string) => {
    if (pin.length >= 6) return;
    const newPin = pin + digit;
    setPin(newPin);
    if (newPin.length === 4) {
      // Auto-submit 4-digit PIN for rapid cashier/staff login
      handlePinSignIn(undefined, newPin);
    }
  };

  const handlePinBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
  };

  const handlePinClear = () => {
    setPin('');
    clearError();
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !displayName) return;
    setSubmitting(true);
    try {
      await registerWithEmail(email, password, displayName, role, phone);
      onClose();
    } catch {
      // Error handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    try {
      await loginWithGoogle();
      onClose();
    } catch {
      // Error handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setSubmitting(true);
    setResetSuccessMessage(null);
    try {
      await sendPasswordReset(email);
      setResetSuccessMessage(
        `A password reset link has been dispatched to ${email}. Please check your inbox.`
      );
    } catch {
      // Error handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSwitch = async (targetRole: UserRole) => {
    setSubmitting(true);
    try {
      await loginWithDemoRole(targetRole);
      onClose();
    } catch {
      // Error handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
      <div
        id="auth-modal-card"
        className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-8"
      >
        {/* Header Bar */}
        <div className="bg-slate-900 px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-400">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">
                {authModalMode === 'pin' && 'Quick Staff PIN Login'}
                {authModalMode === 'signin' && 'Sign in with Email'}
                {authModalMode === 'signup' && 'Register New Staff Member'}
                {authModalMode === 'forgot' && 'Reset Store Password'}
              </h2>
              <p className="text-xs text-slate-400">KANGI Stock & Point-of-Sale System</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              clearError();
              setResetSuccessMessage(null);
              openAuthModal('pin');
            }}
            className={`flex items-center gap-1.5 pb-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
              authModalMode === 'pin'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Staff PIN</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearError();
              setResetSuccessMessage(null);
              openAuthModal('signin');
            }}
            className={`flex items-center gap-1.5 pb-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
              authModalMode === 'signin'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Email Login</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearError();
              setResetSuccessMessage(null);
              openAuthModal('signup');
            }}
            className={`flex items-center gap-1.5 pb-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
              authModalMode === 'signup'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Create Staff</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearError();
              setResetSuccessMessage(null);
              openAuthModal('forgot');
            }}
            className={`flex items-center gap-1.5 pb-3 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all ${
              authModalMode === 'forgot'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>Forgot Password</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 space-y-5">
          {/* Error Notification */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 animate-fadeIn">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">{error}</div>
            </div>
          )}

          {/* Reset Success */}
          {resetSuccessMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 animate-fadeIn">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1">{resetSuccessMessage}</div>
            </div>
          )}

          {/* ================= MODE: PIN LOGIN ================= */}
          {authModalMode === 'pin' && (
            <div className="space-y-4">
              <div className="text-center">
                <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mb-2">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Enter Your Staff PIN</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Instant POS & stock counter sign-in with your assigned 4-digit code
                </p>
              </div>

              {/* PIN Display & Input */}
              <form onSubmit={handlePinSignIn} className="space-y-4">
                <div className="flex items-center justify-center gap-3 my-2">
                  {[0, 1, 2, 3].map((index) => {
                    const digit = pin[index];
                    return (
                      <div
                        key={index}
                        className={`h-12 w-12 rounded-xl border-2 flex items-center justify-center text-xl font-bold transition-all ${
                          digit
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm'
                            : 'border-slate-300 bg-slate-50 text-slate-300'
                        }`}
                      >
                        {digit ? '●' : '○'}
                      </div>
                    );
                  })}
                </div>

                {/* Hidden / Keyboard Direct Input */}
                <div className="relative max-w-xs mx-auto">
                  <input
                    type="password"
                    maxLength={6}
                    pattern="[0-9]*"
                    inputMode="numeric"
                    autoFocus
                    value={pin}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setPin(val);
                      if (val.length === 4) {
                        handlePinSignIn(undefined, val);
                      }
                    }}
                    placeholder="Type PIN or use keypad below"
                    className="w-full text-center tracking-widest text-sm font-bold py-2 px-4 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                  />
                </div>

                {/* Interactive Keypad */}
                <div className="max-w-xs mx-auto grid grid-cols-3 gap-2 pt-1">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handlePinDigit(num)}
                      className="h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-sm font-bold text-slate-800 active:scale-95 transition-all shadow-2xs"
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handlePinClear}
                    title="Clear PIN"
                    className="h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 text-xs font-bold text-slate-600 hover:text-rose-700 active:scale-95 transition-all flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePinDigit('0')}
                    className="h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-sm font-bold text-slate-800 active:scale-95 transition-all shadow-2xs"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handlePinBackspace}
                    title="Backspace"
                    className="h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-200 text-xs font-bold text-slate-600 hover:text-amber-700 active:scale-95 transition-all flex items-center justify-center"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={submitting || loading || pin.length < 4}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-500 active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  {submitting ? (
                    <span>Verifying PIN...</span>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>Unlock Staff Session</span>
                    </>
                  )}
                </button>
              </form>

              {/* Quick PIN Chips for testing */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-slate-600">Quick Test PINs:</span>
                  <span className="text-[10px] text-slate-400">Click to autofill & log in</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEMO_STAFF_ACCOUNTS.map((s) => (
                    <button
                      key={s.role}
                      type="button"
                      onClick={() => {
                        setPin(s.pin);
                        handlePinSignIn(undefined, s.pin);
                      }}
                      className="flex items-center justify-between p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50/70 hover:border-emerald-300 text-left transition-all group"
                    >
                      <div className="flex items-center gap-2">
                        <img
                          src={s.avatar}
                          alt={s.name}
                          className="h-5 w-5 rounded-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <div className="text-[11px] font-bold text-slate-800 group-hover:text-emerald-900 leading-tight">
                            {s.name.split(' ')[0]} ({s.role.toUpperCase()})
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold bg-white px-1.5 py-0.5 rounded border border-slate-300 text-slate-700 group-hover:border-emerald-400 group-hover:text-emerald-700">
                        {s.pin}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= MODE: EMAIL SIGN IN ================= */}
          {authModalMode === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Email Address / Staff ID
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. admin@kangistock.co.ke"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => openAuthModal('forgot')}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-500 active:scale-[0.98] transition-all disabled:opacity-50"
              >
                {submitting ? (
                  <span>Authenticating...</span>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Sign In with Email</span>
                  </>
                )}
              </button>

              <div className="relative my-4 flex items-center justify-center">
                <div className="w-full border-t border-slate-200"></div>
                <span className="bg-white px-3 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Or Connect With
                </span>
              </div>

              {/* Google Sign In Button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting || loading}
                className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white py-2.5 px-4 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google Account</span>
              </button>
            </form>
          )}

          {/* ================= MODE: SIGN UP ================= */}
          {authModalMode === 'signup' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name / Staff Name
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Kelvin Mutua"
                    className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="staff@store.co.ke"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phone / M-Pesa
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 700 000 000"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Assigned Store Role
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { r: 'cashier', label: 'Cashier / POS', desc: 'Add/delete to cart, POS sales' },
                    { r: 'clerk', label: 'Stock Clerk', desc: 'Add/delete to cart, restock' },
                    { r: 'manager', label: 'Store Manager', desc: 'Add/delete to cart, CRM' },
                    { r: 'admin', label: 'Store Owner', desc: 'Add, edit, delete products' },
                  ].map((item) => (
                    <button
                      key={item.r}
                      type="button"
                      onClick={() => setRole(item.r as UserRole)}
                      className={`p-2 rounded-xl border text-left transition-all ${
                        role === item.r
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{item.label}</div>
                      <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                        {item.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-10 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2 p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-500 active:scale-[0.98] transition-all disabled:opacity-50"
              >
                {submitting ? (
                  <span>Creating Account...</span>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Register Staff Member</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* ================= MODE: FORGOT PASSWORD ================= */}
          {authModalMode === 'forgot' && (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Enter your registered store email address below and we will send you a password reset link to regain access.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. admin@kangistock.co.ke"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-500 active:scale-[0.98] transition-all disabled:opacity-50"
              >
                {submitting ? <span>Sending Link...</span> : <span>Send Password Reset Link</span>}
              </button>
            </form>
          )}

          {/* ================= 1-CLICK DEMO STAFF SWITCHER ================= */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                <span>Instant Demo Staff Switcher (1-Click)</span>
              </div>
              <span className="text-[10px] text-slate-500">Instant Role Testing</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_STAFF_ACCOUNTS.map((staff) => {
                const isCurrent = user?.role === staff.role && user?.email === staff.email;
                return (
                  <button
                    key={staff.role}
                    type="button"
                    onClick={() => handleDemoSwitch(staff.role)}
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                      isCurrent
                        ? 'border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={staff.avatar}
                        alt={staff.name}
                        className="h-8 w-8 rounded-full object-cover border border-slate-300"
                        referrerPolicy="no-referrer"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900">{staff.name}</span>
                          {isCurrent && (
                            <span className="rounded bg-emerald-200 px-1 py-0.2 text-[9px] font-bold text-emerald-800">
                              Active
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 block">
                          {staff.title} • PIN: <strong className="text-slate-700 font-mono">{staff.pin}</strong>
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 bg-slate-50 px-6 py-3 text-center text-xs text-slate-500">
          Secure Firebase Authentication, PIN Access & Firestore Cloud
        </div>
      </div>
    </div>
  );
};

