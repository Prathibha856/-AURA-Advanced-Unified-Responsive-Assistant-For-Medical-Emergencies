import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supplyChainService } from '../../services/supplyChainService';
import { emergencyService } from '../../services/emergencyService';
import {
  FileText,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Send,
  RefreshCw,
  Loader2,
  ChevronDown,
  Activity,
  Clock,
} from 'lucide-react';

function formatTimestamp(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return ts;
  }
}

function OutbreakStatusBadge({ detected }) {
  if (detected) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border bg-red-100 text-red-800 border-red-300">
        <AlertTriangle size={11} />
        Outbreak Detected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border bg-emerald-100 text-emerald-800 border-emerald-300">
      <CheckCircle2 size={11} />
      No Outbreak
    </span>
  );
}

function DiseaseReports() {
  const { user } = useAuth();
  const adminName = user?.username || user?.name || 'Hospital Admin';

  const [hospitalName, setHospitalName] = useState(user?.hospital || '');
  const [diseases, setDiseases] = useState([]);
  const [reports, setReports] = useState([]);
  const [threshold, setThreshold] = useState(null);

  const [diseaseId, setDiseaseId] = useState('');
  const [reportedCases, setReportedCases] = useState('');

  const [initialLoading, setInitialLoading] = useState(true);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [submitResult, setSubmitResult] = useState(null);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const data = await supplyChainService.getMyHospitalOutbreaks();
      setReports(Array.isArray(data) ? data : []);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load previously submitted reports.');
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      setInitialLoading(true);
      setErrorMsg('');

      try {
        const [diseaseData, reportData, thresholdData] = await Promise.all([
          supplyChainService.getDiseases(),
          supplyChainService.getMyHospitalOutbreaks(),
          supplyChainService.getOutbreakThreshold().catch(() => null),
        ]);

        if (!active) return;

        const sortedDiseases = Array.isArray(diseaseData)
          ? [...diseaseData].sort((a, b) => (a.diseaseId || 0) - (b.diseaseId || 0))
          : [];
        setDiseases(sortedDiseases);
        setReports(Array.isArray(reportData) ? reportData : []);

        if (thresholdData && typeof thresholdData.threshold === 'number') {
          setThreshold(thresholdData.threshold);
        }

        const adminUserId = user?.userId || user?.id;
        if (!hospitalName && adminUserId) {
          try {
            const hRes = await emergencyService.getHospitalByAdminUserId(adminUserId);
            const hData = hRes?.data || hRes;
            if (active && hData?.name) {
              setHospitalName(hData.name);
            }
          } catch {
            // Keep silent; backend enforces association on submit
          }
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err.message || 'Failed to load disease reporting data.');
        }
      } finally {
        if (active) {
          setInitialLoading(false);
        }
      }
    }

    loadInitialData();
    return () => {
      active = false;
    };
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitResult(null);

    if (!diseaseId) {
      setErrorMsg('Please select a disease.');
      return;
    }

    const trimmedCases = String(reportedCases).trim();
    if (!/^\d+$/.test(trimmedCases)) {
      setErrorMsg('Confirmed cases must be a positive whole number.');
      return;
    }

    const parsedCases = Number(trimmedCases);
    if (!Number.isInteger(parsedCases) || parsedCases <= 0) {
      setErrorMsg('Confirmed cases must be greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await supplyChainService.submitOutbreakReport({
        diseaseId: Number(diseaseId),
        reportedCases: parsedCases,
      });

      setSubmitResult(response);
      setDiseaseId('');
      setReportedCases('');
      await loadReports();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit disease report.');
    } finally {
      setSubmitting(false);
    }
  };

  const outbreakCount = reports.filter((r) => r.outbreakDetected).length;

  return (
    <div className="space-y-8 pb-16">
      {/* HEADER SECTION */}
      <section className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-lg relative overflow-hidden">
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700 text-white flex items-center justify-center shadow-md shrink-0 border border-slate-700">
              <FileText size={26} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Disease Reports
                </h1>
                <span className="inline-flex items-center gap-1 bg-blue-500/20 text-blue-300 border border-blue-400/30 px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wider">
                  <ShieldCheck size={12} />
                  Hospital Admin
                </span>
              </div>
              <p className="text-slate-400 text-xs sm:text-sm font-medium mt-1">
                {hospitalName || 'Assigned Hospital'} • Logged in as{' '}
                <span className="text-white font-bold">{adminName}</span>
                {threshold != null && (
                  <>
                    {' '}• Outbreak Threshold:{' '}
                    <span className="text-amber-300 font-bold">{threshold} cases</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadReports}
            disabled={reportsLoading || initialLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-all cursor-pointer shrink-0 disabled:opacity-60"
          >
            <RefreshCw size={14} className={reportsLoading ? 'animate-spin' : ''} />
            <span>Refresh Reports</span>
          </button>
        </div>
      </section>

      {/* METRICS SUMMARY */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Submitted Reports</p>
            <h3 className="text-xl font-black text-slate-900 mt-1">
              {initialLoading ? '—' : reports.length}
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-1">For your hospital</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
            <FileText size={22} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Outbreaks Detected</p>
            <h3 className="text-xl font-black text-slate-900 mt-1">
              {initialLoading ? '—' : outbreakCount}
            </h3>
            <p className="text-[11px] text-red-600 font-bold mt-1">
              {outbreakCount > 0 ? 'Supply alerts triggered' : 'No active outbreaks'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0 border border-red-100">
            <AlertTriangle size={22} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tracked Diseases</p>
            <h3 className="text-xl font-black text-slate-900 mt-1">
              {initialLoading ? '—' : diseases.length}
            </h3>
            <p className="text-[11px] text-teal-600 font-bold mt-1">Loaded from database</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0 border border-teal-100">
            <Activity size={22} />
          </div>
        </div>
      </div>

      {/* FORM & HISTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* SUBMIT REPORT FORM (4 Cols) */}
        <section className="lg:col-span-4 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-sm space-y-5">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="font-black text-slate-900 text-lg">Submit Disease Report</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reports are automatically associated with your hospital
            </p>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs font-semibold flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {submitResult && (
            <div
              className={`p-3.5 rounded-xl text-xs font-semibold flex items-start gap-2 border ${
                submitResult.outbreakDetected
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {submitResult.outbreakDetected ? (
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
              ) : (
                <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
              )}
              <div className="space-y-1">
                <p className="font-extrabold">
                  {submitResult.outbreakDetected ? 'Outbreak Detected' : 'Report Saved — No Outbreak'}
                </p>
                <p className="font-medium leading-relaxed">{submitResult.message}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {/* Disease Selection */}
            <div className="space-y-1.5">
              <label htmlFor="disease-select" className="font-bold text-slate-700 block">
                Disease *
              </label>
              <div className="relative">
                <select
                  id="disease-select"
                  value={diseaseId}
                  onChange={(e) => setDiseaseId(e.target.value)}
                  required
                  disabled={initialLoading || diseases.length === 0 || submitting}
                  className="w-full px-3.5 pr-10 py-3 rounded-xl border border-slate-200 font-medium text-slate-800 bg-slate-50 focus:outline-none focus:border-slate-800 focus:bg-white appearance-none disabled:opacity-60"
                >
                  <option value="">
                    {initialLoading
                      ? 'Loading diseases...'
                      : diseases.length === 0
                      ? 'No diseases available'
                      : 'Select a disease'}
                  </option>
                  {diseases.map((disease) => (
                    <option key={disease.diseaseId} value={disease.diseaseId}>
                      {disease.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
              </div>
            </div>

            {/* Confirmed Cases */}
            <div className="space-y-1.5">
              <label htmlFor="confirmed-cases-input" className="font-bold text-slate-700 block">
                Confirmed Cases *
              </label>
              <input
                id="confirmed-cases-input"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={reportedCases}
                onChange={(e) => setReportedCases(e.target.value)}
                placeholder="Enter confirmed case count"
                required
                disabled={submitting}
                className="w-full px-3.5 py-3 rounded-xl border border-slate-200 font-medium text-slate-800 bg-slate-50 focus:outline-none focus:border-slate-800 focus:bg-white disabled:opacity-60"
              />
              {threshold != null && (
                <p className="text-[11px] text-slate-500 font-medium">
                  Outbreak alerts trigger at {threshold} or more confirmed cases.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || initialLoading || diseases.length === 0}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-extrabold py-3.5 px-4 rounded-xl shadow-md transition-colors uppercase tracking-wider text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Submitting Report...</span>
                </>
              ) : (
                <>
                  <Send size={15} />
                  <span>Submit Disease Report</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* PREVIOUSLY SUBMITTED REPORTS (8 Cols) */}
        <section className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="font-black text-slate-900 text-lg">Previously Submitted Reports</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Historical disease case reports submitted for {hospitalName || 'your hospital'}
              </p>
            </div>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
              {reports.length} {reports.length === 1 ? 'Report' : 'Reports'}
            </span>
          </div>

          {initialLoading || reportsLoading ? (
            <div className="flex items-center gap-3 py-12 justify-center text-slate-400">
              <Loader2 size={20} className="animate-spin" />
              <span className="text-sm font-semibold">Loading reports…</span>
            </div>
          ) : reports.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <FileText size={32} className="mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-500">No disease reports submitted yet.</p>
              <p className="text-xs text-slate-400">
                Use the form to submit your hospital's first confirmed case report.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Report ID</th>
                    <th className="py-3 pr-4">Disease</th>
                    <th className="py-3 pr-4">Reported Cases</th>
                    <th className="py-3 pr-4">Submitted</th>
                    <th className="py-3">Outbreak Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {reports.map((report) => (
                    <tr key={report.reportId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pr-4 font-mono font-bold text-slate-500">
                        #{report.reportId}
                      </td>
                      <td className="py-3.5 pr-4 font-extrabold text-slate-900">
                        {report.disease?.name || '—'}
                      </td>
                      <td className="py-3.5 pr-4 font-bold text-slate-700">
                        {report.reportedCases}
                      </td>
                      <td className="py-3.5 pr-4 text-slate-500 font-medium whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} className="text-slate-400" />
                          {formatTimestamp(report.createdAt)}
                        </span>
                      </td>
                      <td className="py-3.5">
                        <OutbreakStatusBadge detected={Boolean(report.outbreakDetected)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default DiseaseReports;
