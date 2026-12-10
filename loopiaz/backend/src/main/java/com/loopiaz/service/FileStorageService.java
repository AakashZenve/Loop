package com.loopiaz.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class FileStorageService {

    public static final long MAX_PHOTO_SIZE_BYTES = 10L * 1024L * 1024L; // 10 MB
    public static final long MAX_PORTFOLIO_SIZE_BYTES = 50L * 1024L * 1024L; // 50 MB

    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");
    private static final Set<String> ALLOWED_IMAGE_CONTENT_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp"
    );

    private static final Set<String> ALLOWED_PORTFOLIO_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "webp", "mp4", "webm", "mov", "pdf"
    );
    private static final Set<String> ALLOWED_PORTFOLIO_CONTENT_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp",
            "video/mp4", "video/webm", "video/quicktime",
            "application/pdf"
    );

    private static final Set<String> ALLOWED_SUPPORT_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "webp", "pdf", "txt"
    );
    private static final Set<String> ALLOWED_SUPPORT_CONTENT_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp",
            "application/pdf", "text/plain"
    );

    private static final String PROFILE_PHOTO_PREFIX = "/uploads/profile-photos/";
    private static final String GALLERY_PREFIX = "/uploads/gallery/";
    private static final String PORTFOLIO_PREFIX = "/uploads/portfolio/";
    private static final String FILMS_PREFIX = "/uploads/films/";

    private final Path uploadRoot;
    private final Path profilePhotosDir;
    private final Path galleryDir;
    private final Path portfolioDir;
    private final Path filmsDir;
    private final Path supportAttachmentsDir;

    public FileStorageService(String uploadDir) throws IOException {
        this(uploadDir, "");
    }

    @Autowired
    public FileStorageService(
            @Value("${loopiaz.upload.dir:uploads}") String uploadDir,
            @Value("${loopiaz.upload.private-dir:}") String privateUploadDir) throws IOException {
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
        this.profilePhotosDir = this.uploadRoot.resolve("profile-photos").normalize();
        this.galleryDir = this.uploadRoot.resolve("gallery").normalize();
        this.portfolioDir = this.uploadRoot.resolve("portfolio").normalize();
        this.filmsDir = this.uploadRoot.resolve("films").normalize();
        String resolvedPrivateBase = (privateUploadDir != null && !privateUploadDir.isBlank())
                ? privateUploadDir.trim()
                : (uploadDir + "-private");
        this.supportAttachmentsDir = Paths.get(resolvedPrivateBase)
                .toAbsolutePath().normalize().resolve("support-attachments").normalize();
        Files.createDirectories(this.profilePhotosDir);
        Files.createDirectories(this.galleryDir);
        Files.createDirectories(this.portfolioDir);
        Files.createDirectories(this.filmsDir);
        Files.createDirectories(this.supportAttachmentsDir);
    }

    public Path getUploadRoot() {
        return uploadRoot;
    }

    public String storeProfilePhoto(MultipartFile file, Long userId) throws IOException {
        return storeValidatedImage(file, userId, profilePhotosDir, PROFILE_PHOTO_PREFIX, "Profile photo");
    }

    public String storeGalleryPhoto(MultipartFile file, Long userId) throws IOException {
        return storeValidatedImage(file, userId, galleryDir, GALLERY_PREFIX, "Gallery photo");
    }

    public String storeFilmPoster(MultipartFile file, Long userId) throws IOException {
        return storeValidatedImage(file, userId, filmsDir, FILMS_PREFIX, "Film poster");
    }

    private String storeValidatedImage(
            MultipartFile file,
            Long userId,
            Path targetDir,
            String urlPrefix,
            String label) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Please select an image file to upload.");
        }
        if (file.getSize() > MAX_PHOTO_SIZE_BYTES) {
            throw new IllegalArgumentException(label + " must be 10 MB or smaller.");
        }

        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "";
        String extension = extractExtension(originalName);
        if (!ALLOWED_IMAGE_EXTENSIONS.contains(extension)) {
            throw new IllegalArgumentException(
                    "Unsupported file format. Only JPG, JPEG, PNG, and WebP images are allowed.");
        }

        String rawContentType = file.getContentType();
        String contentType = rawContentType != null ? rawContentType.toLowerCase(Locale.ROOT) : "";
        if (!contentType.isEmpty() && !ALLOWED_IMAGE_CONTENT_TYPES.contains(contentType)) {
            throw new IllegalArgumentException(
                    "Invalid image MIME type. Only JPG, JPEG, PNG, and WebP images are allowed.");
        }

        String detectedFormat = detectImageFormat(file);
        if (detectedFormat == null) {
            throw new IllegalArgumentException(
                    "Invalid or corrupted image file. Please upload a valid JPG, PNG, or WebP image.");
        }

        String safeFilename = "user_" + userId + "_" + UUID.randomUUID().toString().replace("-", "") + "."
                + detectedFormat;
        Path targetPath = targetDir.resolve(safeFilename).normalize();
        if (!targetPath.startsWith(targetDir)) {
            throw new IllegalArgumentException("Invalid target file path.");
        }

        try (InputStream inputStream = file.getInputStream()) {
            Files.copy(inputStream, targetPath, StandardCopyOption.REPLACE_EXISTING);
        }

        return urlPrefix + safeFilename;
    }

    public record StoredPortfolioFile(
            String fileUrl,
            String mediaType,
            String originalFilename,
            String mimeType,
            long fileSize
    ) {}

    public StoredPortfolioFile storePortfolioWork(MultipartFile file, Long userId) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Please select a file to upload.");
        }
        if (file.getSize() > MAX_PORTFOLIO_SIZE_BYTES) {
            throw new IllegalArgumentException("Portfolio file must be 50 MB or smaller.");
        }

        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "work";
        String extension = extractExtension(originalName);
        if (!ALLOWED_PORTFOLIO_EXTENSIONS.contains(extension)) {
            throw new IllegalArgumentException(
                    "Unsupported file format. Allowed formats: JPG, JPEG, PNG, WebP, MP4, WebM, MOV, and PDF.");
        }

        String rawContentType = file.getContentType();
        String contentType = rawContentType != null ? rawContentType.toLowerCase(Locale.ROOT) : "";
        if (!contentType.isEmpty() && !ALLOWED_PORTFOLIO_CONTENT_TYPES.contains(contentType)) {
            throw new IllegalArgumentException(
                    "Invalid file MIME type. Allowed types: Images (JPG/PNG/WebP), Video (MP4/WebM/MOV), and PDF.");
        }

        String detectedExt;
        String mediaType;
        String imageExt = detectImageFormat(file);
        if (imageExt != null && ALLOWED_IMAGE_EXTENSIONS.contains(extension)) {
            detectedExt = imageExt;
            mediaType = "IMAGE";
        } else if ("pdf".equals(extension) && isPdfHeader(file)) {
            detectedExt = "pdf";
            mediaType = "DOCUMENT";
        } else if (("mp4".equals(extension) || "mov".equals(extension)) && isMp4OrMovHeader(file)) {
            detectedExt = extension;
            mediaType = "VIDEO";
        } else if ("webm".equals(extension) && isWebmHeader(file)) {
            detectedExt = "webm";
            mediaType = "VIDEO";
        } else {
            throw new IllegalArgumentException(
                    "File content does not match its extension or is corrupted. Please upload a valid image, MP4/WebM/MOV video, or PDF.");
        }

        String safeFilename = "work_" + userId + "_" + UUID.randomUUID().toString().replace("-", "") + "."
                + detectedExt;
        Path targetPath = portfolioDir.resolve(safeFilename).normalize();
        if (!targetPath.startsWith(portfolioDir)) {
            throw new IllegalArgumentException("Invalid target file path.");
        }

        try (InputStream inputStream = file.getInputStream()) {
            Files.copy(inputStream, targetPath, StandardCopyOption.REPLACE_EXISTING);
        }

        String resolvedMime = !contentType.isEmpty() ? contentType : switch (mediaType) {
            case "IMAGE" -> "image/" + ("jpg".equals(detectedExt) ? "jpeg" : detectedExt);
            case "DOCUMENT" -> "application/pdf";
            default -> "video/" + ("mov".equals(detectedExt) ? "quicktime" : detectedExt);
        };

        return new StoredPortfolioFile(
                PORTFOLIO_PREFIX + safeFilename,
                mediaType,
                originalName,
                resolvedMime,
                file.getSize()
        );
    }

    public record StoredSupportAttachment(
            String storageReference,
            String originalFilename,
            String mimeType,
            long fileSize
    ) {}

    public StoredSupportAttachment storeSupportAttachment(MultipartFile file, String ticketId) throws IOException {
        if (file == null || file.isEmpty()) {
            return null;
        }
        if (file.getSize() > MAX_PHOTO_SIZE_BYTES) {
            throw new IllegalArgumentException("Support attachment must be 10 MB or smaller.");
        }

        String rawName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "attachment";
        String cleanOriginalName = Paths.get(rawName).getFileName().toString()
                .replaceAll("[\\r\\n\\u0000/\\\\]", "_");
        if (cleanOriginalName.length() > 160) {
            cleanOriginalName = cleanOriginalName.substring(0, 160);
        }

        String extension = extractExtension(cleanOriginalName);
        if (!ALLOWED_SUPPORT_EXTENSIONS.contains(extension)) {
            throw new IllegalArgumentException(
                    "Unsupported attachment format. Allowed formats: JPG, JPEG, PNG, WebP, PDF, and TXT.");
        }

        String rawContentType = file.getContentType();
        String contentType = rawContentType != null ? rawContentType.toLowerCase(Locale.ROOT).split(";")[0].trim() : "";
        if (!contentType.isEmpty() && !ALLOWED_SUPPORT_CONTENT_TYPES.contains(contentType)) {
            throw new IllegalArgumentException(
                    "Invalid attachment MIME type. Allowed types: JPG, PNG, WebP, PDF, and TXT.");
        }

        String detectedExt;
        String resolvedMime;
        String imageExt = detectImageFormat(file);
        if (imageExt != null && ALLOWED_IMAGE_EXTENSIONS.contains(extension)) {
            detectedExt = imageExt;
            resolvedMime = "image/" + ("jpg".equals(imageExt) ? "jpeg" : imageExt);
        } else if ("pdf".equals(extension) && isPdfHeader(file)) {
            detectedExt = "pdf";
            resolvedMime = "application/pdf";
        } else if ("txt".equals(extension) && isSafePlainText(file)) {
            detectedExt = "txt";
            resolvedMime = "text/plain";
        } else {
            throw new IllegalArgumentException(
                    "Attachment content does not match its extension or contains unsafe data.");
        }

        String safeTicketPrefix = (ticketId != null ? ticketId : "TKT").replaceAll("[^A-Za-z0-9_-]", "");
        String safeFilename = safeTicketPrefix + "_" + UUID.randomUUID().toString().replace("-", "") + "." + detectedExt;
        Path targetPath = supportAttachmentsDir.resolve(safeFilename).normalize();
        if (!targetPath.startsWith(supportAttachmentsDir)) {
            throw new IllegalArgumentException("Invalid attachment target path.");
        }

        try (InputStream inputStream = file.getInputStream()) {
            Files.copy(inputStream, targetPath, StandardCopyOption.REPLACE_EXISTING);
        }

        return new StoredSupportAttachment(safeFilename, cleanOriginalName, resolvedMime, file.getSize());
    }

    public Path resolveSupportAttachmentPath(String storageReference) {
        if (storageReference == null || storageReference.isBlank()
                || storageReference.contains("..")
                || storageReference.contains("/")
                || storageReference.contains("\\")) {
            return null;
        }
        Path candidate = supportAttachmentsDir.resolve(storageReference.trim()).normalize();
        if (!candidate.startsWith(supportAttachmentsDir) || !Files.exists(candidate) || !Files.isRegularFile(candidate)) {
            return null;
        }
        return candidate;
    }

    private boolean isSafePlainText(MultipartFile file) throws IOException {
        byte[] sample = readHeader(file, 4096);
        for (byte b : sample) {
            if (b == 0) {
                return false;
            }
        }
        return true;
    }

    public void deleteLocalProfilePhoto(String photoUrl) {
        deleteLocalFile(photoUrl);
    }

    public void deleteSupportAttachment(String storageReference) {
        Path path = resolveSupportAttachmentPath(storageReference);
        if (path != null) {
            try {
                Files.deleteIfExists(path);
            } catch (IOException ignored) {
            }
        }
    }

    public void deleteLocalFile(String fileUrl) {
        if (fileUrl == null || !fileUrl.startsWith("/uploads/")) {
            return;
        }
        String relative = fileUrl.substring("/uploads/".length()).trim();
        if (relative.isEmpty() || relative.contains("..") || relative.contains("\\")) {
            return;
        }
        try {
            Path target = uploadRoot.resolve(relative).normalize();
            if (target.startsWith(uploadRoot)) {
                Files.deleteIfExists(target);
            }
        } catch (IOException ignored) {
        }
    }

    private String extractExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) {
            return "";
        }
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT).trim();
    }

    private String detectImageFormat(MultipartFile file) throws IOException {
        byte[] header = readHeader(file, 12);
        if (header.length < 4) {
            return null;
        }
        // JPEG: FF D8 FF
        if ((header[0] & 0xFF) == 0xFF && (header[1] & 0xFF) == 0xD8 && (header[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (header.length >= 8
                && (header[0] & 0xFF) == 0x89
                && header[1] == 0x50
                && header[2] == 0x4E
                && header[3] == 0x47
                && header[4] == 0x0D
                && header[5] == 0x0A
                && header[6] == 0x1A
                && header[7] == 0x0A) {
            return "png";
        }
        // WebP: RIFF....WEBP
        if (header.length >= 12
                && header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F'
                && header[8] == 'W' && header[9] == 'E' && header[10] == 'B' && header[11] == 'P') {
            return "webp";
        }
        return null;
    }

    private boolean isPdfHeader(MultipartFile file) throws IOException {
        byte[] header = readHeader(file, 5);
        return header.length >= 4
                && header[0] == '%'
                && header[1] == 'P'
                && header[2] == 'D'
                && header[3] == 'F';
    }

    private boolean isMp4OrMovHeader(MultipartFile file) throws IOException {
        byte[] header = readHeader(file, 12);
        return header.length >= 8
                && header[4] == 'f'
                && header[5] == 't'
                && header[6] == 'y'
                && header[7] == 'p';
    }

    private boolean isWebmHeader(MultipartFile file) throws IOException {
        byte[] header = readHeader(file, 4);
        return header.length >= 4
                && (header[0] & 0xFF) == 0x1A
                && (header[1] & 0xFF) == 0x45
                && (header[2] & 0xFF) == 0xDF
                && (header[3] & 0xFF) == 0xA3;
    }

    private byte[] readHeader(MultipartFile file, int maxBytes) throws IOException {
        byte[] buffer = new byte[maxBytes];
        try (InputStream in = file.getInputStream()) {
            int read = in.read(buffer);
            if (read <= 0) return new byte[0];
            if (read < maxBytes) {
                byte[] trimmed = new byte[read];
                System.arraycopy(buffer, 0, trimmed, 0, read);
                return trimmed;
            }
            return buffer;
        }
    }

    public record StoredImageResult(String url, String mimeType, long fileSize, String originalFilename) {}

    public StoredImageResult storeProfilePhotoFromUrl(String rawUrl, Long userId) throws IOException {
        return storeImageFromUrl(rawUrl, userId, profilePhotosDir, PROFILE_PHOTO_PREFIX, "Profile photo");
    }

    public StoredImageResult storeGalleryPhotoFromUrl(String rawUrl, Long userId) throws IOException {
        return storeImageFromUrl(rawUrl, userId, galleryDir, GALLERY_PREFIX, "Gallery photo");
    }

    private StoredImageResult storeImageFromUrl(
            String rawUrl,
            Long userId,
            Path targetDir,
            String urlPrefix,
            String label) throws IOException {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw new IllegalArgumentException("Please enter an image URL.");
        }
        String trimmed = rawUrl.trim();
        if (trimmed.length() > 1024) {
            throw new IllegalArgumentException("Image URL is too long.");
        }

        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Please enter a valid image URL.");
        }

        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
        if (!"https".equals(scheme) && !"http".equals(scheme)) {
            throw new IllegalArgumentException("Only HTTPS and HTTP image URLs are supported.");
        }
        if (uri.getUserInfo() != null && !uri.getUserInfo().isBlank()) {
            throw new IllegalArgumentException("Image URLs with embedded credentials are not allowed.");
        }

        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(8))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();

        URI currentUri = uri;
        HttpResponse<InputStream> response = null;
        for (int redirectCount = 0; redirectCount <= 3; redirectCount++) {
            validatePublicHost(currentUri);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(currentUri)
                    .timeout(Duration.ofSeconds(12))
                    .header("User-Agent", "LoopiazImageFetcher/1.0")
                    .header("Accept", "image/webp,image/png,image/jpeg,image/*;q=0.8")
                    .GET()
                    .build();
            try {
                response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new IOException("Image download was interrupted.", ex);
            }

            int status = response.statusCode();
            if (status >= 300 && status < 400) {
                try (InputStream ignored = response.body()) {
                    // close redirect body
                }
                String location = response.headers().firstValue("Location").orElse("");
                if (location.isBlank()) {
                    throw new IllegalArgumentException("Image URL redirected without a target location.");
                }
                currentUri = currentUri.resolve(location);
                String nextScheme = currentUri.getScheme() != null ? currentUri.getScheme().toLowerCase(Locale.ROOT) : "";
                if (!"https".equals(nextScheme) && !"http".equals(nextScheme)) {
                    throw new IllegalArgumentException("Unsafe redirect protocol in image URL.");
                }
                continue;
            }
            break;
        }

        if (response == null) {
            throw new IllegalArgumentException("Could not fetch image from the provided URL.");
        }

        try (InputStream bodyStream = response.body()) {
            if (response.statusCode() != 200) {
                throw new IllegalArgumentException("Image URL returned HTTP " + response.statusCode() + ".");
            }

            String contentTypeHeader = response.headers().firstValue("Content-Type")
                    .orElse("")
                    .toLowerCase(Locale.ROOT);
            if (!contentTypeHeader.isBlank()) {
                String baseType = contentTypeHeader.split(";")[0].trim();
                if (!baseType.startsWith("image/") && !"application/octet-stream".equals(baseType)) {
                    throw new IllegalArgumentException("URL did not return an image (Content-Type: " + baseType + ").");
                }
            }

            byte[] imageBytes = readBoundedBytes(bodyStream, MAX_PHOTO_SIZE_BYTES, label);
            DetectedImageType detected = detectImageTypeFromBytes(imageBytes);
            if (detected == null) {
                throw new IllegalArgumentException("URL did not return a valid JPG, PNG, or WebP image.");
            }

            // Verify image can be decoded (for JPG/PNG; ImageIO may not have WebP plugin on all JVMs)
            if (!"webp".equals(detected.extension())) {
                BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(imageBytes));
                if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) {
                    throw new IllegalArgumentException("The image at the provided URL appears to be corrupted.");
                }
                if (decoded.getWidth() > 8000 || decoded.getHeight() > 8000) {
                    throw new IllegalArgumentException("Image dimensions exceed maximum allowed size (8000x8000).");
                }
            }

            String filename = "user-" + userId + "-" + UUID.randomUUID() + "." + detected.extension();
            Path targetPath = targetDir.resolve(filename).normalize();
            if (!targetPath.startsWith(targetDir)) {
                throw new SecurityException("Invalid storage path.");
            }
            Files.write(targetPath, imageBytes);

            String pathSegment = currentUri.getPath() != null ? currentUri.getPath() : "";
            String originalName = pathSegment.contains("/")
                    ? pathSegment.substring(pathSegment.lastIndexOf('/') + 1)
                    : filename;
            if (originalName.isBlank()) {
                originalName = filename;
            }

            return new StoredImageResult(urlPrefix + filename, detected.mimeType(), imageBytes.length, originalName);
        }
    }

    private void validatePublicHost(URI uri) {
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new IllegalArgumentException("Image URL must include a valid hostname.");
        }
        String lowerHost = host.toLowerCase(Locale.ROOT);
        if ("localhost".equals(lowerHost) || lowerHost.endsWith(".local") || lowerHost.endsWith(".internal")) {
            throw new IllegalArgumentException("Local or internal image URLs are not allowed.");
        }
        try {
            InetAddress[] addresses = InetAddress.getAllByName(host);
            if (addresses.length == 0) {
                throw new IllegalArgumentException("Could not resolve image host.");
            }
            for (InetAddress addr : addresses) {
                if (addr.isAnyLocalAddress()
                        || addr.isLoopbackAddress()
                        || addr.isLinkLocalAddress()
                        || addr.isSiteLocalAddress()
                        || addr.isMulticastAddress()) {
                    throw new IllegalArgumentException("Private or local network image URLs are not allowed.");
                }
                byte[] raw = addr.getAddress();
                if (raw.length == 4) {
                    int b0 = raw[0] & 0xFF;
                    int b1 = raw[1] & 0xFF;
                    // 100.64.0.0/10 (CGNAT) or 169.254.0.0/16 (link-local/metadata) or 0.0.0.0/8
                    if (b0 == 0 || (b0 == 100 && b1 >= 64 && b1 <= 127) || (b0 == 169 && b1 == 254)) {
                        throw new IllegalArgumentException("Private or reserved IP image URLs are not allowed.");
                    }
                }
            }
        } catch (IOException ex) {
            throw new IllegalArgumentException("Could not resolve image URL host.");
        }
    }

    private byte[] readBoundedBytes(InputStream in, long maxBytes, String label) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        long total = 0;
        int read;
        while ((read = in.read(buffer)) != -1) {
            total += read;
            if (total > maxBytes) {
                throw new IllegalArgumentException(label + " must be 10 MB or smaller.");
            }
            out.write(buffer, 0, read);
        }
        if (total == 0) {
            throw new IllegalArgumentException("Image URL returned an empty response.");
        }
        return out.toByteArray();
    }

    private record DetectedImageType(String extension, String mimeType) {}

    private DetectedImageType detectImageTypeFromBytes(byte[] data) {
        if (data.length >= 3
                && (data[0] & 0xFF) == 0xFF
                && (data[1] & 0xFF) == 0xD8
                && (data[2] & 0xFF) == 0xFF) {
            return new DetectedImageType("jpg", "image/jpeg");
        }
        if (data.length >= 8
                && (data[0] & 0xFF) == 0x89
                && data[1] == 0x50
                && data[2] == 0x4E
                && data[3] == 0x47
                && data[4] == 0x0D
                && data[5] == 0x0A
                && data[6] == 0x1A
                && data[7] == 0x0A) {
            return new DetectedImageType("png", "image/png");
        }
        if (data.length >= 12
                && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F'
                && data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P') {
            return new DetectedImageType("webp", "image/webp");
        }
        return null;
    }
}
