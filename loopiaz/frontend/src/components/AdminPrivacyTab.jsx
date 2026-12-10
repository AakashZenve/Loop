import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function AdminPrivacyTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [versionFilter, setVersionFilter] = useState('ALL');

  // Publish new policy version form
  const [policyType, setPolicyType] = useState('PRIVACY_POLICY');
  const [newVersion, setNewVersion] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [summaryOfChanges, setSummaryOfChanges] = useState('');
  const [materialUpdate, setMaterialUpdate] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const [requestEdits, setRequestEdits] = useState({});
  const [savingReqId, setSavingReqId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminPrivacyOverview({
        q: query,
        status: statusFilter,
        version: versionFilter,
      });
      setData(res);
      const nextEdits = {};
      for (const r of res?.privacyRequests || []) {
        nextEdits[r.requestId] = { status: r.status, adminNotes: r.adminNotes || '' };
      }
      setRequestEdits(nextEdits);
    } catch (err) {
      setError(err.message || 'Unable to load consent management overview.');
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, versionFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePublishPolicy = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setPublishing(true);
    try {
      const res = await api.publishAdminPolicyUpdate({
        policyType,
        version: newVersion.trim(),
        title: newTitle.trim(),
        summaryOfChanges: summaryOfChanges.trim(),
        materialUpdate,
      });
      if (res?.success) {
        setNotice(`Published ${policyType} v${res.policy?.version}.`);
        setNewVersion('');
        setNewTitle('');
        setSummaryOfChanges('');
        await loadData();
      }
    } catch (err) {
      setError(err.message || 'Unable to publish policy update.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveRequest = async (requestId) => {
    const edit = requestEdits[requestId];
    if (!edit) return;
    setSavingReqId(requestId);
    setError('');
    setNotice('');
    try {
      await api.updateAdminPrivacyRequest(requestId, edit);
      setNotice(`Privacy request ${requestId} updated.`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to update privacy request.');
    } finally {
      setSavingReqId('');
    }
  };

  const stats = data?.stats || {};
  const availableVersions = Array.from(
    new Set((data?.policyHistory || []).map((p) => p.version).filter(Boolean))
  );

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {/* Overview Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Total Registered Users
          </p>
          <p className="text-2xl font-bold text-gray-950 mt-1.5">
            {loading ? '...' : stats.totalRegisteredUsers ?? 0}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Accepted Current Policy
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1.5">
            {loading ? '...' : stats.acceptedCurrentPolicyUsers ?? 0}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Pending / Declined Consent
          </p>
          <p className="text-2xl font-bold text-amber-700 mt-1.5">
            {loading ? '...' : (stats.pendingConsentUsers ?? 0) + (stats.declinedConsentUsers ?? 0)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Active Policy Versions
          </p>
          <div className="mt-1.5">
            <p className="text-sm font-bold text-gray-950">
              Privacy v{stats.currentPrivacyPolicyVersion || '1.0.0'}
            </p>
            <p className="text-xs text-gray-600">
              Terms v{stats.currentTermsVersion || '1.0.0'}
            </p>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by user name, ID, or consent ID..."
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="PENDING_CONSENT">Pending Consent</option>
          <option value="DECLINED">Declined</option>
        </select>
        <select
          value={versionFilter}
          onChange={(e) => setVersionFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm bg-white"
        >
          <option value="ALL">All Versions</option>
          {availableVersions.map((v) => (
            <option key={v} value={v}>
              v{v}
            </option>
          ))}
        </select>
      </div>

      {/* User Consent Status Table */}
      <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs">
        <h3 className="text-sm font-bold text-gray-950 mb-3">User Consent Status</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th className="py-2 pr-4 font-semibold">User</th>
                <th className="py-2 pr-4 font-semibold">Masked Email</th>
                <th className="py-2 pr-4 font-semibold">Consent Status</th>
                <th className="py-2 pr-4 font-semibold">Policy / Terms</th>
                <th className="py-2 font-semibold">Consent Date &amp; Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.users || []).map((u) => (
                <tr key={u.userId}>
                  <td className="py-2.5 pr-4 font-medium text-gray-900">
                    {u.displayName} <span className="text-gray-400">#{u.userId}</span>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-gray-600">{u.maskedEmail}</td>
                  <td className="py-2.5 pr-4 font-semibold">{u.consentStatus}</td>
                  <td className="py-2.5 pr-4">
                    {u.acceptedPrivacyPolicyVersion ? `v${u.acceptedPrivacyPolicyVersion}` : '—'} /{' '}
                    {u.acceptedTermsVersion ? `v${u.acceptedTermsVersion}` : '—'}
                  </td>
                  <td className="py-2.5 text-gray-600">{fmtDate(u.consentTimestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Consent History */}
      <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs">
        <h3 className="text-sm font-bold text-gray-950 mb-3">Consent Audit History</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th className="py-2 pr-4 font-semibold">Consent ID</th>
                <th className="py-2 pr-4 font-semibold">User</th>
                <th className="py-2 pr-4 font-semibold">Status</th>
                <th className="py-2 pr-4 font-semibold">Privacy / Terms</th>
                <th className="py-2 pr-4 font-semibold">Source</th>
                <th className="py-2 font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.consentHistory || []).map((c) => (
                <tr key={c.consentId}>
                  <td className="py-2 pr-4 font-mono text-[11px] text-gray-700">{c.consentId}</td>
                  <td className="py-2 pr-4">
                    {c.displayName || `User #${c.userId}`} ({c.maskedEmail})
                  </td>
                  <td className="py-2 pr-4 font-semibold">{c.consentStatus}</td>
                  <td className="py-2 pr-4">
                    v{c.privacyPolicyVersion} / v{c.termsVersion}
                  </td>
                  <td className="py-2 pr-4 text-gray-600">{c.consentSource}</td>
                  <td className="py-2 text-gray-600">{fmtDate(c.consentTimestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Policy Version Management & History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-gray-950">Publish Policy Update</h3>
          <form onSubmit={handlePublishPolicy} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">Policy Type</label>
                <select
                  value={policyType}
                  onChange={(e) => setPolicyType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
                >
                  <option value="PRIVACY_POLICY">Privacy Policy</option>
                  <option value="TERMS_AND_CONDITIONS">Terms &amp; Conditions</option>
                  <option value="DATA_SECURITY_POLICY">Data Security &amp; Protection Policy</option>
                  <option value="USER_RIGHTS_POLICY">User Rights &amp; Consent Policy</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">New Version *</label>
                <input
                  type="text"
                  required
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="e.g. 2.0.0"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">Title (Optional)</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Loopiaz Privacy Policy v2.0.0"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">Summary of Changes *</label>
              <textarea
                rows={3}
                required
                value={summaryOfChanges}
                onChange={(e) => setSummaryOfChanges(e.target.value)}
                placeholder="Explain important changes to users..."
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
              />
            </div>
            <label className="flex items-start gap-2.5 text-xs text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={materialUpdate}
                onChange={(e) => setMaterialUpdate(e.target.checked)}
                className="mt-0.5 rounded border-gray-300 shrink-0"
              />
              <span>Material update (require fresh consent from existing users)</span>
            </label>
            <button
              type="submit"
              disabled={publishing}
              className="px-4 py-2 rounded-xl theme-btn-primary text-white text-xs font-semibold disabled:opacity-50"
            >
              {publishing ? 'Publishing...' : 'Publish Policy Version'}
            </button>
          </form>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs">
          <h3 className="text-sm font-bold text-gray-950 mb-3">Policy Update History</h3>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {(data?.policyHistory || []).map((p) => (
              <div key={`${p.policyType}-${p.version}`} className="p-3 rounded-xl border border-gray-100 bg-gray-50/70 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-gray-900">
                    {p.policyType} v{p.version}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      p.active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {p.active ? 'Active' : 'Archived'}
                  </span>
                </div>
                <p className="text-gray-600 mt-1">{p.summaryOfChanges}</p>
                <p className="text-[11px] text-gray-400 mt-1">Effective: {fmtDate(p.effectiveAt)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Privacy Requests Management */}
      <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs">
        <h3 className="text-sm font-bold text-gray-950 mb-3">User Privacy Requests</h3>
        <div className="space-y-3">
          {(data?.privacyRequests || []).length === 0 ? (
            <p className="text-xs text-gray-500">No privacy requests submitted yet.</p>
          ) : (
            (data?.privacyRequests || []).map((r) => (
              <div key={r.requestId} className="p-3.5 rounded-xl border border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-gray-900">{r.requestId}</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">{r.requestType}</span>
                    <span className="text-gray-500">{r.displayName} ({r.maskedEmail})</span>
                  </div>
                  <p className="text-gray-700">{r.details || 'No details provided.'}</p>
                  <p className="text-[11px] text-gray-400">Submitted: {fmtDate(r.createdAt)}</p>
                </div>
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 shrink-0">
                  <select
                    value={requestEdits[r.requestId]?.status || r.status}
                    onChange={(e) =>
                      setRequestEdits((prev) => ({
                        ...prev,
                        [r.requestId]: { ...(prev[r.requestId] || {}), status: e.target.value },
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="IN_REVIEW">IN_REVIEW</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>
                  <input
                    type="text"
                    value={requestEdits[r.requestId]?.adminNotes ?? ''}
                    onChange={(e) =>
                      setRequestEdits((prev) => ({
                        ...prev,
                        [r.requestId]: { ...(prev[r.requestId] || {}), adminNotes: e.target.value },
                      }))
                    }
                    placeholder="Admin notes..."
                    className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs w-full sm:w-44"
                  />
                  <button
                    type="button"
                    disabled={savingReqId === r.requestId}
                    onClick={() => handleSaveRequest(r.requestId)}
                    className="px-3 py-1.5 rounded-lg bg-gray-950 text-white text-xs font-semibold hover:bg-gray-800 disabled:opacity-50"
                  >
                    {savingReqId === r.requestId ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
