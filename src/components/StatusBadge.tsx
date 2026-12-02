import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';

interface StatusIndicatorProps {
  status: string;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status }) => {
  const norm = status.toUpperCase();

  if (
    norm === 'PRESENT' ||
    norm === 'PASS' ||
    norm === 'ACTIVE' ||
    norm === 'VERIFIED' ||
    norm === 'MANUAL_PRESENT'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{norm === 'MANUAL_PRESENT' ? 'Manual Present' : norm}</span>
      </span>
    );
  }

  if (norm === 'EXCUSED' || norm === 'PENDING' || norm === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{norm}</span>
      </span>
    );
  }

  if (norm === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>REJECTED</span>
      </span>
    );
  }

  if (norm === 'CLOSED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-slate-400" />
        <span>CLOSED</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{norm}</span>
    </span>
  );
};
