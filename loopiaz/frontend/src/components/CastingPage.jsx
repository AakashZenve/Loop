import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Pencil, Trash2, XCircle, RotateCcw } from 'lucide-react';
import { api } from '../services/api';

const EMPTY_JOB = {
  title: '',
  projectType: 'Feature Film',
  department: 'Actor',
  roleRequired: '',
  location: '',
  compensation: '',
  description: '',
  requirements: '',
  deadline: '',
  postedBy: '',
};

export default function CastingPage({
  currentUser,
  onRequireAuth,
  initialOpenPostJob = false,
  onOpenProductionWorkspace,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('All roles');
  const [locationTerm, setLocationTerm] = useState('');
  const [includeClosed, setIncludeClosed] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [postJobModalOpen, setPostJobModalOpen] = useState(initialOpenPostJob);
  const [editingJobId, setEditingJobId] = useState(null);
  const [newJob, setNewJob] = useState(EMPTY_JOB);
  const [submittingJob, setSubmittingJob] = useState(false);

  const [selectedJob, setSelectedJob] = useState(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applyForm, setApplyForm] = useState({ applicantName: '', portfolioUrl: '', message: '' });
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applySuccess, setApplySuccess] = useState(false);
  const [applyError, setApplyError] = useState('');

  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [myApplicationsByJobId, setMyApplicationsByJobId] = useState({});
  const [applicantsModalJob, setApplicantsModalJob] = useState(null);
  const [applicantsList, setApplicantsList] = useState([]);
  const [applicantsLoading, setApplicantsLoading] = useState(false);
  const [applicantsError, setApplicantsError] = useState('');
  const [selectingAppId, setSelectingAppId] = useState(null);
  const [applicantSearch, setApplicantSearch] = useState('');
  const [applicantStatusFilter, setApplicantStatusFilter] = useState('All');
  const [viewingProfileApp, setViewingProfileApp] = useState(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await api.getCastingCalls({ includeClosed });
      setJobs(Array.isArray(list) ? list : []);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load casting calls.');
    } finally {
      setLoading(false);
    }
  }, [includeClosed]);

  const loadMyApplications = useCallback(async () => {
    if (!currentUser?.id) {
      setMyApplicationsByJobId({});
      return;
    }
    try {
      const res = await api.getMyCastingApplications();
      const apps = Array.isArray(res?.applications) ? res.applications : [];
      const map = {};
      apps.forEach((app) => {
        if (app?.castingCallId != null) {
          map[app.castingCallId] = app;
        }
      });
      setMyApplicationsByJobId(map);
    } catch {
      // Ignore if unauthenticated or unavailable
    }
  }, [currentUser?.id]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    loadMyApplications();
  }, [loadMyApplications]);

  useEffect(() => {
    if (initialOpenPostJob) {
      setEditingJobId(null);
      setNewJob({ ...EMPTY_JOB, postedBy: currentUser?.name || '' });
      setPostJobModalOpen(true);
    }
  }, [initialOpenPostJob, currentUser?.name]);

  const openCreateModal = () => {
    const launch = () => {
      setEditingJobId(null);
      setNewJob({ ...EMPTY_JOB, postedBy: currentUser?.name || '' });
      setErrorMsg('');
      setPostJobModalOpen(true);
    };
    if (onRequireAuth) {
      onRequireAuth('post_job', launch);
    } else {
      launch();
    }
  };

  const openEditModal = (job) => {
    setEditingJobId(job.id);
    setNewJob({
      title: job.title || '',
      projectType: job.projectType || 'Feature Film',
      department: job.department || 'Actor',
      roleRequired: job.roleRequired || '',
      location: job.location || '',
      compensation: job.compensation || '',
      description: job.description || '',
      requirements: job.requirements || '',
      deadline: job.deadline || '',
      postedBy: job.postedBy || '',
    });
    setErrorMsg('');
    setPostJobModalOpen(true);
  };

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const isClosed = Boolean(job.closed || job.active === false);
      if (!includeClosed && isClosed) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesSearch =
          (job.title && job.title.toLowerCase().includes(q)) ||
          (job.projectType && job.projectType.toLowerCase().includes(q)) ||
          (job.roleRequired && job.roleRequired.toLowerCase().includes(q)) ||
          (job.postedBy && job.postedBy.toLowerCase().includes(q)) ||
          (job.description && job.description.toLowerCase().includes(q));
        if (!matchesSearch) return false;
      }

      if (selectedRole !== 'All roles') {
        const r = selectedRole.toLowerCase();
        const matchesRole =
          (job.department && job.department.toLowerCase() === r) ||
          (job.roleRequired && job.roleRequired.toLowerCase().includes(r));
        if (!matchesRole) return false;
      }

      if (locationTerm.trim()) {
        const loc = locationTerm.toLowerCase();
        if (!job.location || !job.location.toLowerCase().includes(loc)) return false;
      }

      return true;
    });
  }, [jobs, searchTerm, selectedRole, locationTerm, includeClosed]);

  const handleSaveJob = async (e) => {
    e.preventDefault();
    if (!newJob.title.trim() || !newJob.roleRequired.trim() || submittingJob) return;

    setSubmittingJob(true);
    setErrorMsg('');
    try {
      if (editingJobId) {
        const res = await api.updateCastingCall(editingJobId, newJob);
        const updated = res.castingCall || res;
        setJobs((prev) => prev.map((j) => (j.id === editingJobId ? updated : j)));
        setNoticeMsg('Casting notice updated.');
      } else {
        const res = await api.createCastingCall(newJob);
        const created = res.castingCall || res;
        setJobs((prev) => [created, ...prev]);
        setNoticeMsg('Casting notice published and saved.');
      }
      setPostJobModalOpen(false);
      setEditingJobId(null);
      setNewJob(EMPTY_JOB);
      setTimeout(() => setNoticeMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save casting notice.');
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleToggleClosed = async (job) => {
    const nextClosed = !Boolean(job.closed || job.active === false);
    if (nextClosed && !window.confirm('Are you sure you want to close this casting post?')) {
      return;
    }
    try {
      const res = await api.updateCastingCall(job.id, { closed: nextClosed });
      const updated = res.castingCall || res;
      setJobs((prev) => prev.map((j) => (j.id === job.id ? updated : j)));
      setNoticeMsg(nextClosed ? 'Casting notice marked closed.' : 'Casting notice reopened.');
      setTimeout(() => setNoticeMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to update notice status.');
    }
  };

  const handleDeleteJob = async (id) => {
    if (!window.confirm('Are you sure you want to delete this casting post?')) {
      return;
    }
    try {
      await api.deleteCastingCall(id);
      setJobs((prev) => prev.filter((j) => j.id !== id));
      setDeleteConfirmId(null);
      setNoticeMsg('Casting notice deleted.');
      setTimeout(() => setNoticeMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to delete casting notice.');
      setDeleteConfirmId(null);
    }
  };

  const openApplyModal = (job) => {
    if (currentUser && job.userId && job.userId === currentUser.id) {
      setErrorMsg('You cannot apply to your own casting post.');
      return;
    }
    setSelectedJob(job);
    setApplyForm({
      applicantName: currentUser?.name || '',
      portfolioUrl: '',
      message: '',
    });
    setApplyError('');
    setApplySuccess(false);
    setApplyModalOpen(true);
  };

  const handleApply = async (e) => {
    e.preventDefault();
    if (!selectedJob || applySubmitting) return;
    setApplyError('');
    setApplySubmitting(true);
    try {
      const res = await api.applyToCasting({
        castingCallId: selectedJob.id,
        applicantName: applyForm.applicantName.trim(),
        email: currentUser?.email || '',
        phone: currentUser?.phone || '',
        portfolioUrl: applyForm.portfolioUrl.trim(),
        roleAppliedFor: selectedJob.roleRequired || selectedJob.department,
        message: applyForm.message.trim(),
      });
      const createdApp = res?.application || {
        castingCallId: selectedJob.id,
        status: 'APPLIED',
      };
      setMyApplicationsByJobId((prev) => ({
        ...prev,
        [selectedJob.id]: createdApp,
      }));
      setApplySuccess(true);
      setTimeout(() => {
        setApplySuccess(false);
        setApplyModalOpen(false);
        setSelectedJob(null);
      }, 1800);
    } catch (err) {
      setApplyError(err.message || 'Failed to submit application.');
    } finally {
      setApplySubmitting(false);
    }
  };

  const openApplicantsModal = async (job) => {
    setApplicantsModalJob(job);
    setApplicantsList([]);
    setApplicantsError('');
    setApplicantSearch('');
    setApplicantStatusFilter('All');
    setViewingProfileApp(null);
    setApplicantsLoading(true);
    try {
      const res = await api.getCastingApplications(job.id);
      setApplicantsList(Array.isArray(res?.applications) ? res.applications : []);
    } catch (err) {
      setApplicantsError(err?.message || 'Unable to load applications.');
    } finally {
      setApplicantsLoading(false);
    }
  };

  const handleSelectApplicant = async (applicationId, closeJob = false) => {
    if (!applicantsModalJob || selectingAppId) return;
    setSelectingAppId(applicationId);
    setApplicantsError('');
    try {
      const res = await api.selectCastingApplicant(applicantsModalJob.id, applicationId, closeJob);
      if (Array.isArray(res?.applications)) {
        setApplicantsList(res.applications);
      }
      if (res?.closed) {
        setApplicantsModalJob((prev) => (prev ? { ...prev, closed: true } : prev));
        setJobs((prev) => prev.map((j) => (j.id === applicantsModalJob.id ? { ...j, closed: true } : j)));
      }
      setNoticeMsg(closeJob ? 'Applicant selected and casting job closed.' : 'Applicant selected.');
    } catch (err) {
      setApplicantsError(err?.message || 'Unable to select applicant.');
    } finally {
      setSelectingAppId(null);
    }
  };

  const handleUpdateApplicantStatus = async (applicationId, nextStatus) => {
    if (!applicantsModalJob || selectingAppId) return;
    setSelectingAppId(applicationId);
    setApplicantsError('');
    try {
      const res = await api.updateCastingApplicationStatus(applicantsModalJob.id, applicationId, nextStatus);
      const updated = res?.application;
      setApplicantsList((prev) =>
        prev.map((a) => (a.id === applicationId ? { ...a, ...(updated || {}), status: nextStatus } : a))
      );
      if (viewingProfileApp?.id === applicationId) {
        setViewingProfileApp((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      }
    } catch (err) {
      setApplicantsError(err?.message || 'Unable to update applicant status.');
    } finally {
      setSelectingAppId(null);
    }
  };

  return (
    <div className="w-full bg-white min-h-[calc(100vh-80px)] text-gray-900 selection:bg-[var(--secondary-color)] selection:text-[var(--on-secondary)]">

      <section className="relative w-full h-[340px] sm:h-[380px] md:h-[420px] bg-black text-white overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-no-repeat transition-transform duration-700"
          style={{
            backgroundImage: `url('/assets/casting-banner.jpg'), url('./assets/casting-banner.jpg')`,
            backgroundPosition: 'center 45%',
            backgroundSize: 'cover',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 via-45% to-black/20"></div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30"></div>
        </div>

        <div className="relative h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
          <div className="max-w-2xl">
            <p className="text-gray-300 font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">
              THE NEXT CALL
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold text-white tracking-tight leading-none mb-3">
              Casting &amp; crew
            </h1>
            <p className="text-gray-200 text-sm sm:text-base font-normal max-w-xl leading-relaxed mb-6">
              Real productions. New roles. Your next credit.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={openCreateModal}
                className="theme-btn-primary text-white font-medium px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg text-sm sm:text-[14.5px] transition-all shadow-sm active:scale-[0.98]"
              >
                {currentUser ? 'Post a casting notice' : 'Sign in to post a job'}
              </button>
              <button
                onClick={() => {
                  if (onRequireAuth) {
                    onRequireAuth('production_workspace', () => {
                      if (onOpenProductionWorkspace) onOpenProductionWorkspace();
                    });
                  } else if (onOpenProductionWorkspace) {
                    onOpenProductionWorkspace();
                  }
                }}
                className="bg-white hover:bg-gray-50 text-gray-900 border border-gray-300 font-medium px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg text-sm sm:text-[14.5px] transition-all shadow-xs inline-flex items-center gap-1.5 active:scale-[0.98]"
              >
                <span>Production workspace</span>
                <span className="text-xs">↗</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="w-full bg-white pt-6 pb-16 sm:pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          {noticeMsg && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium flex items-center justify-between">
              <span>{noticeMsg}</span>
              <button onClick={() => setNoticeMsg('')} className="text-xs font-bold">✕</button>
            </div>
          )}
          {errorMsg && !postJobModalOpen && (
            <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium flex items-center justify-between">
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg('')} className="text-xs font-bold">✕</button>
            </div>
          )}

          <div className="mb-5">
            <h2 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight">
              Casting Jobs
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 sm:gap-4 mb-4">
            <div className="relative flex-1 min-w-[240px] sm:min-w-[280px] max-w-sm">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search jobs or productions"
                className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white transition-all shadow-xs"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="relative min-w-[160px] sm:min-w-[190px]">
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-gray-300 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent appearance-none pr-9 cursor-pointer transition-all shadow-xs"
              >
                <option value="All roles">All roles</option>
                <option value="Actor">Actor</option>
                <option value="Director">Director</option>
                <option value="Cinematographer">Cinematographer</option>
                <option value="Sound">Sound</option>
                <option value="Editor">Editor</option>
                <option value="Writer">Writer</option>
                <option value="Producer">Producer</option>
                <option value="Art director">Art director</option>
                <option value="Gaffer">Gaffer</option>
                <option value="Costume designer">Costume designer</option>
                <option value="Colorist">Colorist</option>
                <option value="Stunt coordinator">Stunt coordinator</option>
              </select>
              <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
                ⇅
              </div>
            </div>

            <div className="relative min-w-[170px] sm:min-w-[210px]">
              <input
                type="text"
                value={locationTerm}
                onChange={(e) => setLocationTerm(e.target.value)}
                placeholder="Location"
                className="w-full px-4 py-2.5 sm:py-3 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white transition-all shadow-xs"
              />
              {locationTerm && (
                <button
                  onClick={() => setLocationTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700 font-normal cursor-pointer select-none py-2 px-1">
              <input
                type="checkbox"
                checked={includeClosed}
                onChange={(e) => setIncludeClosed(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-[var(--primary-text)] focus:ring-[var(--primary-color)] cursor-pointer"
              />
              <span>Include closed jobs</span>
            </label>
          </div>

          <div className="text-sm text-gray-600 font-normal mt-4 mb-10">
            {loading ? 'Loading casting notices...' : `${filteredJobs.length} ${filteredJobs.length === 1 ? 'job' : 'jobs'}`}
          </div>

          {!loading && filteredJobs.length === 0 ? (
            <div className="py-20 sm:py-28 text-center border-t border-gray-100 flex flex-col items-center justify-center">
              <div className="mb-4">
                <svg className="w-12 h-12 text-[var(--primary-text)] mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.2 6 3 11l-.9-2.4c-.4-1.1.2-2.4 1.3-2.8l13.7-4.9c1.1-.4 2.4.2 2.8 1.3l.3.8Z" />
                  <path d="m6.2 5.3 3.1 3.9" />
                  <path d="m12.4 3.4 3.1 4" />
                  <path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
                </svg>
              </div>
              <h3 className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight mb-2">
                The casting board is open.
              </h3>
              <p className="text-sm sm:text-base text-gray-500 font-normal mb-6">
                No matching casting jobs found.
              </p>
              <button
                onClick={openCreateModal}
                className="theme-btn-primary text-white font-medium px-5 py-2.5 rounded-lg text-sm transition-all shadow-sm active:scale-[0.98]"
              >
                Post a casting notice
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4 border-t border-gray-100">
              {filteredJobs.map((job) => {
                const isOwner = Boolean(currentUser && job.userId && job.userId === currentUser.id);
                const isClosed = Boolean(job.closed || job.active === false);
                const openApplicantsModal = async (job) => {
    setApplicantsModalJob(job);
    setApplicantsList([]);
    setApplicantsError('');
    setApplicantSearch('');
    setApplicantStatusFilter('All');
    setViewingProfileApp(null);
    setApplicantsLoading(true);
    try {
      const res = await api.getCastingApplications(job.id);
      setApplicantsList(Array.isArray(res?.applications) ? res.applications : []);
    } catch (err) {
      setApplicantsError(err?.message || 'Unable to load applications.');
    } finally {
      setApplicantsLoading(false);
    }
  };

  const handleSelectApplicant = async (applicationId, closeJob = false) => {
    if (!applicantsModalJob || selectingAppId) return;
    setSelectingAppId(applicationId);
    setApplicantsError('');
    try {
      const res = await api.selectCastingApplicant(applicantsModalJob.id, applicationId, closeJob);
      if (Array.isArray(res?.applications)) {
        setApplicantsList(res.applications);
      }
      if (res?.closed) {
        setApplicantsModalJob((prev) => (prev ? { ...prev, closed: true } : prev));
        setJobs((prev) => prev.map((j) => (j.id === applicantsModalJob.id ? { ...j, closed: true } : j)));
      }
      setNoticeMsg(closeJob ? 'Applicant selected and casting job closed.' : 'Applicant selected.');
    } catch (err) {
      setApplicantsError(err?.message || 'Unable to select applicant.');
    } finally {
      setSelectingAppId(null);
    }
  };

  const handleUpdateApplicantStatus = async (applicationId, nextStatus) => {
    if (!applicantsModalJob || selectingAppId) return;
    setSelectingAppId(applicationId);
    setApplicantsError('');
    try {
      const res = await api.updateCastingApplicationStatus(applicantsModalJob.id, applicationId, nextStatus);
      const updated = res?.application;
      setApplicantsList((prev) =>
        prev.map((a) => (a.id === applicationId ? { ...a, ...(updated || {}), status: nextStatus } : a))
      );
      if (viewingProfileApp?.id === applicationId) {
        setViewingProfileApp((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      }
    } catch (err) {
      setApplicantsError(err?.message || 'Unable to update applicant status.');
    } finally {
      setSelectingAppId(null);
    }
  };

  return (
                  <div
                    key={job.id}
                    className={`bg-white rounded-2xl border p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between ${isClosed ? 'border-gray-200 opacity-80' : 'border-gray-200/90 hover:border-gray-300'}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="inline-block text-[var(--primary-text)] bg-blue-50 border border-blue-100 font-bold text-xs uppercase px-2.5 py-1 rounded-md">
                            {job.department || 'ROLE'}
                          </span>
                          {isClosed && (
                            <span className="inline-block text-gray-600 bg-gray-100 font-semibold text-[11px] uppercase px-2 py-0.5 rounded-md">
                              Closed
                            </span>
                          )}
                        </div>
                        {job.deadline && (
                          <span className="text-xs text-gray-400 font-mono">
                            Deadline: {job.deadline}
                          </span>
                        )}
                      </div>

                      <h4 className="text-lg font-bold text-gray-950 leading-snug mb-1">
                        {job.title}
                      </h4>
                      {job.roleRequired && (
                        <p className="text-xs font-medium text-gray-500 mb-2">
                          {job.projectType || 'Feature Film'} · {job.roleRequired}
                        </p>
                      )}

                      <p className="text-xs sm:text-[13px] text-gray-600 line-clamp-3 leading-relaxed mb-4">
                        {job.description}
                      </p>

                      <div className="space-y-1.5 text-xs text-gray-500 border-t border-gray-100 pt-3">
                        {job.location && (
                          <p><span className="font-medium text-gray-700">Location:</span> {job.location}</p>
                        )}
                        {job.compensation && (
                          <p><span className="font-medium text-gray-700">Compensation:</span> {job.compensation}</p>
                        )}
                        {job.postedBy && (
                          <p><span className="font-medium text-gray-700">Posted by:</span> {job.postedBy}</p>
                        )}
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-gray-100 space-y-2">
                      {!isOwner && myApplicationsByJobId[job.id] && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                          <span className="font-semibold text-emerald-800">
                            {myApplicationsByJobId[job.id].status === 'SELECTED'
                              ? 'Selected'
                              : myApplicationsByJobId[job.id].status === 'NOT_SELECTED'
                                ? 'Not Selected'
                                : 'Applied'}
                          </span>
                          <span className="text-emerald-700">Application submitted</span>
                        </div>
                      )}

                      {!isClosed && !isOwner && !myApplicationsByJobId[job.id] && (
                        <button
                          onClick={() => openApplyModal(job)}
                          className="w-full bg-gray-950 hover:bg-black text-white font-medium py-2.5 rounded-lg text-sm transition-all"
                        >
                          Apply to this Call
                        </button>
                      )}

                      {isOwner && (
                        <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                          <button
                            type="button"
                            onClick={() => openApplicantsModal(job)}
                            className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-900 font-medium transition-colors"
                          >
                            View Applicants
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(job)}
                              title="Edit"
                              aria-label="Edit"
                              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 hover:text-gray-950 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleClosed(job)}
                              title={isClosed ? 'Reopen' : 'Close'}
                              aria-label={isClosed ? 'Reopen' : 'Close'}
                              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 hover:text-gray-950 transition-colors"
                            >
                              {isClosed ? <RotateCcw className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteJob(job.id)}
                              title="Delete"
                              aria-label="Delete"
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      </section>

      {/* MODAL 1: Post / Edit Casting Notice */}
      {postJobModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-950">
                  {editingJobId ? 'Edit Casting Notice' : 'Post a Casting Notice'}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Reach verified cinema talent across Loopiaz</p>
              </div>
              <button
                onClick={() => setPostJobModalOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveJob} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Production / Notice Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Lead Antagonist (Male, 28-35) for Feature Film"
                  value={newJob.title}
                  onChange={(e) => setNewJob({ ...newJob, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Department</label>
                  <select
                    value={newJob.department}
                    onChange={(e) => setNewJob({ ...newJob, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  >
                    <option value="Actor">Actor</option>
                    <option value="Director">Director</option>
                    <option value="Cinematographer">Cinematographer</option>
                    <option value="Sound">Sound</option>
                    <option value="Editor">Editor</option>
                    <option value="Gaffer">Gaffer</option>
                    <option value="Writer">Writer</option>
                    <option value="Producer">Producer</option>
                    <option value="Art director">Art director</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Project Type</label>
                  <select
                    value={newJob.projectType}
                    onChange={(e) => setNewJob({ ...newJob, projectType: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  >
                    <option value="Feature Film">Feature Film</option>
                    <option value="Web Series">Web Series</option>
                    <option value="Short Film">Short Film</option>
                    <option value="Documentary">Documentary</option>
                    <option value="Music Video">Music Video</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Role / Craft Required *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lead Antagonist"
                    value={newJob.roleRequired}
                    onChange={(e) => setNewJob({ ...newJob, roleRequired: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru / Chennai"
                    value={newJob.location}
                    onChange={(e) => setNewJob({ ...newJob, location: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Compensation</label>
                  <input
                    type="text"
                    placeholder="e.g. ₹50,000 - ₹1,00,000"
                    value={newJob.compensation}
                    onChange={(e) => setNewJob({ ...newJob, compensation: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Deadline</label>
                  <input
                    type="text"
                    placeholder="e.g. 15 Jan 2027"
                    value={newJob.deadline}
                    onChange={(e) => setNewJob({ ...newJob, deadline: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Posted By / Production House</label>
                <input
                  type="text"
                  placeholder="e.g. Nilgiri Pictures"
                  value={newJob.postedBy}
                  onChange={(e) => setNewJob({ ...newJob, postedBy: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Description &amp; Story Context</label>
                <textarea
                  rows="3"
                  placeholder="Provide context on the character, scenes, shooting dates, etc."
                  value={newJob.description}
                  onChange={(e) => setNewJob({ ...newJob, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                ></textarea>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPostJobModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingJob}
                  className="px-5 py-2.5 rounded-lg theme-btn-primary text-white text-sm font-medium shadow-sm disabled:opacity-60"
                >
                  {submittingJob ? 'Saving...' : editingJobId ? 'Save Changes' : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Apply to Call */}
      {applyModalOpen && selectedJob && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-[var(--primary-text)] font-bold text-xs uppercase">{selectedJob.department}</span>
                <h3 className="text-lg font-bold text-gray-950 mt-0.5">{selectedJob.title}</h3>
              </div>
              <button
                onClick={() => setApplyModalOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {applySuccess ? (
              <div className="p-8 text-center">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center text-2xl mx-auto mb-3">
                  ✓
                </div>
                <h4 className="text-xl font-bold text-gray-950 mb-1">Application Submitted!</h4>
                <p className="text-sm text-gray-600">Your application has been saved and sent to {selectedJob.postedBy || 'the production team'}.</p>
              </div>
            ) : (
              <form onSubmit={handleApply} className="p-6 space-y-4">
                {applyError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                    {applyError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    value={applyForm.applicantName}
                    onChange={(e) => setApplyForm({ ...applyForm, applicantName: e.target.value })}
                    placeholder="Enter your name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Showreel / Portfolio Link</label>
                  <input
                    type="url"
                    value={applyForm.portfolioUrl}
                    onChange={(e) => setApplyForm({ ...applyForm, portfolioUrl: e.target.value })}
                    placeholder="https://vimeo.com/... or https://loopiaz.com/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Note to Casting Director</label>
                  <textarea
                    rows="3"
                    value={applyForm.message}
                    onChange={(e) => setApplyForm({ ...applyForm, message: e.target.value })}
                    placeholder="Briefly state your relevant experience and availability..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  ></textarea>
                </div>
                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setApplyModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={applySubmitting}
                    className="px-5 py-2 rounded-lg theme-btn-primary text-white text-sm font-medium shadow-sm disabled:opacity-60"
                  >
                    {applySubmitting ? 'Submitting...' : 'Submit Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {applicantsModalJob && (() => {
        const normalizeStatus = (s) => {
          const upper = (s || 'APPLIED').toUpperCase();
          if (upper === 'SHORTLISTED' || upper === 'SELECTED') return 'Shortlisted';
          if (upper === 'REJECTED' || upper === 'NOT_SELECTED') return 'Rejected';
          return 'Pending';
        };
        const filteredApplicants = applicantsList.filter((app) => {
          const label = normalizeStatus(app.status);
          if (applicantStatusFilter !== 'All' && label !== applicantStatusFilter) return false;
          if (applicantSearch.trim()) {
            const q = applicantSearch.toLowerCase().trim();
            const hay = `${app.applicantName || ''} ${app.email || ''} ${app.roleAppliedFor || ''} ${app.message || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const badgeClass = (status) => {
          const upper = (status || 'APPLIED').toUpperCase();
          if (upper === 'SELECTED') return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
          if (upper === 'SHORTLISTED') return 'bg-indigo-100 text-indigo-800 border border-indigo-200';
          if (upper === 'REJECTED' || upper === 'NOT_SELECTED') return 'bg-red-50 text-red-700 border border-red-200';
          return 'bg-amber-50 text-amber-800 border border-amber-200';
        };
        const formatStatusLabel = (status) => {
          const upper = (status || 'APPLIED').toUpperCase();
          if (upper === 'SELECTED') return 'Selected';
          if (upper === 'SHORTLISTED') return 'Shortlisted';
          if (upper === 'REJECTED') return 'Rejected';
          if (upper === 'NOT_SELECTED') return 'Not Selected';
          return 'Pending';
        };
        const initials = (name) =>
          (name || 'A')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0].toUpperCase())
            .join('');
        const formatDate = (dt) => {
          if (!dt) return '—';
          const d = new Date(dt);
          return Number.isNaN(d.getTime()) ? String(dt).slice(0, 10) : d.toLocaleDateString();
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-[92vw] sm:w-[88vw] max-w-6xl h-[85vh] flex flex-col overflow-hidden">
              {/* Header */}
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-4 bg-white shrink-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-xl font-bold text-gray-950">View Applicants</h3>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-800 border border-gray-200">
                    {applicantsList.length} {applicantsList.length === 1 ? 'Applicant' : 'Applicants'}
                  </span>
                  <span className="text-xs text-gray-500 hidden sm:inline">
                    · {applicantsModalJob.title} ({applicantsModalJob.closed ? 'Closed' : 'Open'})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!applicantsModalJob.closed && (
                    <button
                      type="button"
                      onClick={async () => {
                        await handleToggleClosed(applicantsModalJob);
                        setApplicantsModalJob((prev) => (prev ? { ...prev, closed: true } : prev));
                      }}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-800 hover:bg-gray-50"
                    >
                      Close Job
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setApplicantsModalJob(null)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                    aria-label="Close modal"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Search & Status Filters */}
              <div className="px-6 py-3.5 border-b border-gray-100 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <input
                  type="text"
                  value={applicantSearch}
                  onChange={(e) => setApplicantSearch(e.target.value)}
                  placeholder="Search by name, email, or position..."
                  className="w-full sm:w-80 px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/15"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['All', 'Pending', 'Shortlisted', 'Rejected'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setApplicantStatusFilter(tab)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        applicantStatusFilter === tab
                          ? 'bg-gray-950 text-white'
                          : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {applicantsError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    {applicantsError}
                  </div>
                )}

                {viewingProfileApp && (
                  <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs text-gray-700">
                      <p className="text-sm font-bold text-gray-950">
                        {viewingProfileApp.applicantName} · {viewingProfileApp.roleAppliedFor || 'Applicant'}
                      </p>
                      <p>
                        <span className="font-medium">Email:</span> {viewingProfileApp.email || '—'} ·{' '}
                        <span className="font-medium">Phone:</span> {viewingProfileApp.phone || '—'}
                      </p>
                      {viewingProfileApp.message && (
                        <p className="text-gray-800 whitespace-pre-line">{viewingProfileApp.message}</p>
                      )}
                      {viewingProfileApp.portfolioUrl && (
                        <p>
                          <a
                            href={viewingProfileApp.portfolioUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-700 font-medium hover:underline break-all"
                          >
                            Open Portfolio Link →
                          </a>
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingProfileApp(null)}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 self-start"
                    >
                      Hide Details
                    </button>
                  </div>
                )}

                {applicantsLoading ? (
                  <p className="text-sm text-gray-500">Loading applications...</p>
                ) : filteredApplicants.length === 0 ? (
                  <div className="text-center py-12 text-sm text-gray-500">
                    {applicantsList.length === 0
                      ? 'No applications received yet for this casting job.'
                      : 'No applicants match the current search or status filter.'}
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto rounded-xl border border-gray-200">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                            <th className="py-3 px-4">Applicant</th>
                            <th className="py-3 px-4">Applied Position</th>
                            <th className="py-3 px-4">Experience / Note</th>
                            <th className="py-3 px-4">Applied Date</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-xs">
                          {filteredApplicants.map((app) => (
                            <tr key={app.id} className="hover:bg-gray-50/70 transition-colors">
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-full bg-gray-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                    {initials(app.applicantName)}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-gray-950 text-sm">{app.applicantName}</p>
                                    <p className="text-gray-500">{app.email || 'No email'}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-gray-800 font-medium">
                                {app.roleAppliedFor || applicantsModalJob.roleRequired || '—'}
                              </td>
                              <td className="py-3.5 px-4 text-gray-600 max-w-xs">
                                <p className="line-clamp-2">{app.message || app.phone || '—'}</p>
                              </td>
                              <td className="py-3.5 px-4 text-gray-500 whitespace-nowrap">
                                {formatDate(app.appliedAt)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${badgeClass(app.status)}`}>
                                  {formatStatusLabel(app.status)}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setViewingProfileApp(app)}
                                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-medium"
                                  >
                                    View Profile
                                  </button>
                                  <button
                                    type="button"
                                    disabled={selectingAppId === app.id || app.status === 'SHORTLISTED'}
                                    onClick={() => handleUpdateApplicantStatus(app.id, 'SHORTLISTED')}
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium disabled:opacity-50"
                                  >
                                    Shortlist
                                  </button>
                                  <button
                                    type="button"
                                    disabled={selectingAppId === app.id || app.status === 'REJECTED'}
                                    onClick={() => handleUpdateApplicantStatus(app.id, 'REJECTED')}
                                    className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-medium disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="md:hidden space-y-3">
                      {filteredApplicants.map((app) => (
                        <div key={app.id} className="p-4 rounded-xl border border-gray-200 bg-white space-y-3 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-full bg-gray-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                                {initials(app.applicantName)}
                              </div>
                              <div>
                                <p className="font-semibold text-gray-950 text-sm">{app.applicantName}</p>
                                <p className="text-gray-500">{app.email || 'No email'}</p>
                              </div>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeClass(app.status)}`}>
                              {formatStatusLabel(app.status)}
                            </span>
                          </div>
                          <div className="space-y-1 text-gray-600">
                            <p><span className="font-medium text-gray-800">Position:</span> {app.roleAppliedFor || '—'}</p>
                            <p><span className="font-medium text-gray-800">Applied:</span> {formatDate(app.appliedAt)}</p>
                            {app.message && <p className="line-clamp-2">{app.message}</p>}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap pt-1">
                            <button
                              type="button"
                              onClick={() => setViewingProfileApp(app)}
                              className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-800 font-medium"
                            >
                              View Profile
                            </button>
                            <button
                              type="button"
                              disabled={selectingAppId === app.id || app.status === 'SHORTLISTED'}
                              onClick={() => handleUpdateApplicantStatus(app.id, 'SHORTLISTED')}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-medium disabled:opacity-50"
                            >
                              Shortlist
                            </button>
                            <button
                              type="button"
                              disabled={selectingAppId === app.id || app.status === 'REJECTED'}
                              onClick={() => handleUpdateApplicantStatus(app.id, 'REJECTED')}
                              className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 font-medium disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
}
