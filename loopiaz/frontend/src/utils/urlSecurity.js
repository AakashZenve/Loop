/**
 * Validates user-supplied URLs so only safe http(s) or relative /uploads/ paths
 * can be rendered into href attributes (blocks javascript:, data:, vbscript: XSS vectors).
 */
export function toSafeHttpUrl(rawUrl, allowRelativeUploads = false) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return trimmed;
  }
  if (allowRelativeUploads && lower.startsWith('/uploads/')) {
    return trimmed;
  }
  return '';
}

const DIRECT_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

/**
 * Validates profile/gallery image URLs on the frontend.
 * Rejects Google Images search/redirect links and unsupported extensions with a clear message.
 */
export function validateImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.length > 1024) {
    return 'Photo URL must be 1024 characters or fewer.';
  }
  if (trimmed.startsWith('/uploads/')) {
    return '';
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return 'Photo URL must start with http://, https://, or be an uploaded photo.';
  }
  try {
    const parsed = new URL(trimmed);
    const host = (parsed.hostname || '').toLowerCase();
    const path = (parsed.pathname || '').toLowerCase();
    const isGoogleSearchOrRedirect =
      (host.includes('google.') &&
        (path.startsWith('/imgres') ||
          path.startsWith('/search') ||
          path.startsWith('/url') ||
          path.startsWith('/sorry'))) ||
      host === 'images.app.goo.gl' ||
      host === 'goo.gl' ||
      (host === 'drive.google.com' && path.includes('/file/')) ||
      host === 'photos.google.com';
    if (isGoogleSearchOrRedirect) {
      return 'Google Images search or sharing links are not direct image URLs. Please copy the direct image address (JPG, JPEG, PNG, or WebP).';
    }
    const lastSegment = path.split('/').pop() || '';
    const dotIdx = lastSegment.lastIndexOf('.');
    if (dotIdx >= 0) {
      const ext = lastSegment.slice(dotIdx + 1);
      if (!DIRECT_IMAGE_EXTENSIONS.has(ext)) {
        return 'Only JPG, JPEG, PNG, and WebP image formats are supported.';
      }
    }
    return '';
  } catch {
    return 'Please enter a valid image URL.';
  }
}
