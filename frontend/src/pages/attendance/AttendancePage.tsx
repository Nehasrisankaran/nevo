import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Clock, LogIn, LogOut, MapPin, CheckCircle2, XCircle, AlertCircle, Wifi, Laptop,
  Timer, Search, Download, RefreshCw, Users, UserCheck, UserX, ChevronLeft, ChevronRight,
  Calendar, CalendarPlus, Check, X, FileText, Building2, Home, Sparkles, Undo2
} from 'lucide-react';
import { api, leaveApi, attendanceApi, BACKEND_ORIGIN } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

function formatTime(timeStr?: string | null): string {
  if (!timeStr) return '-';
  try {
    if (timeStr.includes('T')) {
      const d = new Date(timeStr);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      }
    }
    const cleanStr = timeStr.trim();
    if (/[AP]M/i.test(cleanStr)) {
      return cleanStr;
    }
    const parts = cleanStr.split(':');
    if (parts.length >= 2) {
      const hours = parseInt(parts[0], 10);
      const minutes = parts[1].padStart(2, '0');
      if (isNaN(hours)) return timeStr;
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const formattedHours = hours % 12 || 12;
      return `${formattedHours.toString().padStart(2, '0')}:${minutes} ${ampm}`;
    }
  } catch {
    return timeStr;
  }
  return timeStr;
}

function formatLeaveReason(reason?: string | null): string {
  if (!reason) return '-';
  return reason.replace(/^(.*attendance\s*sheet\s*-\s*)/i, '').trim() || '-';
}

function getElapsedSeconds(clockInStr?: string | null, dateStr?: string | null, _tick?: number): number {
  if (!clockInStr) return 0;
  try {
    if (clockInStr.includes('T')) {
      const d = new Date(clockInStr);
      if (!isNaN(d.getTime())) {
        return Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
      }
    }

    const parts = clockInStr.trim().split(':');
    if (parts.length >= 2) {
      let h = parseInt(parts[0], 10) || 0;
      const m = parseInt(parts[1], 10) || 0;
      let s = 0;
      if (parts.length >= 3) {
        s = parseInt((parts[2] || '0').split('.')[0], 10) || 0;
      }
      
      if (clockInStr.toUpperCase().includes('PM') && h < 12) {
        h += 12;
      } else if (clockInStr.toUpperCase().includes('AM') && h === 12) {
        h = 0;
      }

      const now = new Date();
      const checkInTime = new Date();
      if (dateStr) {
        const [year, month, day] = dateStr.split('-').map(Number);
        if (year && month && day) {
          checkInTime.setFullYear(year, month - 1, day);
        }
      }
      checkInTime.setHours(h, m, s, 0);

      const diffMs = now.getTime() - checkInTime.getTime();
      return Math.max(0, Math.floor(diffMs / 1000));
    }
  } catch {
    return 0;
  }
  return 0;
}

function formatElapsed(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function getDurationBetween(clockInStr?: string | null, clockOutStr?: string | null): string {
  if (!clockInStr || !clockOutStr) return '';
  try {
    const parseTime = (str: string) => {
      const parts = str.trim().split(':');
      let h = parseInt(parts[0], 10) || 0;
      const m = parseInt(parts[1], 10) || 0;
      let s = 0;
      if (parts.length >= 3) {
        s = parseInt((parts[2] || '0').split('.')[0], 10) || 0;
      }
      if (str.toUpperCase().includes('PM') && h < 12) h += 12;
      if (str.toUpperCase().includes('AM') && h === 12) h = 0;
      return h * 3600 + m * 60 + s;
    };
    const startSec = parseTime(clockInStr);
    const endSec = parseTime(clockOutStr);
    const diffSec = Math.max(0, endSec - startSec);
    const hours = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    return `${hours}h ${mins}m`;
  } catch {
    return '';
  }
}

export default function AttendancePage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  // Role checks: Admin and Manager
  const isAdminOrManager = ['admin', 'super_admin', 'manager', 'hr', 'team_lead'].includes(user?.role || '');
  const isAdmin = ['admin', 'super_admin'].includes(user?.role || '');

  // Tab State: 'all' for Team/Company view, 'my' for Personal view, 'leave' for Leave Requests
  const [activeTab, setActiveTab] = useState<'all' | 'my' | 'leave'>(isAdminOrManager ? 'all' : 'my');

  // Personal check-in / check-out work mode state
  const [now, setNow] = useState(Date.now());

  // Leave modal state
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [leaveStartDate, setLeaveStartDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveAttachment, setLeaveAttachment] = useState<File | null>(null);
  const [leaveViewMode, setLeaveViewMode] = useState<'month' | 'year'>('month');

  // Wi-Fi Config Modal State (Admin / HR)
  const canManageWifi = ['admin', 'super_admin', 'hr', 'manager'].includes((user?.role || '').toLowerCase());
  const [showWifiModal, setShowWifiModal] = useState(false);
  const [wifiIp, setWifiIp] = useState('');
  const [wifiIpPrefix, setWifiIpPrefix] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [detectedClientIp, setDetectedClientIp] = useState('');
  const [wifiSuccessMsg, setWifiSuccessMsg] = useState('');
  const [wifiErrorMsg, setWifiErrorMsg] = useState('');

  const { data: wifiConfigData, refetch: refetchWifiConfig } = useQuery({
    queryKey: ['attendanceWifiConfig'],
    queryFn: async () => {
      const res = await attendanceApi.getWifiConfig();
      return res.data;
    },
    enabled: canManageWifi,
  });

  useEffect(() => {
    if (wifiConfigData) {
      setWifiIp(wifiConfigData.wifi_ip || '');
      setWifiIpPrefix(wifiConfigData.wifi_ip_prefix || '');
      setWifiSsid(wifiConfigData.wifi_ssid || '');
      setDetectedClientIp(wifiConfigData.detected_client_ip || '');
    }
  }, [wifiConfigData]);

  const saveWifiMutation = useMutation({
    mutationFn: (payload: { wifi_ip: string; wifi_ip_prefix?: string; wifi_ssid?: string }) =>
      attendanceApi.updateWifiConfig(payload),
    onSuccess: (res: any) => {
      setWifiSuccessMsg(res.data?.message || 'Office Wi-Fi updated successfully!');
      setWifiErrorMsg('');
      refetchWifiConfig();
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      setTimeout(() => {
        setWifiSuccessMsg('');
        setShowWifiModal(false);
      }, 1500);
    },
    onError: (err: any) => {
      setWifiErrorMsg(err.response?.data?.detail || 'Failed to update Wi-Fi settings');
    }
  });

  const handleAutoFillCurrentIp = () => {
    if (!detectedClientIp) return;
    setWifiIp(detectedClientIp);
    const parts = detectedClientIp.split('.');
    if (parts.length === 4) {
      setWifiIpPrefix(`${parts[0]}.${parts[1]}.${parts[2]}.`);
    } else {
      setWifiIpPrefix(detectedClientIp);
    }
  };

  // Filter States
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [workModeFilter, setWorkModeFilter] = useState('');
  const getTodayStr = () => new Date().toISOString().split('T')[0];
  const getYesterdayStr = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  };

  const [datePreset, setDatePreset] = useState<'today' | 'yesterday' | 'custom' | 'all'>('today');
  const [startDate, setStartDate] = useState(getTodayStr());
  const [endDate, setEndDate] = useState(getTodayStr());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Live timer tick every 1 second
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Compute actual date query params based on preset & range
  const dateQueryParams = useMemo(() => {
    if (datePreset === 'all') {
      return { allDates: 'true' };
    }
    if (datePreset === 'today') {
      return { date: getTodayStr() };
    }
    if (datePreset === 'yesterday') {
      return { date: getYesterdayStr() };
    }
    // Custom date range
    const p: Record<string, string> = { datePreset: 'custom' };
    if (startDate && endDate && startDate === endDate) {
      p.date = startDate;
    } else {
      if (startDate) p.from = startDate;
      if (endDate) p.to = endDate;
    }
    return p;
  }, [datePreset, startDate, endDate]);

  // Fetch Attendance Query
  const { data: attendanceRes, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['attendance', activeTab, search, departmentId, statusFilter, workModeFilter, datePreset, startDate, endDate, page, pageSize],
    queryFn: async () => {
      const params: Record<string, any> = {
        scope: activeTab,
        page: page.toString(),
        pageSize: pageSize.toString(),
        ...dateQueryParams,
      };
      if (search) params.search = search;
      if (departmentId) params.departmentId = departmentId;
      if (statusFilter) params.statusFilter = statusFilter;
      if (workModeFilter) params.workMode = workModeFilter;

      const res = await api.get('/attendance', { params });
      return res.data;
    },
    refetchInterval: autoRefresh && activeTab === 'all' ? 30000 : false,
  });

  const attendanceData = attendanceRes?.data;
  const records = attendanceData?.records || [];
  const overviewStats = attendanceData?.overviewStats;
  const todayStatus = attendanceData?.todayAttendance;
  const monthlyStats = attendanceData?.monthlyStats;
  const isOfficeNetwork = attendanceData?.isOfficeNetwork;
  const departments = attendanceData?.departments || [];

  const isCheckedIn = !!(todayStatus?.clockIn && !todayStatus?.clockOut);
  const isCheckedOut = !!(todayStatus?.clockIn && todayStatus?.clockOut);

  // Work mode is strictly locked to IP detection (or existing check-in status)
  const workMode = todayStatus?.workMode || (isOfficeNetwork ? 'Work From Office' : 'Work From Home');

  // Toggle Check In / Check Out Mutation
  const toggleMutation = useMutation({
    mutationFn: async (mode: string) => {
      const res = await api.post('/attendance/toggle', { workMode: mode });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
    onError: (err: any) => {
      const msg = err.response?.data?.detail?.message || err.response?.data?.detail || err.response?.data?.message || 'Failed to toggle attendance';
      alert(msg);
    }
  });

  const handleToggle = () => {
    toggleMutation.mutate(workMode);
  };

  const exportCSV = () => {
    if (!records.length) {
      alert('No attendance records to export.');
      return;
    }
    const headers = ['Date', 'Employee Name', 'Email', 'Employee Code', 'Department', 'Designation', 'Clock In', 'Clock Out', 'Duration', 'Work Mode', 'Status'];
    const csvRows = [headers.join(',')];

    records.forEach((r: any) => {
      const duration = r.clockIn && r.clockOut ? getDurationBetween(r.clockIn, r.clockOut) : (r.clockIn ? 'Active' : '-');
      const row = [
        `"${r.date || ''}"`,
        `"${r.employeeName || ''}"`,
        `"${r.email || ''}"`,
        `"${r.employeeCode || ''}"`,
        `"${r.departmentName || ''}"`,
        `"${r.designationTitle || ''}"`,
        `"${formatTime(r.clockIn)}"`,
        `"${formatTime(r.clockOut)}"`,
        `"${duration}"`,
        `"${['Present', 'Late'].includes(r.status) ? (r.workMode || 'Work From Office') : '-'}"`,
        `"${r.status || ''}"`
      ];
      csvRows.push(row.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `attendance_export_${datePreset === 'all' ? 'all' : `${startDate}_to_${endDate}`}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resetFilters = () => {
    setSearch('');
    setDepartmentId('');
    setStatusFilter('');
    setWorkModeFilter('');
    setDatePreset('today');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const getEmployeeLeaveStats = (employeeId: number) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const approvedRequests = allLeaveRequests.filter((r: any) => 
      r.employee_id === employeeId && r.status === 'Approved'
    );

    let leaves = 0;
    let wfh = 0;

    approvedRequests.forEach((r: any) => {
      const d = new Date(r.start_date);
      let matches = false;
      if (leaveViewMode === 'year') {
        matches = d.getFullYear() === currentYear;
      } else {
        matches = d.getFullYear() === currentYear && d.getMonth() === currentMonth;
      }

      if (matches) {
        if (r.leave_type_name.includes('WFH') || r.leave_type_name.includes('Work From Home')) {
          wfh += r.days;
        } else {
          leaves += r.days;
        }
      }
    });

    return { leaves, wfh };
  };

  // ── Leave Queries & Mutations ──────────────────────────────
  const { data: leaveTypes = [] } = useQuery({
    queryKey: ['leaveTypes'],
    queryFn: async () => { const r = await leaveApi.types(); return r.data; },
  });

  // Removed unused leaveBalances query

  const { data: myLeaveRequests = [], isLoading: myLeavesLoading } = useQuery({
    queryKey: ['myLeaveRequests'],
    queryFn: async () => { const r = await leaveApi.myRequests(); return r.data; },
    enabled: !isAdmin,
  });

  const { data: pendingLeaveRequests = [] } = useQuery({
    queryKey: ['pendingLeaveRequests'],
    queryFn: async () => { const r = await leaveApi.pending(); return r.data; },
    enabled: isAdminOrManager,
  });

  const { data: allLeaveRequests = [], isLoading: allLeavesLoading } = useQuery({
    queryKey: ['allLeaveRequests'],
    queryFn: async () => { const r = await leaveApi.all(); return r.data; },
    enabled: isAdminOrManager && activeTab === 'leave',
  });

  const applyLeaveMutation = useMutation({
    mutationFn: async () => {
      let attachmentUrl = undefined;
      if (leaveAttachment) {
        const uploadRes = await leaveApi.uploadAttachment(leaveAttachment);
        attachmentUrl = uploadRes.data.attachment_url;
      }
      return await leaveApi.apply({
        leave_type_id: parseInt(leaveTypeId),
        start_date: leaveStartDate,
        end_date: leaveEndDate,
        reason: leaveReason || undefined,
        attachment_url: attachmentUrl,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myLeaveRequests'] });
      queryClient.invalidateQueries({ queryKey: ['pendingLeaveRequests'] });
      queryClient.invalidateQueries({ queryKey: ['leaveBalances'] });
      setShowLeaveModal(false);
      setLeaveTypeId(''); setLeaveStartDate(''); setLeaveEndDate(''); setLeaveReason(''); setLeaveAttachment(null);
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || 'Failed to apply leave');
    }
  });

  const approveMutation = useMutation({
    mutationFn: (id: number) => leaveApi.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pendingLeaveRequests'] });
      queryClient.invalidateQueries({ queryKey: ['allLeaveRequests'] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: number) => leaveApi.reject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pendingLeaveRequests'] });
      queryClient.invalidateQueries({ queryKey: ['allLeaveRequests'] });
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (id: number) => leaveApi.withdraw(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myLeaveRequests'] });
      queryClient.invalidateQueries({ queryKey: ['pendingLeaveRequests'] });
      queryClient.invalidateQueries({ queryKey: ['allLeaveRequests'] });
      queryClient.invalidateQueries({ queryKey: ['leaveBalances'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || 'Failed to withdraw leave request');
    }
  });

  const statusBadge = (status: string) => {
    if (status === 'Approved') return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    if (status === 'Rejected') return 'bg-red-50 text-red-700 border border-red-200';
    if (status === 'Withdrawn') return 'bg-slate-100 text-slate-600 border border-slate-200';
    return 'bg-amber-50 text-amber-700 border border-amber-200';
  };

  return (
    <div className="w-full px-8 py-8 space-y-6">
      {/* ========================================================================= */}
      {/* TOP HEADER WITH ORIGINAL CHECK-IN / CHECK-OUT SECTION ON RIGHT */}
      {/* ========================================================================= */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">Attendance</h1>
            {canManageWifi && (
              <button
                onClick={() => {
                  refetchWifiConfig();
                  setWifiSuccessMsg('');
                  setWifiErrorMsg('');
                  setShowWifiModal(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-2xs transition-all cursor-pointer"
                title="Configure Office Wi-Fi IP and network settings for attendance punch-ins"
              >
                <Wifi size={13} className="text-blue-600" />
                <span>Configure Office Wi-Fi</span>
              </button>
            )}
          </div>
          <p className="text-slate-500 text-sm mt-1">
            {isAdmin 
              ? 'Monitor and manage company-wide attendance and leave requests.' 
              : 'Manage your daily check-ins and view attendance records.'}
          </p>
        </div>
        
        {/* Toggle Section (Only for employees/staff, hidden for admin) */}
        {!isAdmin && (
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-6 shrink-0">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg select-none">
                <div 
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                    workMode === 'Work From Office' 
                      ? 'bg-white text-blue-700 font-bold shadow-xs border border-blue-100' 
                      : 'text-slate-400 opacity-60'
                  }`}
                  title={isOfficeNetwork ? 'Connected to Office Network' : 'Office mode unavailable on external network'}
                >
                  <Building2 size={14} className={workMode === 'Work From Office' ? 'text-blue-600' : 'text-slate-400'} /> Office
                </div>
                <div 
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
                    workMode === 'Work From Home' 
                      ? 'bg-white text-purple-700 font-bold shadow-xs border border-purple-100' 
                      : 'text-slate-400 opacity-60'
                  }`}
                  title={!isOfficeNetwork ? 'Detected on External Network' : 'WFH mode unavailable on office network'}
                >
                  <Home size={14} className={workMode === 'Work From Home' ? 'text-purple-600' : 'text-slate-400'} /> WFH
                </div>
              </div>
              {!isOfficeNetwork && (
                <span className="text-[10px] text-red-500 flex items-center gap-1 font-medium">
                  <Wifi size={10} /> Not on company Wi-Fi (WFH)
                </span>
              )}
              {isOfficeNetwork && (
                <span className="text-[10px] text-green-600 flex items-center gap-1 font-medium">
                  <Wifi size={10} /> Connected to Office Network
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {isCheckedIn && todayStatus?.clockIn && (
                <div className="hidden sm:flex flex-col items-end">
                  <span className="text-[10px] text-slate-400 font-semibold uppercase">Elapsed</span>
                  <span className="font-mono text-xs font-bold text-emerald-600">
                    {formatElapsed(getElapsedSeconds(todayStatus.clockIn, todayStatus.date, now))}
                  </span>
                </div>
              )}

              <button
                onClick={handleToggle}
                disabled={toggleMutation.isPending}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-semibold text-sm text-white transition-all shadow-sm ${
                  isCheckedIn 
                    ? 'bg-rose-500 hover:bg-rose-600 hover:shadow-md' 
                    : isCheckedOut
                      ? 'bg-emerald-600 hover:bg-emerald-700 hover:shadow-md'
                      : 'bg-emerald-500 hover:bg-emerald-600 hover:shadow-md'
                }`}
              >
                {toggleMutation.isPending ? (
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                ) : isCheckedIn ? (
                  <><LogOut size={16} /> Check Out</>
                ) : isCheckedOut ? (
                  <><LogIn size={16} /> Re-Check In</>
                ) : (
                  <><LogIn size={16} /> Check In</>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* TAB SWITCHER */}
      {/* ========================================================================= */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-1">
        <div className="flex items-center gap-2">
          {isAdminOrManager && (
            <button
              onClick={() => {
                setActiveTab('all');
                setPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-all ${
                activeTab === 'all'
                  ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users size={16} />
              <span>All Employees Attendance</span>
              {overviewStats && overviewStats.todayActiveNow > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800">
                  {overviewStats.todayActiveNow} Active
                </span>
              )}
            </button>
          )}

          {!isAdmin && (
            <button
              onClick={() => {
                setActiveTab('my');
                setPage(1);
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-all ${
                activeTab === 'my'
                  ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <LogIn size={16} />
              <span>My Attendance</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('leave')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold border-b-2 transition-all ${
              activeTab === 'leave'
                ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText size={16} />
            <span>{isAdminOrManager ? 'Leave Requests' : 'My Leaves'}</span>
            {isAdminOrManager && pendingLeaveRequests.length > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800">
                {pendingLeaveRequests.length}
              </span>
            )}
          </button>
        </div>

        {isAdminOrManager && activeTab === 'all' && (
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{overviewStats?.totalEmployees || 0}</span> Total Staff •
            <span className="text-emerald-600 font-semibold">{overviewStats?.todayPresent || 0} Present</span>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* STATS GRID */}
      {/* ========================================================================= */}
      {activeTab !== 'leave' && (
        <div className="space-y-6">

      {isAdminOrManager && activeTab === 'all' ? (
        /* Organization-wide KPI Grid for Admin/Manager */
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-slate-500 text-[11px] font-semibold uppercase">Total Staff</p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">{overviewStats?.totalEmployees || 0}</h3>
            <span className="text-[10px] text-slate-400">Active</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-emerald-600 text-[11px] font-semibold uppercase flex items-center justify-between">
              <span>Present</span>
              <UserCheck size={14} />
            </p>
            <h3 className="text-2xl font-bold text-emerald-700 mt-1">{overviewStats?.todayPresent || 0}</h3>
            <span className="text-[10px] text-emerald-600/80">Checked in</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-blue-600 text-[11px] font-semibold uppercase flex items-center justify-between">
              <span>Active Now</span>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600"></span>
              </span>
            </p>
            <h3 className="text-2xl font-bold text-blue-700 mt-1">{overviewStats?.todayActiveNow || 0}</h3>
            <span className="text-[10px] text-blue-600/80">Working live</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-amber-600 text-[11px] font-semibold uppercase flex items-center justify-between">
              <span>Late In</span>
              <AlertCircle size={14} />
            </p>
            <h3 className="text-2xl font-bold text-amber-700 mt-1">{overviewStats?.todayLate || 0}</h3>
            <span className="text-[10px] text-amber-600/80">Past 9:30 AM</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-slate-500 text-[11px] font-semibold uppercase flex items-center justify-between">
              <span>Clocked Out</span>
              <LogOut size={14} />
            </p>
            <h3 className="text-2xl font-bold text-slate-700 mt-1">{overviewStats?.todayCheckedOut || 0}</h3>
            <span className="text-[10px] text-slate-400">Completed</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-rose-600 text-[11px] font-semibold uppercase flex items-center justify-between">
              <span>Pending</span>
              <UserX size={14} />
            </p>
            <h3 className="text-2xl font-bold text-rose-700 mt-1">{overviewStats?.todayAbsent || 0}</h3>
            <span className="text-[10px] text-rose-600/80">Not logged in</span>
          </div>
        </div>
      ) : (
        /* Personal Stats Grid */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <p className="text-slate-500 text-xs font-medium uppercase">Present</p>
              <h3 className="text-2xl font-bold text-slate-800">{monthlyStats?.presentCount || 0}</h3>
              <span className="text-[11px] text-slate-400">This Month</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <AlertCircle size={24} />
            </div>
            <div>
              <p className="text-slate-500 text-xs font-medium uppercase">Late</p>
              <h3 className="text-2xl font-bold text-slate-800">{monthlyStats?.lateCount || 0}</h3>
              <span className="text-[11px] text-slate-400">After 09:30 AM</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <XCircle size={24} />
            </div>
            <div>
              <p className="text-slate-500 text-xs font-medium uppercase">Absent</p>
              <h3 className="text-2xl font-bold text-slate-800">{monthlyStats?.absentCount || 0}</h3>
              <span className="text-[11px] text-slate-400">This Month</span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* FILTER & SEARCH CONTROLS (Available when viewing table) */}
      {/* ========================================================================= */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={activeTab === 'all' ? "Search employee name, email, code..." : "Search in records..."}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Date Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
              <button
                onClick={() => {
                  setDatePreset('today');
                  setStartDate(getTodayStr());
                  setEndDate(getTodayStr());
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  datePreset === 'today' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                onClick={() => {
                  setDatePreset('yesterday');
                  setStartDate(getYesterdayStr());
                  setEndDate(getYesterdayStr());
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  datePreset === 'yesterday' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Yesterday
              </button>
              <button
                onClick={() => {
                  setDatePreset('all');
                  setStartDate('');
                  setEndDate('');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  datePreset === 'all' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All
              </button>
            </div>

            {/* Custom Range: From (Start Date) to (End Date) */}
            <div className={`flex items-center gap-1.5 border rounded-lg px-2.5 py-1 text-xs transition-all shadow-2xs ${
              datePreset === 'custom' 
                ? 'bg-blue-50/50 border-blue-300 ring-2 ring-blue-100' 
                : 'bg-white border-slate-200'
            }`}>
              <Calendar size={13} className={datePreset === 'custom' ? 'text-blue-600' : 'text-slate-400'} />
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500">From:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const newStart = e.target.value;
                    setStartDate(newStart);
                    setDatePreset('custom');
                    if (endDate && newStart > endDate) {
                      setEndDate(newStart);
                    }
                    setPage(1);
                  }}
                  className="bg-transparent text-slate-700 font-medium focus:outline-none text-xs cursor-pointer"
                  title="Start Date"
                />
              </div>
              <span className="text-slate-300 font-bold px-0.5">–</span>
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500">To:</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDatePreset('custom');
                    setPage(1);
                  }}
                  className="bg-transparent text-slate-700 font-medium focus:outline-none text-xs cursor-pointer"
                  title="End Date"
                />
              </div>
              {datePreset === 'custom' && (
                <button
                  onClick={() => {
                    setDatePreset('today');
                    setStartDate(getTodayStr());
                    setEndDate(getTodayStr());
                    setPage(1);
                  }}
                  className="ml-1 p-0.5 text-slate-400 hover:text-rose-600 rounded-full hover:bg-rose-50 transition-colors"
                  title="Reset Date Range to Today"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dropdowns */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {isAdminOrManager && activeTab === 'all' && (
              <select
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md font-medium text-slate-700 focus:outline-none"
              >
                <option value="">All Departments</option>
                {departments.map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md font-medium text-slate-700 focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="Present">Present</option>
              <option value="Active">Clocked In Now</option>
              <option value="CheckedOut">Clocked Out</option>
              <option value="Late">Late</option>
              <option value="Absent">Absent</option>
            </select>

            <select
              value={workModeFilter}
              onChange={(e) => {
                setWorkModeFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md font-medium text-slate-700 focus:outline-none"
            >
              <option value="">All Work Modes</option>
              <option value="Work From Office">🏢 Office (WFO)</option>
              <option value="Work From Home">🏠 Home (WFH)</option>
            </select>

            {(search || departmentId || statusFilter || workModeFilter || datePreset !== 'today') && (
              <button
                onClick={resetFilters}
                className="px-2 py-0.5 text-xs text-rose-600 hover:underline font-semibold"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isAdminOrManager && activeTab === 'all' && (
              <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                  autoRefresh ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                }`}
                title="Toggle 30s auto-refresh"
              >
                {autoRefresh ? '● Live 30s' : 'Paused'}
              </button>
            )}

            <button
              onClick={() => refetch()}
              disabled={isFetching}
              title="Refresh"
              className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md border border-slate-200"
            >
              <RefreshCw size={13} className={isFetching ? 'animate-spin text-blue-600' : ''} />
            </button>

            {isAdminOrManager && activeTab === 'all' && (
              <button
                onClick={exportCSV}
                className="flex items-center gap-1 px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-md font-semibold text-xs transition-colors"
              >
                <Download size={13} />
                <span>Export</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ATTENDANCE RECORDS TABLE */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">
            {isAdminOrManager && activeTab === 'all' ? 'All Employees Attendance Log' : 'Attendance Log'}
          </h2>
          <span className="text-xs font-medium text-slate-500">Total: {attendanceData?.total || 0}</span>
        </div>
        
        {isLoading ? (
          <div className="p-8 text-center text-slate-500 animate-pulse">Loading records...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 text-slate-500 text-xs uppercase tracking-wider">
                  <th className="px-6 py-3 font-medium">Date</th>
                  {isAdminOrManager && activeTab === 'all' && (
                    <>
                      <th className="px-6 py-3 font-medium">Employee</th>
                      <th className="px-6 py-3 font-medium">Department</th>
                    </>
                  )}
                  <th className="px-6 py-3 font-medium">Clock In</th>
                  <th className="px-6 py-3 font-medium">Clock Out</th>
                  <th className="px-6 py-3 font-medium">Timer</th>
                  <th className="px-6 py-3 font-medium">Mode</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={isAdminOrManager && activeTab === 'all' ? 8 : 6} className="px-6 py-8 text-center text-slate-500">
                      No attendance records found.
                    </td>
                  </tr>
                ) : (
                  records.map((record: any) => {
                    const isClockedInNow = record.clockIn && !record.clockOut;
                    const isClockedOutComplete = record.clockIn && record.clockOut;
                    const elapsed = isClockedInNow ? getElapsedSeconds(record.clockIn, record.date, now) : 0;
                    const durationStr = isClockedOutComplete ? getDurationBetween(record.clockIn, record.clockOut) : '';

                    return (
                      <tr key={record.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-3 font-medium text-slate-700 whitespace-nowrap">{record.date}</td>
                        
                        {isAdminOrManager && activeTab === 'all' && (
                          <>
                            <td className="px-6 py-3 whitespace-nowrap">
                              <div className="text-slate-900 font-semibold">
                                {record.employeeName}
                              </div>
                              <div className="text-xs text-slate-500">{record.email}</div>
                            </td>
                            <td className="px-6 py-3 whitespace-nowrap">
                              <div className="text-xs font-medium text-slate-800">{record.departmentName || '-'}</div>
                              <div className="text-[11px] text-slate-400">{record.designationTitle || ''}</div>
                            </td>
                          </>
                        )}

                        <td className="px-6 py-3 text-slate-600 whitespace-nowrap">
                          {record.clockIn ? (
                            <span className="flex items-center gap-1.5">
                              <Clock size={14} className="text-slate-400" /> {formatTime(record.clockIn)}
                            </span>
                          ) : '-'}
                        </td>

                        <td className="px-6 py-3 text-slate-600 whitespace-nowrap">
                          {record.clockOut ? (
                            <span className="flex items-center gap-1.5">
                              <Clock size={14} className="text-slate-400" /> {formatTime(record.clockOut)}
                            </span>
                          ) : isClockedInNow ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse"></span>
                              Active
                            </span>
                          ) : '-'}
                        </td>

                        <td className="px-6 py-3 text-slate-600 whitespace-nowrap">
                          {isClockedInNow ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                              </span>
                              {formatElapsed(elapsed)}
                            </span>
                          ) : isClockedOutComplete ? (
                            (!isAdmin && record.workMode === 'Work From Home') ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                <Timer size={13} className="text-slate-400" />
                                {durationStr || '-'}
                              </span>
                            )
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="px-6 py-3 text-slate-600 whitespace-nowrap">
                          {record.workMode && ['Present', 'Late'].includes(record.status) ? (
                            record.workMode === 'Work From Home' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200/80 shadow-2xs">
                                <Home size={12} className="text-purple-600 shrink-0" />
                                <span>Work From Home</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs">
                                <Building2 size={12} className="text-blue-600 shrink-0" />
                                <span>Work From Office</span>
                              </span>
                            )
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        <td className="px-6 py-3 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                            record.status === 'Present' ? 'bg-emerald-50 text-emerald-700' :
                            record.status === 'Late' ? 'bg-amber-50 text-amber-700' :
                            'bg-rose-50 text-rose-700'
                          }`}>
                            {record.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {attendanceData && (
          <div className="px-6 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 text-slate-500">
              <div>
                Page <span className="font-semibold text-slate-700">{page}</span> of{' '}
                <span className="font-semibold text-slate-700">{attendanceData.totalPages || 1}</span> ({attendanceData.total || 0} total)
              </div>
              <div className="flex items-center gap-1">
                <span>Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-1.5 py-0.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 focus:outline-none"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {attendanceData.totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="px-2.5 py-0.5 bg-slate-100 font-bold rounded text-slate-700">
                  {page}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(attendanceData.totalPages, p + 1))}
                  disabled={page === attendanceData.totalPages}
                  className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
      )}
      {/* ========================================================================= */}
      {/* ADMIN/MANAGER: LEAVE REQUESTS TAB */}
      {/* ========================================================================= */}
      {isAdminOrManager && activeTab === 'leave' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800">All Leave Requests</h3>
            <div className="flex items-center gap-4">
              <div className="flex items-center bg-slate-100 rounded-lg p-1">
                <button
                  onClick={() => setLeaveViewMode('month')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
                    leaveViewMode === 'month' ? 'bg-white shadow-sm text-blue-700' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  This Month
                </button>
                <button
                  onClick={() => setLeaveViewMode('year')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
                    leaveViewMode === 'year' ? 'bg-white shadow-sm text-blue-700' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  This Year
                </button>
              </div>
              <span className="text-xs text-slate-500">{pendingLeaveRequests.length} pending</span>
            </div>
          </div>
          {allLeavesLoading ? (
            <div className="p-8 text-center text-slate-400">Loading...</div>
          ) : allLeaveRequests.length === 0 ? (
            <div className="p-8 text-center text-slate-400">No leave requests found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100">
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Employee</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Leave Type</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Dates</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Days</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Usage ({leaveViewMode === 'year' ? 'Year' : 'Month'})</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Reason</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Status</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allLeaveRequests.map((req: any) => (
                    <tr key={req.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-slate-800">{req.employee_name}</div>
                        <div className="text-xs text-slate-400">{req.employee_email}</div>
                      </td>
                      <td className="px-5 py-3 text-slate-700 font-medium">{req.leave_type_name}</td>
                      <td className="px-5 py-3 text-slate-600 text-xs">{req.start_date} → {req.end_date}</td>
                      <td className="px-5 py-3 text-slate-700 font-bold">{req.days}</td>
                      <td className="px-5 py-3">
                        {(() => {
                          const stats = getEmployeeLeaveStats(req.employee_id);
                          return (
                            <div className="flex flex-col gap-1 text-[11px]">
                              <span className="text-rose-600 font-semibold bg-rose-50 px-1.5 py-0.5 rounded w-max">{stats.leaves} Leave(s)</span>
                              <span className="text-sky-600 font-semibold bg-sky-50 px-1.5 py-0.5 rounded w-max">{stats.wfh} WFH</span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-5 py-3 text-slate-600 text-xs max-w-[200px] truncate" title={formatLeaveReason(req.reason)}>
                        {formatLeaveReason(req.reason)}
                        {req.attachment_url && (
                          <a href={`${BACKEND_ORIGIN}${req.attachment_url}`} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-blue-500 hover:text-blue-700 font-semibold" title="View Document">
                            [Doc]
                          </a>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusBadge(req.status)}`}>
                          {req.status}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        {req.status === 'Pending' ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => approveMutation.mutate(req.id)}
                              disabled={approveMutation.isPending}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                            >
                              <Check size={14} /> Approve
                            </button>
                            <button
                              onClick={() => rejectMutation.mutate(req.id)}
                              disabled={rejectMutation.isPending}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors"
                            >
                              <X size={14} /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {req.reviewed_by_name ? `by ${req.reviewed_by_name}` : '-'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* EMPLOYEE: MY LEAVES SECTION */}
      {/* ========================================================================= */}
      {!isAdmin && activeTab === 'leave' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <FileText size={18} className="text-blue-500" /> My Leave Requests History
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Track and view all your submitted leave requests</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowLeaveModal(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-sm hover:shadow-md"
                >
                  <CalendarPlus size={16} /> Apply for Leave
                </button>
                <span className="text-xs text-slate-500 font-medium">Total: {myLeaveRequests.length}</span>
              </div>
            </div>
          {myLeavesLoading ? (
            <div className="p-8 text-center text-slate-400">Loading...</div>
          ) : myLeaveRequests.length === 0 ? (
            <div className="p-8 text-center text-slate-400">No leave requests yet. Use "Apply Leave" to submit one.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100">
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Leave Type</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Dates</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Days</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Reason</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Status</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Applied On</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myLeaveRequests.map((req: any) => (
                    <tr key={req.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-3 text-slate-700 font-medium">{req.leave_type_name}</td>
                      <td className="px-5 py-3 text-slate-600 text-xs">{req.start_date} → {req.end_date}</td>
                      <td className="px-5 py-3 text-slate-700 font-bold">{req.days}</td>
                      <td className="px-5 py-3 text-slate-600 text-xs max-w-[200px] truncate" title={formatLeaveReason(req.reason)}>
                        {formatLeaveReason(req.reason)}
                        {req.attachment_url && (
                          <a href={`${BACKEND_ORIGIN}${req.attachment_url}`} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center text-blue-500 hover:text-blue-700 font-semibold" title="View Document">
                            [Doc]
                          </a>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusBadge(req.status)}`}>
                          {req.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-500 text-xs">
                        {req.applied_at ? new Date(req.applied_at).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-5 py-3">
                        {req.status === 'Pending' ? (
                          <button
                            onClick={() => {
                              if (window.confirm('Are you sure you want to withdraw this leave request?')) {
                                withdrawMutation.mutate(req.id);
                              }
                            }}
                            disabled={withdrawMutation.isPending}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors shadow-2xs disabled:opacity-50"
                            title="Withdraw request"
                          >
                            <Undo2 size={13} />
                            Withdraw
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* APPLY LEAVE MODAL */}
      {/* ========================================================================= */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-white">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <CalendarPlus size={20} className="text-blue-600" /> Apply for Leave
              </h3>
              <button onClick={() => setShowLeaveModal(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Leave Type *</label>
                <select
                  value={leaveTypeId}
                  onChange={(e) => setLeaveTypeId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none bg-white"
                >
                  <option value="">Select leave type...</option>
                  {leaveTypes.map((lt: any) => (
                    <option key={lt.id} value={lt.id}>{lt.name}{lt.total_days > 0 ? ` (${lt.total_days} days/yr)` : ''}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Start Date *</label>
                  <input
                    type="date"
                    value={leaveStartDate}
                    onChange={(e) => setLeaveStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">End Date *</label>
                  <input
                    type="date"
                    value={leaveEndDate}
                    onChange={(e) => setLeaveEndDate(e.target.value)}
                    min={leaveStartDate}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none"
                  />
                </div>
              </div>
              {leaveStartDate && leaveEndDate && leaveEndDate >= leaveStartDate && (
                <div className="text-xs text-blue-600 font-semibold bg-blue-50 px-3 py-2 rounded-lg">
                  Duration: {Math.floor((new Date(leaveEndDate).getTime() - new Date(leaveStartDate).getTime()) / 86400000) + 1} day(s)
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Reason</label>
                <textarea
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  rows={3}
                  placeholder="Optional: Explain your reason..."
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Supporting Document (Optional)</label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setLeaveAttachment(e.target.files ? e.target.files[0] : null)}
                  className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50/50">
              <button
                onClick={() => setShowLeaveModal(false)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => applyLeaveMutation.mutate()}
                disabled={!leaveTypeId || !leaveStartDate || !leaveEndDate || applyLeaveMutation.isPending}
                className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {applyLeaveMutation.isPending ? (
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                ) : (
                  <CalendarPlus size={16} />
                )}
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONFIGURE OFFICE WI-FI MODAL (ADMIN / HR) */}
      {/* ========================================================================= */}
      {showWifiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/80 to-white">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
                  <Wifi size={16} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Office Wi-Fi Configuration</h3>
                  <p className="text-[11px] text-slate-500">Attendance geofencing & router settings</p>
                </div>
              </div>
              <button
                onClick={() => setShowWifiModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              {wifiSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span className="font-semibold">{wifiSuccessMsg}</span>
                </div>
              )}

              {wifiErrorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-center gap-2">
                  <AlertCircle size={16} className="text-rose-600 shrink-0" />
                  <span className="font-semibold">{wifiErrorMsg}</span>
                </div>
              )}

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">Your Detected Network IP:</span>
                  <span className="font-mono font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {detectedClientIp || 'Detecting...'}
                  </span>
                </div>
                {detectedClientIp && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleAutoFillCurrentIp}
                      className="text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 cursor-pointer hover:underline text-[11px]"
                    >
                      <Sparkles size={12} />
                      <span>Use My Current IP for Office</span>
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Office Wi-Fi IP Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={wifiIp}
                  onChange={(e) => setWifiIp(e.target.value)}
                  placeholder="e.g. 172.21.39.73 or public router IP"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  The IP address of the office router or public network gateway.
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Subnet / IP Prefix
                </label>
                <input
                  type="text"
                  value={wifiIpPrefix}
                  onChange={(e) => setWifiIpPrefix(e.target.value)}
                  placeholder="e.g. 172.21.39."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Subnet prefix. Any employee connected to an IP starting with this prefix is validated as on-premise.
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Office Wi-Fi Network Name (SSID)
                </label>
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  placeholder="e.g. Placement Block"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-blue-100 focus:border-blue-400 outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Network SSID broadcast in your office.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2.5 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setShowWifiModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!wifiIp.trim() || saveWifiMutation.isPending}
                onClick={() => saveWifiMutation.mutate({
                  wifi_ip: wifiIp,
                  wifi_ip_prefix: wifiIpPrefix,
                  wifi_ssid: wifiSsid
                })}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {saveWifiMutation.isPending ? (
                  <RefreshCw size={13} className="animate-spin" />
                ) : (
                  <Check size={13} />
                )}
                <span>Save Configuration</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

