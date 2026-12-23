import { useEffect } from 'react';
import { X, Download, Printer } from 'lucide-react';

interface LeavePolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LeavePolicyView({ isOpen, onClose }: LeavePolicyModalProps) {
  useEffect(() => {
    if (isOpen) {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          onClose();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const link = document.createElement('a');
    link.href = '/Fanam-Digital-Leave-Policy.docx';
    link.download = 'Fanam-Digital-Leave-Policy.docx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.print();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-8 bg-black/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150"
      onClick={onClose}
    >
      {/* Floating Action Controls (Top Right) */}
      <div 
        className="fixed top-4 right-4 z-60 flex items-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={handlePrint}
          className="p-2.5 rounded-full bg-white/20 hover:bg-white text-white hover:text-slate-900 shadow-lg backdrop-blur-md transition-all cursor-pointer"
          title="Print Document"
        >
          <Printer size={18} />
        </button>

        <button
          onClick={handleDownload}
          className="p-2.5 rounded-full bg-white/20 hover:bg-white text-white hover:text-slate-900 shadow-lg backdrop-blur-md transition-all cursor-pointer"
          title="Download .docx"
        >
          <Download size={18} />
        </button>

        <button
          onClick={onClose}
          className="p-2.5 rounded-full bg-white/25 hover:bg-rose-600 text-white shadow-lg backdrop-blur-md transition-all cursor-pointer"
          title="Close (Esc)"
        >
          <X size={20} />
        </button>
      </div>

      {/* The Exact Official Document Paper */}
      <div 
        className="relative my-6 max-w-3xl w-full bg-white text-slate-800 rounded-sm shadow-2xl p-8 sm:p-14 sm:pt-12 font-sans border border-slate-200 select-text"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Document Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-6 mb-8">
          <div className="flex items-center">
            <img 
              src="/fanam-logo.png" 
              alt="Fanam Digital" 
              className="h-10 sm:h-12 w-auto object-contain" 
            />
          </div>

          <div className="text-right">
            <p className="text-[11px] font-bold text-[#eab308] uppercase tracking-wider">
              EMPLOYEE HANDBOOK
            </p>
            <p className="text-base sm:text-lg font-bold text-[#1e3a8a] mt-0.5">
              HR Policy Document
            </p>
          </div>
        </div>

        {/* Document Title */}
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1e3a8a] tracking-tight">
            Leave
          </h1>
        </div>

        {/* Intro Paragraph */}
        <div className="text-sm sm:text-[15px] text-slate-700 leading-relaxed mb-6 font-normal">
          You shall be entitled to leave in accordance with applicable laws, including the Tamil Nadu Shops and Establishments Act, 1947, and the Company's Leave Policy as amended from time to time.
        </div>

        {/* Policy Points */}
        <div className="space-y-4 text-sm sm:text-[15px] text-slate-700 leading-relaxed">
          <p>
            <strong className="text-[#1e3a8a] font-bold">Earned Leave (EL):</strong> Accrued at the rate of one (1) day for every twenty (20) days worked, subject to a maximum accumulation of 30 days. Unused EL may be carried forward up to this limit and shall be eligible for encashment at the time of retirement, resignation, separation, or such other instances as may be permitted under Company policy and applicable law.
          </p>

          <p>
            <strong className="text-[#1e3a8a] font-bold">Casual Leave (CL):</strong> Up to 12 days per year for urgent or unforeseen personal requirements; not eligible for carry forward or encashment.
          </p>

          <p>
            <strong className="text-[#1e3a8a] font-bold">Sick Leave (SL):</strong> Up to 12 days per year for illness, injury, or medical exigencies. The Company may require reasonable medical certification for absences exceeding such period as may be prescribed under Company policy. Unused Sick Leave shall lapse at the end of the applicable year and shall not be eligible for carry forward or encashment, except where required under applicable law.
          </p>

          <p>
            <strong className="text-[#1e3a8a] font-bold">Public Holidays:</strong> As declared by the Company in line with statutory requirements.
          </p>

          <p>
            <strong className="text-[#1e3a8a] font-bold">Maternity Leave:</strong> Eligible female employees shall be entitled to maternity leave with full pay and benefits in accordance with the provisions of the Maternity Benefit Act, 1961, as amended from time to time, including any rules or notifications issued thereunder.
          </p>
        </div>

        {/* Bottom Callout Notice Box */}
        <div className="mt-8 p-4 bg-slate-50 border border-slate-200/80 rounded-lg shadow-sm text-xs sm:text-sm text-slate-700 leading-relaxed">
          Any leave availed in excess of the entitlement under the above categories shall be treated as Leave Without Pay (LOP), unless otherwise approved by the Company.
        </div>

      </div>
    </div>
  );
}
