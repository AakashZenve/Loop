import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';

const DEPARTMENTS = [
  "Actor", "Director", "Cinematographer", "Editor", "Sound",
  "Writer", "Producer", "Art director", "Costume designer", "Makeup artist",
  "VFX artist", "Animator", "Composer", "Choreographer", "Casting director",
  "Production manager", "Gaffer", "Photographer", "Stunt coordinator", "Colorist",
  "Location scout", "Focus puller", "Script supervisor", "Practical effects artist"
];

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTS = ['jpg', 'jpeg', 'png', 'webp'];
const ALLOWED_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export default function JoinModal({ isOpen, onClose, onCreated, currentUser, onOpenStudio }) {
  const [formData, setFormData] = useState({
    name: '',
    role: 'Actor',
    department: 'Actor',
    location: 'Bengaluru',
    languages: 'English, Hindi, Tamil',
    bio: '',
    showreelUrl: '',
    email: '',
    phone: '',
    ratePerDay: 'Flexible',
  });

  const [selectedPhotos, setSelectedPhotos] = useState([]); // [{ file, previewUrl }]
  const [photoError, setPhotoError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const photoInputRef = useRef(null);

  useEffect(() => {
    if (isOpen && currentUser) {
      setFormData((prev) => ({
        ...prev,
        name: currentUser.name || prev.name,
        email: currentUser.email || prev.email,
        phone: currentUser.phone || prev.phone,
        location: currentUser.location || prev.location || 'Bengaluru',
        languages: currentUser.languages || prev.languages || 'English, Hindi, Tamil',
        bio: currentUser.bio || prev.bio,
        department: DEPARTMENTS.includes(currentUser.department) ? currentUser.department : prev.department,
        role: DEPARTMENTS.includes(currentUser.department) ? currentUser.department : prev.role,
      }));
      setSubmitError('');
      setPhotoError('');
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    return () => {
      selectedPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, [selectedPhotos]);

  if (!isOpen) return null;

  const alreadyHasPage = Boolean(currentUser?.hasFreePage);

  const handlePhotosPicked = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setPhotoError('');
    if (files.length === 0) return;

    const remainingSlots = 5 - selectedPhotos.length;
    if (remainingSlots <= 0) {
      setPhotoError('Free Page supports up to 5 portfolio photos.');
      return;
    }

    const accepted = [];
    for (const file of files.slice(0, remainingSlots)) {
      const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
      const mime = (file.type || '').toLowerCase();
      if (!ALLOWED_EXTS.includes(ext) || (mime && !ALLOWED_MIMES.includes(mime))) {
        setPhotoError(`"${file.name}" skipped: only JPG, JPEG, PNG, or WebP images are allowed.`);
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError(`"${file.name}" skipped: max file size is 10 MB.`);
        continue;
      }
      accepted.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    if (files.length > remainingSlots) {
      setPhotoError(`Only ${remainingSlots} slot(s) remained; up to 5 photos can be uploaded for a Free Page.`);
    }

    if (accepted.length > 0) {
      setSelectedPhotos((prev) => [...prev, ...accepted]);
    }
  };

  const handleRemoveSelectedPhoto = (idx) => {
    setSelectedPhotos((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setPhotoError('');
    setIsSubmitting(true);

    try {
      if (onCreated) {
        await onCreated({
          name: formData.name.trim(),
          role: formData.role.toUpperCase(),
          department: formData.department,
          location: formData.location.trim(),
          languages: formData.languages.trim(),
          bio: formData.bio.trim() || `Independent ${formData.role} dedicated to cinema and narrative excellence.`,
          showreelUrl: formData.showreelUrl.trim(),
          email: currentUser?.email || formData.email.trim(),
          phone: formData.phone.trim(),
          ratePerDay: formData.ratePerDay,
          registered: true,
        });
      }

      // Upload up to 5 real portfolio gallery photos to backend storage
      for (const entry of selectedPhotos) {
        await api.uploadGalleryPhoto(entry.file);
      }

      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        selectedPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        setSelectedPhotos([]);
        onClose();
        if (onOpenStudio) onOpenStudio();
      }, 1500);
    } catch (err) {
      setSubmitError(err.message || 'Error creating your free page. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 sm:p-8 shadow-2xl relative my-6 animate-in fade-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto">

        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-gray-400 hover:text-gray-700 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg hover:bg-gray-100"
        >
          ✕
        </button>

        {alreadyHasPage ? (
          <div className="text-center py-8">
            <div className="w-14 h-14 bg-blue-50 text-[var(--primary-text)] rounded-full flex items-center justify-center mx-auto text-2xl font-bold mb-4">
              ✓
            </div>
            <h3 className="text-2xl font-bold text-gray-950 mb-2">
              Your Free Page is already active!
            </h3>
            <p className="text-gray-600 text-sm mb-6 max-w-sm mx-auto">
              You are signed in as <strong>{currentUser?.name}</strong> ({currentUser?.email}). Edit your details, upload up to 5 gallery photos, or manage your portfolio in Creator Studio.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => { if (onOpenStudio) onOpenStudio(); else onClose(); }}
                className="px-5 py-2.5 rounded-lg theme-btn-primary text-white text-sm font-medium shadow-sm"
              >
                Open Creator Studio
              </button>
            </div>
          </div>
        ) : success ? (
          <div className="text-center py-10">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-2xl font-bold mb-4">
              ✓
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2">
              Welcome to Loopiaz!
            </h3>
            <p className="text-gray-600 text-sm">
              Your free portfolio page and photos have been saved to your account.
            </p>
          </div>
        ) : (
          <div>
            <div className="mb-5">
              <span className="text-[var(--primary-text)] font-bold text-xs uppercase tracking-wider">
                JOIN LOOPIAZ · ₹0 FOREVER
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-950 mt-1 mb-1.5">
                Create your free page.
              </h2>
              <p className="text-gray-600 text-xs sm:text-sm">
                Linked directly to your signed-in account ({currentUser?.email}).
              </p>
            </div>

            {submitError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-left">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Lakshmanan M"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    Department / Craft *
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value, role: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-sm bg-white"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    Base City / Location *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bengaluru"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                  Languages Spoken *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tamil, English, Hindi, Malayalam"
                  value={formData.languages}
                  onChange={(e) => setFormData({ ...formData, languages: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                  Bio / Brief Intro
                </label>
                <textarea
                  rows={2}
                  placeholder="Tell directors and producers about your craft, notable projects, and style..."
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    readOnly={Boolean(currentUser?.email)}
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className={`w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm ${currentUser?.email ? 'bg-gray-50 text-gray-600' : 'bg-white'}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    Showreel / Portfolio URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://vimeo.com/..."
                    value={formData.showreelUrl}
                    onChange={(e) => setFormData({ ...formData, showreelUrl: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-sm"
                  />
                </div>
              </div>

              {/* Up to 5 Free-Page Portfolio Photos */}
              <div className="pt-2 border-t border-gray-100 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase">
                      Portfolio Photos ({selectedPhotos.length} / 5)
                    </label>
                    <p className="text-[11px] text-gray-400">JPG, PNG or WebP · up to 10 MB each</p>
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    multiple
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={handlePhotosPicked}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={selectedPhotos.length >= 5}
                    onClick={() => photoInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 text-xs font-medium text-gray-800 disabled:opacity-50"
                  >
                    + Add photos
                  </button>
                </div>

                {photoError && <p className="text-xs text-red-600">{photoError}</p>}

                {selectedPhotos.length > 0 && (
                  <div className="grid grid-cols-5 gap-2 pt-1">
                    {selectedPhotos.map((p, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-100">
                        <img src={p.previewUrl} alt={`Portfolio ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveSelectedPhoto(idx)}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white text-[10px] flex items-center justify-center"
                          title="Remove photo"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full theme-btn-primary text-white font-semibold py-3 rounded-lg text-sm transition-all shadow-sm active:scale-[0.98] disabled:opacity-60"
                >
                  {isSubmitting ? 'Creating Page & Uploading...' : 'Publish My Free Portfolio Page (₹0)'}
                </button>
              </div>
            </form>
          </div>
        )}

      </div>
    </div>
  );
}
