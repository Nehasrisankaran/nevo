import { useState, useEffect, useRef } from 'react';
import {
  KeyRound, ExternalLink, Copy, Check, RefreshCw, ShieldOff,
  ShieldCheck, Loader2, CheckCircle2, XCircle, AlertTriangle, LogIn,
} from 'lucide-react';
import { projectManagerService } from '../../../services/projectManagerService';

type FlowStatus = 'idle' | 'initiated' | 'polling' | 'success' | 'error';

interface DeviceFlow {
  user_code: string;
  verification_uri: string;
  message: string;
  expires_in: number;
}

interface TeamsReAuthPanelProps {
  onReAuthComplete?: () => void;
}

export default function TeamsReAuthPanel({ onReAuthComplete }: TeamsReAuthPanelProps) {
  const [flowStatus, setFlowStatus] = useState<FlowStatus>('idle');
  const [deviceFlow, setDeviceFlow] = useState<DeviceFlow | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [pollCount, setPollCount] = useState(0);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  const startCountdown = (seconds: number) => {
    setSecondsLeft(seconds);
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(countdownRef.current!);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  const startPolling = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    setFlowStatus('polling');
    setPollCount(0);

    pollIntervalRef.current = setInterval(async () => {
      setPollCount((c) => c + 1);
      try {
        const res = await projectManagerService.pollDeviceLogin();
        const data = res.data;

        if (data.status === 'success') {
          clearInterval(pollIntervalRef.current!);
          if (countdownRef.current) clearInterval(countdownRef.current);
          setFlowStatus('success');
          setSuccessMsg(data.detail || `Teams re-authenticated as ${data.username}.`);
          if (onReAuthComplete) setTimeout(onReAuthComplete, 1500);
        } else if (data.status === 'error') {
          clearInterval(pollIntervalRef.current!);
          setFlowStatus('error');
          setErrorMsg(data.detail || 'Authentication failed.');
        }
        // status === 'pending' → keep polling
      } catch {
        // Network errors are transient; keep polling
      }
    }, 5000);
  };

  const handleInitiate = async () => {
    setFlowStatus('idle');
    setDeviceFlow(null);
    setErrorMsg('');
    setSuccessMsg('');
    setFlowStatus('initiated');

    try {
      const res = await projectManagerService.initiateDeviceLogin();
      const data = res.data;

      if (data.status === 'error') {
        setFlowStatus('error');
        setErrorMsg(data.detail || 'Failed to start device login.');
        return;
      }

      setDeviceFlow({
        user_code: data.user_code,
        verification_uri: data.verification_uri,
        message: data.message,
        expires_in: data.expires_in || 900,
      });
      startCountdown(data.expires_in || 900);
      startPolling();
    } catch (err: any) {
      setFlowStatus('error');
      setErrorMsg(err.response?.data?.detail || err.message || 'Network error.');
    }
  };

  const handleReset = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    setFlowStatus('idle');
    setDeviceFlow(null);
    setErrorMsg('');
    setSuccessMsg('');
    setPollCount(0);
  };

  const handleCopy = () => {
    if (deviceFlow?.user_code) {
      navigator.clipboard.writeText(deviceFlow.user_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  const isPolling = flowStatus === 'polling';

  return (
    <div className="bg-white dark:bg-[#131b2e] border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-sm">
          <KeyRound size={15} className="text-white" />
        </div>
        <div>
          <h2 className="font-bold text-sm text-slate-900 dark:text-white">Teams Token Re-Authentication</h2>
          <p className="text-xs text-slate-400">
            Revoke or refresh the Teams bot Microsoft Graph token via browser device code flow
          </p>
        </div>
        <span className="ml-auto text-[10px] font-mono bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800/60 px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider">
          Admin Only
        </span>
      </div>

      <div className="p-6 space-y-5">

        {/* Success State */}
        {flowStatus === 'success' && (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-5 flex items-start gap-3">
            <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm text-emerald-900 dark:text-emerald-200">Re-Authentication Successful!</div>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">{successMsg}</p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                Teams reminders and Graph API calls will now work with the new token. The activity log has been updated.
              </p>
              <button
                onClick={handleReset}
                className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 underline hover:text-emerald-900 dark:hover:text-emerald-200"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Error State */}
        {flowStatus === 'error' && (
          <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl p-5 flex items-start gap-3">
            <XCircle size={20} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm text-rose-900 dark:text-rose-200">Authentication Failed</div>
              <p className="text-xs font-mono text-rose-700 dark:text-rose-300 bg-white/80 dark:bg-slate-900/80 p-2 rounded border border-rose-200 dark:border-rose-800/60">{errorMsg}</p>
              <button
                onClick={handleReset}
                className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-400 underline hover:text-rose-900 dark:hover:text-rose-200"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* Device Flow Active */}
        {(flowStatus === 'initiated' || flowStatus === 'polling') && deviceFlow && (
          <div className="space-y-4">
            {/* Step Guide */}
            <div className="flex flex-col sm:flex-row gap-3">
              {[
                { step: '1', label: 'Open Login URL', desc: 'Click the link below to open Microsoft device login in your browser', color: 'blue' },
                { step: '2', label: 'Enter the Code', desc: 'Type or paste the code shown below into the Microsoft login page', color: 'indigo' },
                { step: '3', label: 'Wait for Confirmation', desc: 'This panel will auto-confirm and update the token cache', color: 'emerald' },
              ].map((s) => (
                <div key={s.step} className="flex-1 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
                  <div className={`w-6 h-6 rounded-full bg-${s.color}-100 dark:bg-${s.color}-950/60 text-${s.color}-700 dark:text-${s.color}-400 flex items-center justify-center font-bold text-xs`}>
                    {s.step}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{s.label}</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>

            {/* Login URL */}
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 rounded-xl p-4 space-y-2">
              <div className="text-xs font-bold text-blue-900 dark:text-blue-200 uppercase tracking-wider">Step 1 — Open This URL:</div>
              <a
                href={deviceFlow.verification_uri}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-blue-700 dark:text-blue-400 font-mono text-sm font-semibold hover:text-blue-900 dark:hover:text-blue-300 hover:underline"
              >
                <ExternalLink size={14} className="shrink-0" />
                <span>{deviceFlow.verification_uri}</span>
              </a>
            </div>

            {/* Code Display */}
            <div className="bg-indigo-50 dark:bg-indigo-950/40 border-2 border-indigo-300 dark:border-indigo-800/80 border-dashed rounded-xl p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">Step 2 — Enter This Code on Microsoft Login Page:</div>
                <div className="font-mono text-3xl font-extrabold text-indigo-900 dark:text-indigo-200 tracking-[0.4em]">
                  {deviceFlow.user_code}
                </div>
                {secondsLeft > 0 && (
                  <div className="text-xs text-indigo-500 dark:text-indigo-400 font-medium">
                    Expires in: <span className="font-bold font-mono">{formatTime(secondsLeft)}</span>
                  </div>
                )}
              </div>
              <button
                onClick={handleCopy}
                className="flex-shrink-0 flex flex-col items-center gap-1 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-all font-semibold text-xs shadow cursor-pointer"
              >
                {copied ? <Check size={18} /> : <Copy size={18} />}
                <span>{copied ? 'Copied!' : 'Copy Code'}</span>
              </button>
            </div>

            {/* Polling Status */}
            <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3">
              <Loader2 size={16} className="text-indigo-600 dark:text-indigo-400 animate-spin shrink-0" />
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Step 3 — Waiting for you to complete login in browser...
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Checked {pollCount} time{pollCount !== 1 ? 's' : ''}. Auto-checking every 5 seconds.
                  Once you complete login, this panel will update automatically.
                </p>
              </div>
              <button
                onClick={handleReset}
                className="ml-auto text-xs text-slate-500 dark:text-slate-400 underline hover:text-slate-700 dark:hover:text-slate-200 font-medium whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Idle State — Action Buttons */}
        {flowStatus === 'idle' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Initiate Re-Auth */}
            <div className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 border border-amber-200 dark:border-amber-900/50 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-sm">
                  <LogIn size={17} />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">Re-Authenticate Teams Token</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Refresh the bot's Microsoft login via browser</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Generates a device code and login URL. Open the link in your browser, enter the code, and the token cache will be automatically updated. Works without needing terminal access.
              </p>
              <button
                onClick={handleInitiate}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-semibold text-xs rounded-xl shadow transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound size={14} />
                <span>Generate Login Code &amp; URL</span>
              </button>
            </div>

            {/* Token Health Check */}
            <div className="bg-gradient-to-br from-slate-50 to-blue-50/40 dark:from-slate-900/60 dark:to-blue-950/20 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <ShieldCheck size={17} />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">How This Works</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Microsoft Device Code Flow</p>
                </div>
              </div>
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-start gap-2">
                  <span className="text-blue-500 font-bold mt-0.5">①</span>
                  <span>Click "Generate Login Code" — backend initiates MSAL device code flow and returns a code + URL</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-indigo-500 font-bold mt-0.5">②</span>
                  <span>Open the URL in your browser, enter the code — you log in with your Microsoft 365 account</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-emerald-500 font-bold mt-0.5">③</span>
                  <span>This panel polls the backend every 5 seconds — once detected, updates token cache and logs to Activity Log</span>
                </div>
              </div>
              <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                <AlertTriangle size={11} className="text-amber-500 shrink-0" />
                <span>Token expiry typically ~90 days. Refresh when "AUTH RE-LOGIN REQUIRED" appears in the log.</span>
              </div>
            </div>
          </div>
        )}

        {/* Loading initiated state (before flow returned) */}
        {flowStatus === 'initiated' && !deviceFlow && (
          <div className="flex items-center justify-center gap-3 py-8 text-slate-500 dark:text-slate-400 text-sm">
            <Loader2 size={20} className="animate-spin text-amber-500" />
            <span>Generating device code with Microsoft...</span>
          </div>
        )}
      </div>
    </div>
  );
}
