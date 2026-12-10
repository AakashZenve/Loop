import React, { useState } from 'react';
import { api, resolveMediaUrl } from '../services/api';

export default function CrewDetailModal({ member, onClose, currentUser, onRequireAuth }) {
  const [message, setMessage] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!member) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!currentUser) {
      if (onRequireAuth) {
        onClose();
        onRequireAuth('join');
      }
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      await api.sendBrief({
        recipientCrewMemberId: member.id,
        recipientUserId: member.userId || null,
        recipientName: member.name,
        projectTitle: projectTitle.trim(),
        department: member.department || member.role || 'Actor',
        details: message.trim(),
      });
      setSent(true);
      setTimeout(() => {
        setSent(false);
        setProjectTitle('');
        setMessage('');
        onClose();
      }, 1500);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to send brief.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative my-6 animate-in fade-in zoom-in-95 duration-200">

        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg hover:bg-gray-100"
        >
          ✕
        </button>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-gray-100">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-gray-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">
            {member.spritePos ? (
              <div
                className="w-full h-full bg-cover"
                style={{
                  backgroundImage: `url('${member.avatar}')`,
                  backgroundPosition: member.spritePos,
                  backgroundSize: '320%',
                }}
              />
            ) : (member.avatar || member.avatarUrl) ? (
              <img
                src={resolveMediaUrl(member.avatar || member.avatarUrl)}
                alt={member.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <svg className="w-12 h-12 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            )}
          </div>

          <div>
            <span className="inline-block text-[var(--primary-text)] font-bold text-xs uppercase tracking-wider mb-1">
              {member.role}
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-950 mb-1">
              {member.name}
            </h2>
            <p className="text-gray-600 text-sm mb-2">
              📍 {member.location} · 🗣️ {member.languages}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-medium">
                ★ 5.0 Rating
              </span>
              <span className="bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full font-medium">
                Verified Loopiaz Member
              </span>
            </div>
          </div>
        </div>

        <div className="py-5 space-y-4">
          <div>
            <h3 className="text-xs font-bold uppercase text-gray-500 mb-1">About &amp; Style</h3>
            <p className="text-gray-700 text-sm leading-relaxed">
              {member.bio}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase text-gray-500 mb-1">Notable Credits</h3>
            <p className="text-gray-700 text-sm font-medium">
              {member.credits || "Feature films, Independent shorts, TV series & Brand campaigns."}
            </p>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <h3 className="text-sm font-bold text-gray-950 mb-3">
              Send Project Brief to {member.name}
            </h3>

            {errorMsg && (
              <div className="mb-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {sent ? (
              <div className="bg-emerald-50 text-emerald-800 p-4 rounded-lg text-sm text-center font-medium">
                ✓ Brief saved and delivered to {member.name}'s Loopiaz inbox!
              </div>
            ) : (
              <form onSubmit={handleSend} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Project Name / Working Title"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
                <textarea
                  rows={2}
                  required
                  placeholder={`Describe shoot dates, role requirements, and rate for ${member.name}...`}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full theme-btn-primary text-white font-medium py-2.5 rounded-lg text-sm transition-all disabled:opacity-60"
                >
                  {submitting ? 'Sending Brief...' : currentUser ? 'Send Brief via Loopiaz Inbox' : 'Sign in to Send Brief'}
                </button>
              </form>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
