import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useToast } from '../context/ToastContext';
import { apiRequest, getStoredTokens } from '../lib/apiClient';
import type { OverviewReportResponse } from '../types/reports';

const COMPLIANCE_COLORS: Record<string, string> = {
  compliant: '#16a34a',
  pending_review: '#d97706',
  overdue: '#dc2626',
};

export function ReportsPage() {
  const { showToast } = useToast();
  const [downloading, setDownloading] = useState<'pdf' | 'excel' | null>(null);

  const { data, isLoading, isError } = useQuery<OverviewReportResponse>({
    queryKey: ['reports-overview'],
    queryFn: () => apiRequest<OverviewReportResponse>('/api/reports/overview'),
  });

  const handleDownload = async (format: 'pdf' | 'excel') => {
    setDownloading(format);
    try {
      const { accessToken } = getStoredTokens();
      const res = await fetch(`/api/reports/export/${format}?type=summary`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = format === 'pdf' ? 'jusu-summary-report.pdf' : 'jusu-summary-report.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${format.toUpperCase()} report`, 'success');
    } catch {
      showToast(`Failed to download ${format.toUpperCase()} report`, 'error');
    } finally {
      setDownloading(null);
    }
  };

  const compliancePieData = data
    ? [
        {
          name: 'Compliant',
          value: data.clubCompliance.filter((c) => c.complianceStatus === 'compliant').length,
          color: COMPLIANCE_COLORS.compliant,
        },
        {
          name: 'Pending Review',
          value: data.clubCompliance.filter((c) => c.complianceStatus === 'pending_review').length,
          color: COMPLIANCE_COLORS.pending_review,
        },
        {
          name: 'Overdue',
          value: data.clubCompliance.filter((c) => c.complianceStatus === 'overdue').length,
          color: COMPLIANCE_COLORS.overdue,
        },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-6 w-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Analytical Reports &amp; Exports</h1>
            <p className="text-sm text-gray-600">
              University-wide membership, event participation, financial, and compliance metrics.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => handleDownload('pdf')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            {downloading === 'pdf' ? 'Exporting...' : 'Export PDF'}
          </button>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => handleDownload('excel')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {downloading === 'excel' ? 'Exporting...' : 'Export Excel'}
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 bg-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      )}

      {isError && (
        <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-600">
          Failed to load analytics report.
        </div>
      )}

      {data && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="text-xs font-medium text-gray-500">Total Active Clubs</div>
              <div className="mt-2 text-2xl font-bold text-gray-900">{data.kpis.totalClubs}</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="text-xs font-medium text-gray-500">Active Memberships</div>
              <div className="mt-2 text-2xl font-bold text-blue-700">
                {data.kpis.activeMemberships}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="text-xs font-medium text-gray-500">Approved Events</div>
              <div className="mt-2 text-2xl font-bold text-green-700">
                {data.kpis.approvedEvents}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="text-xs font-medium text-gray-500">Net Portal Balance</div>
              <div className="mt-2 text-2xl font-bold text-gray-900">
                {(data.kpis.totalIncome - data.kpis.totalExpense).toLocaleString()} ETB
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-6 space-y-4">
              <h2 className="text-base font-semibold text-gray-900">
                Event Participation by Club (RSVPs vs Attended)
              </h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.eventParticipation.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="clubName" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="rsvpCount" name="RSVPs" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="attendedCount"
                      name="Attended"
                      fill="#16a34a"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
              <h2 className="text-base font-semibold text-gray-900">Club Compliance Breakdown</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={compliancePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label
                    >
                      {compliancePieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
