import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import {
  Eye,
  EyeOff,
  User,
  Lock,
  Users,
  ShieldCheck,
  TrendingUp
} from 'lucide-react';
import nameLogo from '../../assets/NameLogo.svg';
import illustration from '../../assets/workforce-clock-illustration.png';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data: tokens } = await authApi.login(email, password);
      localStorage.setItem('access_token', tokens.access_token);
      localStorage.setItem('refresh_token', tokens.refresh_token);
      const { data: user } = await authApi.me();
      setAuth(user, tokens.access_token, tokens.refresh_token);
      navigate('/');
    } catch (err: any) {
      if (err.response?.status === 429) {
        setError('Too many login attempts. Please wait a minute and try again.');
      } else {
        setError(err.response?.data?.error || err.response?.data?.detail || 'Invalid email or password');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen w-full flex font-sans overflow-hidden bg-white">
      {/* LEFT SIDE: Luxury Branded Tech Panel */}
      <div
        className="hidden lg:flex flex-col justify-between lg:w-[55%] xl:w-[60%] h-[calc(100%-16px)] my-2 ml-2 lg:h-[calc(100%-24px)] lg:my-3 lg:ml-3 p-5 lg:p-7 xl:p-8 2xl:p-10 relative z-30 overflow-hidden rounded-[28px] xl:rounded-[32px] border border-white/10 shadow-[0_25px_60px_-15px_rgba(10,14,39,0.5),inset_0_1px_1px_rgba(255,255,255,0.2)]"
        style={{ background: 'linear-gradient(147.99deg, #1E3A8A 0%, #3B38B8 50%, #504CDB 100%)' }}
      >
        {/* Subtle Architectural Dot Grid Overlay */}
        <div
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.7) 1px, transparent 1px)',
            backgroundSize: '24px 24px'
          }}
        />

        {/* Ambient Volumetric Lighting Orbs */}
        <div className="absolute inset-0 overflow-hidden rounded-[32px] pointer-events-none">
          <div className="absolute top-[-15%] left-[-10%] w-[550px] h-[550px] rounded-full bg-gradient-to-br from-indigo-500/20 to-purple-600/20 blur-[130px] animate-float-slow" />
          <div className="absolute bottom-[-15%] right-[-10%] w-[600px] h-[600px] rounded-full bg-gradient-to-tr from-cyan-500/15 via-blue-600/20 to-indigo-600/20 blur-[140px] animate-float-slow animation-delay-300" />
          <div className="absolute top-[35%] right-[15%] w-[320px] h-[320px] rounded-full bg-gradient-to-br from-blue-400/10 to-teal-400/10 blur-[90px] animate-float-slow animation-delay-600" />
        </div>

        {/* Background Illustration Layer (Higher visibility, static without motion) */}
        <div className="absolute -bottom-6 -right-6 lg:-bottom-8 lg:-right-6 xl:-bottom-8 xl:-right-8 w-[72%] max-w-[480px] xl:max-w-[560px] 2xl:max-w-[640px] pointer-events-none z-10 select-none opacity-80 xl:opacity-90 transition-all duration-700">
          {/* Ambient soft backlight glow */}
          <div className="absolute inset-0 bg-gradient-to-tr from-cyan-400/25 via-blue-500/30 to-indigo-500/20 rounded-full blur-[90px] pointer-events-none" />
          <img
            src={illustration}
            alt="Workforce Management Illustration"
            className="relative z-10 w-full h-auto object-contain drop-shadow-[0_25px_45px_rgba(10,14,39,0.45)]"
          />
        </div>

        {/* Top Header Section */}
        <div className="relative z-20">
          {/* Brand Logo */}
          <div className="mb-3 xl:mb-4 opacity-0 animate-fade-in-up">
            <img
              src={nameLogo}
              alt="Fanam Digital"
              className="h-7 xl:h-8 w-auto object-contain drop-shadow-md"
            />
          </div>

          {/* Status Eyebrow Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-xl mb-2.5 xl:mb-3 opacity-0 animate-fade-in-up animation-delay-100">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-400"></span>
            </span>
            <span
              className="text-[10px] xl:text-[10.5px] font-semibold text-cyan-200 tracking-wider uppercase"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            >
              Enterprise Workforce Platform
            </span>
          </div>

          {/* Main Hero Headline */}
          <div className="max-w-[650px]">
            <h1
              className="text-2xl lg:text-[28px] xl:text-[34px] 2xl:text-[42px] font-extrabold text-white leading-[1.16] tracking-[-0.03em] drop-shadow-sm opacity-0 animate-fade-in-up animation-delay-200"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            >
              A Unified Portal for{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-blue-100 to-white">
                Smarter
              </span>{' '}
              Workplace Management
            </h1>

            <p
              className="text-white/80 text-[12.5px] xl:text-[13.5px] 2xl:text-[15px] leading-relaxed pt-1.5 xl:pt-2 max-w-[500px] font-normal opacity-0 animate-fade-in-up animation-delay-300"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              Simplify employee management, streamline processes, and empower your organization with Fanam Digital HRMS Portal.
            </p>
          </div>
        </div>

        {/* Middle Section: 4 Features in a Single Column */}
        <div
          className="flex flex-col gap-1.5 xl:gap-2 2xl:gap-2.5 w-full max-w-[380px] xl:max-w-[420px] relative z-20 my-auto py-1 xl:py-2"
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
        >
          {/* Card 1: For Employees */}
          <div className="bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-xl border border-white/12 hover:border-white/25 p-2.5 xl:p-3 rounded-xl transition-all duration-300 group shadow-md shadow-black/10 flex items-center gap-3 opacity-0 animate-card-slide-in animation-delay-400 hover:scale-[1.01] hover:-translate-y-0.5 cursor-default">
            <div className="w-8 h-8 xl:w-9 xl:h-9 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0 group-hover:scale-110 group-hover:bg-blue-500/30 transition-all duration-300">
              <Users size={16} strokeWidth={2} />
            </div>
            <div>
              <p className="text-white font-bold tracking-tight text-[12.5px] xl:text-[13.5px] mb-0.5" style={{ fontFamily: "'Outfit', sans-serif" }}>
                For Employees
              </p>
              <p className="text-white/70 font-normal text-[11px] xl:text-[11.5px] leading-tight">
                Manage profile, track leaves, and stay updated.
              </p>
            </div>
          </div>

          {/* Card 2: For Administrators */}
          <div className="bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-xl border border-white/12 hover:border-white/25 p-2.5 xl:p-3 rounded-xl transition-all duration-300 group shadow-md shadow-black/10 flex items-center gap-3 opacity-0 animate-card-slide-in animation-delay-500 hover:scale-[1.01] hover:-translate-y-0.5 cursor-default">
            <div className="w-8 h-8 xl:w-9 xl:h-9 rounded-lg bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0 group-hover:scale-110 group-hover:bg-purple-500/30 transition-all duration-300">
              <ShieldCheck size={16} strokeWidth={2} />
            </div>
            <div>
              <p className="text-white font-bold tracking-tight text-[12.5px] xl:text-[13.5px] mb-0.5" style={{ fontFamily: "'Outfit', sans-serif" }}>
                For Administrators
              </p>
              <p className="text-white/70 font-normal text-[11px] xl:text-[11.5px] leading-tight">
                Oversee workforce, policies, and reports.
              </p>
            </div>
          </div>

          {/* Card 3: Real-time Insights */}
          <div className="bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-xl border border-white/12 hover:border-white/25 p-2.5 xl:p-3 rounded-xl transition-all duration-300 group shadow-md shadow-black/10 flex items-center gap-3 opacity-0 animate-card-slide-in animation-delay-600 hover:scale-[1.01] hover:-translate-y-0.5 cursor-default">
            <div className="w-8 h-8 xl:w-9 xl:h-9 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0 group-hover:scale-110 group-hover:bg-sky-500/30 transition-all duration-300">
              <TrendingUp size={16} strokeWidth={2} />
            </div>
            <div>
              <p className="text-white font-bold tracking-tight text-[12.5px] xl:text-[13.5px] mb-0.5" style={{ fontFamily: "'Outfit', sans-serif" }}>
                Real-time Insights
              </p>
              <p className="text-white/70 font-normal text-[11px] xl:text-[11.5px] leading-tight">
                Make data-driven decisions with confidence.
              </p>
            </div>
          </div>

          {/* Card 4: Secure & Reliable */}
          <div className="bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-xl border border-white/12 hover:border-white/25 p-2.5 xl:p-3 rounded-xl transition-all duration-300 group shadow-md shadow-black/10 flex items-center gap-3 opacity-0 animate-card-slide-in animation-delay-700 hover:scale-[1.01] hover:-translate-y-0.5 cursor-default">
            <div className="w-8 h-8 xl:w-9 xl:h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0 group-hover:scale-110 group-hover:bg-emerald-500/30 transition-all duration-300">
              <Lock size={16} strokeWidth={2} />
            </div>
            <div>
              <p className="text-white font-bold tracking-tight text-[12.5px] xl:text-[13.5px] mb-0.5" style={{ fontFamily: "'Outfit', sans-serif" }}>
                Secure & Reliable
              </p>
              <p className="text-white/70 font-normal text-[11px] xl:text-[11.5px] leading-tight">
                Enterprise-grade security to protect your data.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Trust & Compliance Badges */}
        <div
          className="relative z-20 flex items-center justify-between pt-2.5 border-t border-white/10 text-white/60 text-[10.5px] xl:text-[11px] opacity-0 animate-fade-in-up animation-delay-800"
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-medium text-white/80">Enterprise Portal Active</span>
          </div>
          <span className="font-medium text-white/60">256-Bit SSL Encrypted &bull; ISO 27001 Certified</span>
        </div>
      </div>

      {/* RIGHT SIDE: Login Form */}
      <div className="w-full lg:w-[45%] xl:w-[40%] h-full flex flex-col relative bg-white shrink-0 z-20">
        {/* Centered Form Container */}
        <div className="flex-1 flex flex-col justify-center px-8 sm:px-12 xl:px-16 2xl:px-20 py-4 xl:py-8">
          {/* Logo (Increased size + tight bottom spacing) */}
          <div className="mb-2.5 xl:mb-3 opacity-0 animate-slide-in-left">
            <img src="/fanam-logo.png" alt="Fanam Digital" className="h-[42px] xl:h-[48px] w-auto object-contain" />
          </div>

          <div className="w-full max-w-[420px] opacity-0 animate-form-reveal animation-delay-200">
            {/* Header (No extra top spacing) */}
            <div className="text-left mb-4 xl:mb-5">
              <h1
                className="text-[26px] xl:text-[30px] 2xl:text-[34px] font-extrabold text-[#1E224F] tracking-tight leading-tight mb-1"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                Welcome
              </h1>
              <p className="text-[13px] xl:text-[14px] text-slate-500 font-medium leading-relaxed" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                A community to manage workforce and daily tasks seamlessly.
              </p>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="mb-4 bg-rose-50 border border-rose-100 text-rose-600 text-xs xl:text-sm px-4 py-2.5 rounded-xl flex items-center gap-2">
                <span className="font-bold shrink-0">&bull;</span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 xl:space-y-3.5" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              {/* Email Field (Rectangle Style) */}
              <div>
                <label htmlFor="email" className="block text-[13px] xl:text-[13.5px] font-bold text-[#2A2B5E] mb-1.5 ml-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User size={17} strokeWidth={2.5} />
                  </div>
                  <input
                    id="email"
                    type="email"
                    required
                    autoFocus
                    placeholder="Enter your email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 xl:py-3 bg-slate-50/50 border-[1.5px] border-slate-200 rounded-xl text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#504CDB] focus:ring-2 focus:ring-[#504CDB]/15 transition-all font-medium"
                  />
                </div>
              </div>

              {/* Password Field (Rectangle Style) */}
              <div>
                <label htmlFor="password" className="block text-[13px] xl:text-[13.5px] font-bold text-[#2A2B5E] mb-1.5 ml-1">
                  Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock size={17} strokeWidth={2.5} />
                  </div>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Enter your password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full pl-10 pr-12 py-2.5 xl:py-3 bg-slate-50/50 border-[1.5px] border-slate-200 rounded-xl text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#504CDB] focus:ring-2 focus:ring-[#504CDB]/15 transition-all font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(p => !p)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#504CDB] transition-colors cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                  </button>
                </div>
              </div>

              {/* Remember Me & Forget Password */}
              <div className="flex items-center justify-between pt-0.5 px-1 pb-0.5">
                <label className="flex items-center gap-2 cursor-pointer group">
                  <div className="relative flex items-center justify-center w-[17px] h-[17px]">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={e => setRememberMe(e.target.checked)}
                      className="peer appearance-none w-[17px] h-[17px] rounded-md border-[1.5px] border-slate-300 checked:border-[#504CDB] checked:bg-[#504CDB] transition-colors cursor-pointer"
                    />
                    <svg className="absolute w-2.5 h-2.5 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M2 7L5.5 10.5L12 3" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <span className="text-[13px] font-medium text-slate-500 group-hover:text-slate-700 transition-colors select-none">Remember me</span>
                </label>

                <Link
                  to="/forgot-password"
                  className="text-[13px] font-medium text-slate-500 hover:text-[#504CDB] transition-colors"
                >
                  Forget password
                </Link>
              </div>

              {/* Login Button (Rectangle Style) */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 xl:py-3 px-5 text-white font-bold text-[15px] xl:text-[16px] rounded-xl transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer mt-3 xl:mt-4 tracking-wide hover:opacity-95 hover:shadow-lg hover:shadow-[#504CDB]/25 active:scale-[0.99]"
                style={{
                  background: 'linear-gradient(147.99deg, #1E3A8A 0%, #3B38B8 50%, #504CDB 100%)',
                  fontFamily: "'Outfit', sans-serif"
                }}
              >
                {loading ? (
                  <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>Login</span>
                )}
              </button>
            </form>
          </div>

          {/* Footer at bottom */}
          <div className="text-[11px] text-slate-400 font-medium mt-4 xl:mt-6 opacity-0 animate-fade-in-up animation-delay-800" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            &copy; 2026 Fanam Digital. All rights reserved. Registered Enterprise Suite.
          </div>
        </div>
      </div>
    </div>
  );
}
