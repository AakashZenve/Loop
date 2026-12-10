import React, { useState, useRef, useEffect } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../services/api';

function formatTimestamp(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function BriefConversationSection({
  brief,
  currentUser,
  mode = 'received', // 'received' | 'sent'
  onAccept,
  onDecline,
  onEditStart,
  onDelete,
  onBriefUpdated,
  isUpdatingStatus = false,
  isEditing = false,
  editingData = null,
  onEditingDataChange,
  onSaveEdit,
  onCancelEdit,
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState('');
  const textareaRef = useRef(null);

  // Per-message 3-dot menu, inline edit, and delete confirmation state
  const [openMenuReplyId, setOpenMenuReplyId] = useState(null);
  const [editingReplyId, setEditingReplyId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState(null);
  const [deletingReply, setDeletingReply] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (composerOpen && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [composerOpen]);

  useEffect(() => {
    if (openMenuReplyId == null) return;
    const handleOutside = () => setOpenMenuReplyId(null);
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [openMenuReplyId]);

  const status = (brief?.status || 'SENT').toUpperCase();
  const isAccepted = status === 'ACCEPTED';
  const isDeclined = status === 'DECLINED';
  const replies = Array.isArray(brief?.replies)
    ? [...brief.replies].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))
    : [];

  const handleSendReply = async (e) => {
    e.preventDefault();
    setReplyError('');
    const trimmed = draft.trim();
    if (!trimmed) {
      setReplyError('Please enter a message before sending your reply.');
      return;
    }
    if (sendingReply) return;

    setSendingReply(true);
    try {
      const res = await api.replyToBrief(brief.id, trimmed);
      const updated = res?.brief;
      setDraft('');
      setComposerOpen(false);
      if (updated && onBriefUpdated) {
        onBriefUpdated(updated);
      }
    } catch (err) {
      setReplyError(err?.message || 'Unable to send reply. Please try again.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleSaveReplyEdit = async (e, replyId) => {
    e.preventDefault();
    setEditError('');
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setEditError('Message cannot be empty.');
      return;
    }
    if (savingEdit) return;

    setSavingEdit(true);
    try {
      const res = await api.editBriefReply(brief.id, replyId, trimmed);
      const updated = res?.brief;
      setEditingReplyId(null);
      setEditDraft('');
      if (updated && onBriefUpdated) {
        onBriefUpdated(updated);
      }
    } catch (err) {
      setEditError(err?.message || 'Unable to update message. Please try again.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteReply = async () => {
    if (!confirmDeleteReplyId || deletingReply) return;
    setDeleteError('');
    setDeletingReply(true);
    try {
      const res = await api.deleteBriefReply(brief.id, confirmDeleteReplyId);
      const updated = res?.brief;
      setConfirmDeleteReplyId(null);
      if (updated && onBriefUpdated) {
        onBriefUpdated(updated);
      }
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete message. Please try again.');
    } finally {
      setDeletingReply(false);
    }
  };

  return (
    <div
      data-testid={`brief-card-${brief.id}`}
      className="p-4 sm:p-5 rounded-xl border border-gray-200 bg-white shadow-xs space-y-3"
    >
      {mode === 'sent' && isEditing && editingData ? (
        <div className="space-y-2.5">
          <input
            type="text"
            value={editingData.projectTitle}
            onChange={(e) => onEditingDataChange({ ...editingData, projectTitle: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
            placeholder="Project title"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={editingData.shootDates}
              onChange={(e) => onEditingDataChange({ ...editingData, shootDates: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 text-sm"
              placeholder="Dates"
            />
            <input
              type="text"
              value={editingData.location}
              onChange={(e) => onEditingDataChange({ ...editingData, location: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 text-sm"
              placeholder="Location"
            />
            <input
              type="text"
              value={editingData.compensation}
              onChange={(e) => onEditingDataChange({ ...editingData, compensation: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 text-sm"
              placeholder="Compensation"
            />
          </div>
          <textarea
            rows={2}
            value={editingData.details}
            onChange={(e) => onEditingDataChange({ ...editingData, details: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onSaveEdit && onSaveEdit(brief.id)}
              className="px-3 py-1.5 bg-[var(--primary-color)] text-white rounded-lg text-xs font-medium"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium text-gray-700"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Original Brief Message (Top of Conversation) */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary-text)]">
                {brief.department}
              </span>
              <h4 className="text-sm sm:text-base font-bold text-gray-950">{brief.projectTitle}</h4>
              <p className="text-xs text-gray-500">
                {mode === 'received'
                  ? `From: ${brief.senderName || 'Producer'}`
                  : `To: ${brief.recipientName || 'Creator'}`}
                {brief.createdAt ? ` · ${formatTimestamp(brief.createdAt)}` : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span
                className={`px-2.5 py-0.5 rounded-full font-semibold border ${
                  isAccepted
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : isDeclined
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-blue-50 text-[var(--primary-text)] border-blue-200'
                }`}
              >
                {status}
              </span>
              {mode === 'sent' && onEditStart && (
                <button
                  type="button"
                  onClick={() => onEditStart(brief)}
                  title="Edit"
                  aria-label="Edit"
                  className="p-1.5 rounded-lg text-gray-600 hover:text-gray-950 hover:bg-gray-100 transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
              {mode === 'sent' && onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Are you sure you want to permanently delete this brief?')) {
                      onDelete(brief.id);
                    }
                  }}
                  title="Delete"
                  aria-label="Delete"
                  className="p-1.5 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {brief.details && (
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-100 text-xs sm:text-sm text-gray-800 whitespace-pre-wrap">
              {brief.details}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
            <span>Dates: {brief.shootDates || 'TBD'}</span>
            <span>Location: {brief.location || 'Pan-India'}</span>
            <span>Compensation: {brief.compensation || 'Negotiable'}</span>
          </div>

          {/* Accept / Decline Controls for Received Briefs */}
          {mode === 'received' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isAccepted ? (
                <button
                  type="button"
                  disabled
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold cursor-default"
                >
                  ✓ Accepted
                </button>
              ) : isDeclined ? (
                <span className="text-xs font-medium text-red-600">Brief declined</span>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={() => onAccept && onAccept(brief.id)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={() => onDecline && onDecline(brief.id)}
                    className="px-3.5 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold disabled:opacity-50 transition-colors"
                  >
                    Decline
                  </button>
                </>
              )}
            </div>
          )}

          {/* Chronological Conversation Replies */}
          {replies.length > 0 && (
            <div className="pt-3 mt-2 border-t border-gray-100 space-y-2.5">
              {replies.map((r) => {
                const isMine = currentUser?.id != null && Number(r.senderUserId) === Number(currentUser.id);
                const isDeleted = Boolean(r.deleted);
                const isEdited = Boolean(r.edited || (r.updatedAt && !isDeleted));
                const isEditingThis = editingReplyId === r.id;

                return (
                  <div
                    key={r.id}
                    data-testid={`reply-item-${r.id}`}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`relative max-w-[92%] sm:max-w-[82%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm border ${
                        isDeleted
                          ? 'bg-gray-50 border-gray-200 text-gray-500'
                          : isMine
                          ? 'bg-[var(--primary-soft)] border-[var(--primary-border)] text-gray-900'
                          : 'bg-gray-50 border-gray-200 text-gray-900'
                      }`}
                    >
                      {isDeleted ? (
                        <div className="space-y-0.5">
                          <p className="italic text-gray-500">This message was deleted</p>
                          <p className="text-[11px] text-gray-400">
                            {r.senderName || (isMine ? 'You' : 'Participant')} · {formatTimestamp(r.createdAt)}
                          </p>
                        </div>
                      ) : isEditingThis ? (
                        <form onSubmit={(e) => handleSaveReplyEdit(e, r.id)} className="space-y-2 min-w-[220px] sm:min-w-[300px]">
                          <textarea
                            rows={2}
                            value={editDraft}
                            onChange={(e) => {
                              setEditDraft(e.target.value);
                              if (editError) setEditError('');
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                          />
                          {editError && (
                            <p className="text-[11px] text-red-600 font-medium" role="alert">
                              {editError}
                            </p>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={savingEdit}
                              className="px-3 py-1 rounded-lg theme-btn-primary text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {savingEdit ? 'Saving...' : 'Save Changes'}
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => {
                                setEditingReplyId(null);
                                setEditDraft('');
                                setEditError('');
                              }}
                              className="px-3 py-1 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1 text-[11px] text-gray-500">
                              <span className="font-semibold text-gray-800">
                                {r.senderName || (isMine ? 'You' : 'Participant')}
                              </span>
                              <span>·</span>
                              <span>{formatTimestamp(r.createdAt)}</span>
                              {isEdited && (
                                <>
                                  <span>·</span>
                                  <span className="text-[10px] font-medium text-gray-500 bg-white/80 px-1.5 py-0.5 rounded border border-gray-200">
                                    Edited
                                  </span>
                                </>
                              )}
                            </div>

                            {isMine && (
                              <div className="relative shrink-0">
                                <button
                                  type="button"
                                  aria-label="Message actions"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuReplyId((prev) => (prev === r.id ? null : r.id));
                                  }}
                                  className="w-6 h-6 rounded-md hover:bg-black/10 text-gray-500 hover:text-gray-950 flex items-center justify-center text-sm font-bold leading-none transition-all duration-150"
                                >
                                  ⋮
                                </button>

                                {openMenuReplyId === r.id && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute right-0 mt-1 w-36 bg-white rounded-xl shadow-lg border border-gray-200 py-1 z-20 overflow-hidden"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuReplyId(null);
                                        setEditError('');
                                        setEditingReplyId(r.id);
                                        setEditDraft(r.message || '');
                                      }}
                                      className="w-full text-left px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-950 transition-colors duration-150"
                                    >
                                      Edit Message
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuReplyId(null);
                                        setDeleteError('');
                                        setConfirmDeleteReplyId(r.id);
                                      }}
                                      className="w-full text-left px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors duration-150"
                                    >
                                      Delete Message
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap break-words leading-relaxed">{r.message}</p>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Delete Message Confirmation Dialog */}
          {confirmDeleteReplyId != null && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-label="Confirm delete message"
            >
              <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-gray-200 p-5 space-y-4">
                <h5 className="text-sm sm:text-base font-bold text-gray-950">
                  Are you sure you want to delete this message?
                </h5>
                <p className="text-xs text-gray-600">
                  This will remove the message content for both participants and replace it with a deleted placeholder.
                </p>
                {deleteError && (
                  <p className="text-xs text-red-600 font-medium" role="alert">
                    {deleteError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={deletingReply}
                    onClick={() => {
                      setConfirmDeleteReplyId(null);
                      setDeleteError('');
                    }}
                    className="px-3.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingReply}
                    onClick={handleConfirmDeleteReply}
                    className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {deletingReply ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Single Reply Button & Composer Always Below Latest Message */}
          {isAccepted && (
            <div className="pt-2 border-t border-gray-100">
              {!composerOpen ? (
                <div className="flex justify-start">
                  <button
                    type="button"
                    onClick={() => {
                      setReplyError('');
                      setComposerOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-gray-950 hover:bg-gray-800 text-white text-xs font-semibold transition-colors"
                  >
                    Reply
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSendReply} className="space-y-2">
                  <textarea
                    ref={textareaRef}
                    rows={2}
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (replyError) setReplyError('');
                    }}
                    placeholder="Write your reply..."
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                  {replyError && (
                    <p className="text-xs text-red-600 font-medium" role="alert">
                      {replyError}
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={sendingReply}
                      className="px-4 py-1.5 rounded-lg theme-btn-primary text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {sendingReply ? 'Sending...' : 'Send Reply'}
                    </button>
                    <button
                      type="button"
                      disabled={sendingReply}
                      onClick={() => {
                        setComposerOpen(false);
                        setReplyError('');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
