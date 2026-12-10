import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api, resolveMediaUrl } from '../services/api';

const EMPTY_FILM = {
  title: '',
  alternateTitle: '',
  releaseYear: '2026',
  filmType: 'Feature Film',
  language: 'Tamil',
  director: '',
  cinematographer: '',
  editor: '',
  composer: '',
  synopsis: '',
  posterUrl: '',
  watchLink: '',
};

export default function FilmsPage({
  currentUser,
  onRequireAuth,
  initialOpenAddFilm = false,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState('All types');
  const [selectedLanguage, setSelectedLanguage] = useState('All languages');
  const [films, setFilms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addFilmModalOpen, setAddFilmModalOpen] = useState(initialOpenAddFilm);
  const [editingFilmId, setEditingFilmId] = useState(null);
  const [selectedFilm, setSelectedFilm] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const [newFilm, setNewFilm] = useState(EMPTY_FILM);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const posterInputRef = useRef(null);

  const loadFilms = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.getFilms();
      setFilms(Array.isArray(list) ? list : []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load films.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFilms();
  }, [loadFilms]);

  useEffect(() => {
    if (initialOpenAddFilm) {
      setEditingFilmId(null);
      setNewFilm(EMPTY_FILM);
      setAddFilmModalOpen(true);
    }
  }, [initialOpenAddFilm]);

  const openAddModal = () => {
    const launch = () => {
      setEditingFilmId(null);
      setNewFilm(EMPTY_FILM);
      setErrorMsg('');
      setAddFilmModalOpen(true);
    };
    if (onRequireAuth) {
      onRequireAuth('add_film', launch);
    } else {
      launch();
    }
  };

  const openEditModal = (film) => {
    setEditingFilmId(film.id);
    setNewFilm({
      title: film.title || '',
      alternateTitle: film.alternateTitle || '',
      releaseYear: film.releaseYear || film.year || '2026',
      filmType: film.filmType || 'Feature Film',
      language: film.language || 'Tamil',
      director: film.director || '',
      cinematographer: film.cinematographer || '',
      editor: film.editor || '',
      composer: film.composer || '',
      synopsis: film.synopsis || '',
      posterUrl: film.posterUrl || '',
      watchLink: film.watchLink || '',
    });
    setErrorMsg('');
    setSelectedFilm(null);
    setAddFilmModalOpen(true);
  };

  const handlePosterFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPoster(true);
    setErrorMsg('');
    try {
      const res = await api.uploadFilmPoster(file);
      if (res?.posterUrl) {
        setNewFilm((prev) => ({ ...prev, posterUrl: res.posterUrl }));
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to upload poster image.');
    } finally {
      setUploadingPoster(false);
    }
  };

  const filteredFilms = useMemo(() => {
    return films.filter((film) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchesTitle =
          (film.title && film.title.toLowerCase().includes(q)) ||
          (film.alternateTitle && film.alternateTitle.toLowerCase().includes(q)) ||
          (film.director && film.director.toLowerCase().includes(q)) ||
          (film.synopsis && film.synopsis.toLowerCase().includes(q));
        if (!matchesTitle) return false;
      }

      if (selectedType && selectedType !== 'All types') {
        if (film.filmType && film.filmType.toLowerCase() !== selectedType.toLowerCase()) {
          return false;
        }
      }

      if (selectedLanguage && selectedLanguage !== 'All languages') {
        if (film.language && film.language.toLowerCase() !== selectedLanguage.toLowerCase()) {
          return false;
        }
      }

      return true;
    });
  }, [films, searchTerm, selectedType, selectedLanguage]);

  const handleSaveFilm = async (e) => {
    e.preventDefault();
    if (!newFilm.title.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        ...newFilm,
        year: newFilm.releaseYear,
      };
      if (editingFilmId) {
        const res = await api.updateFilm(editingFilmId, payload);
        const updated = res.film || res;
        setFilms((prev) => prev.map((f) => (f.id === editingFilmId ? updated : f)));
        setNoticeMsg('Film updated and saved.');
      } else {
        const res = await api.createFilm(payload);
        const created = res.film || res;
        setFilms((prev) => [created, ...prev]);
        setNoticeMsg('Film published to directory.');
      }
      setAddFilmModalOpen(false);
      setEditingFilmId(null);
      setNewFilm(EMPTY_FILM);
      setTimeout(() => setNoticeMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to save film.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFilm = async (filmId) => {
    try {
      await api.deleteFilm(filmId);
      setFilms((prev) => prev.filter((f) => f.id !== filmId));
      setDeleteConfirmId(null);
      if (selectedFilm?.id === filmId) setSelectedFilm(null);
      setNoticeMsg('Film deleted.');
      setTimeout(() => setNoticeMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to delete film.');
      setDeleteConfirmId(null);
    }
  };

  return (
    <div className="w-full bg-white text-gray-900 selection:bg-[var(--secondary-color)] selection:text-[var(--on-secondary)] min-h-[calc(100vh-80px)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-20">

        <p className="text-[var(--primary-text)] font-bold text-xs sm:text-[13px] tracking-wider uppercase mb-2">
          FILMS
        </p>

        <h1 className="text-5xl sm:text-6xl lg:text-[64px] font-bold tracking-tight text-gray-950 mb-6 leading-tight">
          Made <span className="text-[var(--primary-text)]">together.</span>
        </h1>

        <div className="mb-8">
          <button
            onClick={openAddModal}
            className="theme-btn-primary text-white font-medium px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg text-sm sm:text-[14.5px] transition-all shadow-sm active:scale-[0.98]"
          >
            Add a film
          </button>
        </div>

        {noticeMsg && (
          <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium flex items-center justify-between">
            <span>{noticeMsg}</span>
            <button onClick={() => setNoticeMsg('')} className="text-xs font-bold">✕</button>
          </div>
        )}
        {errorMsg && !addFilmModalOpen && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium flex items-center justify-between">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg('')} className="text-xs font-bold">✕</button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 mb-6">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title or alternate title"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent bg-white shadow-xs"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          <div className="relative min-w-[140px] sm:min-w-[160px]">
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent appearance-none pr-9 cursor-pointer shadow-xs"
            >
              <option value="All types">All types</option>
              <option value="Feature Film">Feature Film</option>
              <option value="Short Film">Short Film</option>
              <option value="Documentary">Documentary</option>
              <option value="Web Series">Web Series</option>
              <option value="Music Video">Music Video</option>
              <option value="Commercial">Commercial</option>
            </select>
            <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
              ⌵
            </div>
          </div>

          <div className="relative min-w-[150px] sm:min-w-[170px]">
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent appearance-none pr-9 cursor-pointer shadow-xs"
            >
              <option value="All languages">All languages</option>
              <option value="Tamil">Tamil</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Malayalam">Malayalam</option>
              <option value="Kannada">Kannada</option>
              <option value="Telugu">Telugu</option>
              <option value="Bengali">Bengali</option>
              <option value="Marathi">Marathi</option>
              <option value="Spanish">Spanish</option>
              <option value="French">French</option>
            </select>
            <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 text-xs">
              ⌵
            </div>
          </div>
        </div>

        {loading ? (
          <div className="pt-4 pb-20 text-sm text-gray-500">Loading films...</div>
        ) : filteredFilms.length === 0 ? (
          <div className="pt-4 pb-20">
            <p className="text-sm sm:text-base text-gray-500 font-normal">
              No films have been published yet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pt-6">
            {filteredFilms.map((film) => {
              const isOwner = Boolean(currentUser && film.userId === currentUser.id);
              const yearVal = film.releaseYear || film.year || '2026';
              return (
                <div
                  key={film.id}
                  onClick={() => setSelectedFilm(film)}
                  className="group cursor-pointer bg-white rounded-2xl border border-gray-200/90 hover:border-gray-300 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  {film.posterUrl && (
                    <div className="w-full aspect-[16/9] bg-gray-100 overflow-hidden">
                      <img
                        src={resolveMediaUrl(film.posterUrl)}
                        alt={film.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  )}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[11px] font-bold text-[var(--primary-text)] bg-blue-50 border border-blue-100 uppercase px-2 py-0.5 rounded-md">
                          {film.filmType}
                        </span>
                        <span className="text-xs text-gray-400 font-mono">
                          {yearVal} · {film.language}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-gray-950 group-hover:text-[var(--primary-text)] transition-colors mb-1">
                        {film.title}
                      </h3>

                      {film.alternateTitle && (
                        <p className="text-xs text-gray-400 italic mb-2">
                          {film.alternateTitle}
                        </p>
                      )}

                      {film.synopsis && (
                        <p className="text-xs text-gray-600 line-clamp-3 leading-relaxed mb-4">
                          {film.synopsis}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="pt-3 border-t border-gray-100 space-y-1 text-xs text-gray-500">
                        {film.director && (
                          <p><span className="font-semibold text-gray-700">Director:</span> {film.director}</p>
                        )}
                        {film.cinematographer && (
                          <p><span className="font-semibold text-gray-700">Cinematography:</span> {film.cinematographer}</p>
                        )}
                        {film.composer && (
                          <p><span className="font-semibold text-gray-700">Music:</span> {film.composer}</p>
                        )}
                      </div>

                      {isOwner && (
                        <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-end gap-1.5 text-xs" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => openEditModal(film)}
                            title="Edit"
                            aria-label="Edit"
                            className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 hover:text-gray-950 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {deleteConfirmId === film.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteFilm(film.id)}
                                className="px-2 py-1 rounded bg-red-600 text-white font-medium"
                              >
                                Confirm delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(null)}
                                className="px-2 py-1 rounded border border-gray-200 text-gray-600"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(film.id)}
                              title="Delete"
                              aria-label="Delete"
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* MODAL: Add / Edit Film */}
      {addFilmModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-950">
                  {editingFilmId ? 'Edit Film' : 'Add a Film'}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Credit your collaborators and publish to Loopiaz</p>
              </div>
              <button
                onClick={() => setAddFilmModalOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveFilm} className="p-6 space-y-3.5 max-h-[75vh] overflow-y-auto">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Film Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Iruvar, Super Deluxe, Kaithi"
                  value={newFilm.title}
                  onChange={(e) => setNewFilm({ ...newFilm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Alternate / Regional Title</label>
                <input
                  type="text"
                  placeholder="e.g. இருவர் / The Duo"
                  value={newFilm.alternateTitle}
                  onChange={(e) => setNewFilm({ ...newFilm, alternateTitle: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Year</label>
                  <input
                    type="text"
                    value={newFilm.releaseYear}
                    onChange={(e) => setNewFilm({ ...newFilm, releaseYear: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Type</label>
                  <select
                    value={newFilm.filmType}
                    onChange={(e) => setNewFilm({ ...newFilm, filmType: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  >
                    <option value="Feature Film">Feature Film</option>
                    <option value="Short Film">Short Film</option>
                    <option value="Documentary">Documentary</option>
                    <option value="Web Series">Web Series</option>
                    <option value="Music Video">Music Video</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Language</label>
                  <select
                    value={newFilm.language}
                    onChange={(e) => setNewFilm({ ...newFilm, language: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  >
                    <option value="Tamil">Tamil</option>
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Malayalam">Malayalam</option>
                    <option value="Kannada">Kannada</option>
                    <option value="Telugu">Telugu</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Director</label>
                  <input
                    type="text"
                    placeholder="Director name"
                    value={newFilm.director}
                    onChange={(e) => setNewFilm({ ...newFilm, director: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Cinematographer</label>
                  <input
                    type="text"
                    placeholder="DOP name"
                    value={newFilm.cinematographer}
                    onChange={(e) => setNewFilm({ ...newFilm, cinematographer: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Editor</label>
                  <input
                    type="text"
                    placeholder="Editor name"
                    value={newFilm.editor}
                    onChange={(e) => setNewFilm({ ...newFilm, editor: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Composer</label>
                  <input
                    type="text"
                    placeholder="Composer name"
                    value={newFilm.composer}
                    onChange={(e) => setNewFilm({ ...newFilm, composer: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Poster Image (Upload or URL)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="https://... or upload poster"
                    value={newFilm.posterUrl}
                    onChange={(e) => setNewFilm({ ...newFilm, posterUrl: e.target.value })}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                  <input
                    ref={posterInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={handlePosterFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPoster}
                    onClick={() => posterInputRef.current?.click()}
                    className="px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs font-medium text-gray-800 hover:bg-gray-50 shrink-0"
                  >
                    {uploadingPoster ? 'Uploading...' : 'Upload'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Logline / Synopsis</label>
                <textarea
                  rows="3"
                  placeholder="A brief overview of the story, themes, or production..."
                  value={newFilm.synopsis}
                  onChange={(e) => setNewFilm({ ...newFilm, synopsis: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                ></textarea>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAddFilmModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-lg theme-btn-primary text-white text-sm font-medium shadow-sm disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : editingFilmId ? 'Update Film' : 'Publish Film'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL MODAL: Selected Film */}
      {selectedFilm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="text-[var(--primary-text)] font-bold text-xs uppercase">{selectedFilm.filmType}</span>
                <h3 className="text-xl font-bold text-gray-950 mt-0.5">{selectedFilm.title}</h3>
              </div>
              <button
                onClick={() => setSelectedFilm(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              {selectedFilm.posterUrl && (
                <img
                  src={resolveMediaUrl(selectedFilm.posterUrl)}
                  alt={selectedFilm.title}
                  className="w-full h-48 object-cover rounded-xl border border-gray-100"
                />
              )}
              <p className="text-xs text-gray-500 font-mono">
                {selectedFilm.releaseYear || selectedFilm.year} · {selectedFilm.language}
              </p>
              {selectedFilm.synopsis && (
                <p className="text-sm text-gray-700 leading-relaxed">{selectedFilm.synopsis}</p>
              )}
              <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-xs border border-gray-100">
                {selectedFilm.director && (
                  <p><span className="font-semibold text-gray-800">Director:</span> {selectedFilm.director}</p>
                )}
                {selectedFilm.cinematographer && (
                  <p><span className="font-semibold text-gray-800">Cinematography:</span> {selectedFilm.cinematographer}</p>
                )}
                {selectedFilm.editor && (
                  <p><span className="font-semibold text-gray-800">Editor:</span> {selectedFilm.editor}</p>
                )}
                {selectedFilm.composer && (
                  <p><span className="font-semibold text-gray-800">Music:</span> {selectedFilm.composer}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {currentUser && selectedFilm.userId === currentUser.id && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedFilm)}
                    className="flex-1 bg-[var(--primary-color)] text-white font-medium py-2.5 rounded-lg text-sm"
                  >
                    Edit Film
                  </button>
                )}
                <button
                  onClick={() => setSelectedFilm(null)}
                  className="flex-1 bg-gray-900 text-white font-medium py-2.5 rounded-lg text-sm"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
