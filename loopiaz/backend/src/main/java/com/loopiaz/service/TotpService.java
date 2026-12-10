package com.loopiaz.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;

/**
 * RFC 6238 TOTP generator and verifier for administrator MFA (6 digits, 30s time step, +-1 window skew).
 */
@Service
public class TotpService {

    private static final String BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private static final int SECRET_BYTES = 20;
    private static final int TIME_STEP_SECONDS = 30;
    private static final int CODE_DIGITS = 6;
    private static final String ENC_PREFIX = "enc:v1:";

    private final SecureRandom secureRandom = new SecureRandom();
    private final String issuer;
    private final SecretKeySpec aesKeySpec;

    @org.springframework.beans.factory.annotation.Autowired
    public TotpService(
            @Value("${loopiaz.auth.mfa-issuer:Loopiaz}") String issuer,
            @Value("${loopiaz.otp.hmac-secret:}") String encryptionSeed) {
        this.issuer = (issuer == null || issuer.isBlank()) ? "Loopiaz" : issuer.trim();
        this.aesKeySpec = deriveAesKey(encryptionSeed);
    }

    public TotpService(String issuer) {
        this(issuer, "");
    }

    private SecretKeySpec deriveAesKey(String seed) {
        try {
            byte[] keyBytes;
            if (seed != null && !seed.isBlank()) {
                keyBytes = MessageDigest.getInstance("SHA-256")
                        .digest(("loopiaz-mfa-key:" + seed.trim()).getBytes(StandardCharsets.UTF_8));
            } else {
                keyBytes = new byte[32];
                secureRandom.nextBytes(keyBytes);
            }
            return new SecretKeySpec(keyBytes, "AES");
        } catch (Exception ex) {
            throw new IllegalStateException("AES key derivation unavailable", ex);
        }
    }

    public String encryptSecret(String plaintextBase32) {
        if (plaintextBase32 == null || plaintextBase32.isBlank()) {
            return plaintextBase32;
        }
        if (plaintextBase32.startsWith(ENC_PREFIX)) {
            return plaintextBase32;
        }
        try {
            byte[] iv = new byte[12];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, aesKeySpec, new GCMParameterSpec(128, iv));
            byte[] encrypted = cipher.doFinal(plaintextBase32.getBytes(StandardCharsets.UTF_8));
            byte[] combined = new byte[iv.length + encrypted.length];
            System.arraycopy(iv, 0, combined, 0, iv.length);
            System.arraycopy(encrypted, 0, combined, iv.length, encrypted.length);
            return ENC_PREFIX + Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) {
            throw new IllegalStateException("MFA secret encryption failed", ex);
        }
    }

    public String decryptSecret(String storedSecret) {
        if (storedSecret == null || !storedSecret.startsWith(ENC_PREFIX)) {
            return storedSecret;
        }
        try {
            byte[] combined = Base64.getDecoder().decode(storedSecret.substring(ENC_PREFIX.length()));
            if (combined.length <= 12) return "";
            byte[] iv = new byte[12];
            byte[] ciphertext = new byte[combined.length - 12];
            System.arraycopy(combined, 0, iv, 0, 12);
            System.arraycopy(combined, 12, ciphertext, 0, ciphertext.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, aesKeySpec, new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            return "";
        }
    }

    public String generateSecret() {
        byte[] bytes = new byte[SECRET_BYTES];
        secureRandom.nextBytes(bytes);
        return encodeBase32(bytes);
    }

    public String buildOtpAuthUri(String accountEmail, String base32Secret) {
        String label = urlEncode(issuer + ":" + (accountEmail != null ? accountEmail : "admin"));
        String encIssuer = urlEncode(issuer);
        return "otpauth://totp/" + label + "?secret=" + base32Secret + "&issuer=" + encIssuer + "&digits=6&period=30";
    }

    public boolean verifyCode(String storedOrPlainSecret, String code) {
        String base32Secret = decryptSecret(storedOrPlainSecret);
        if (base32Secret == null || base32Secret.isBlank() || code == null) {
            return false;
        }
        String trimmed = code.trim();
        if (!trimmed.matches("^[0-9]{6}$")) {
            return false;
        }
        byte[] key = decodeBase32(base32Secret);
        if (key.length == 0) {
            return false;
        }
        long currentStep = Instant.now().getEpochSecond() / TIME_STEP_SECONDS;
        for (long offset = -1; offset <= 1; offset++) {
            String candidate = computeTotp(key, currentStep + offset);
            if (MessageDigest.isEqual(
                    candidate.getBytes(StandardCharsets.UTF_8),
                    trimmed.getBytes(StandardCharsets.UTF_8))) {
                return true;
            }
        }
        return false;
    }

    public String generateCurrentCode(String base32Secret) {
        byte[] key = decodeBase32(base32Secret);
        long currentStep = Instant.now().getEpochSecond() / TIME_STEP_SECONDS;
        return computeTotp(key, currentStep);
    }

    private String computeTotp(byte[] key, long timeStep) {
        try {
            byte[] msg = ByteBuffer.allocate(8).putLong(timeStep).array();
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            byte[] hash = mac.doFinal(msg);
            int offset = hash[hash.length - 1] & 0x0F;
            int binary = ((hash[offset] & 0x7F) << 24)
                    | ((hash[offset + 1] & 0xFF) << 16)
                    | ((hash[offset + 2] & 0xFF) << 8)
                    | (hash[offset + 3] & 0xFF);
            int otp = binary % (int) Math.pow(10, CODE_DIGITS);
            return String.format("%0" + CODE_DIGITS + "d", otp);
        } catch (Exception ex) {
            throw new IllegalStateException("TOTP calculation failed", ex);
        }
    }

    private static String encodeBase32(byte[] data) {
        StringBuilder out = new StringBuilder((data.length * 8 + 4) / 5);
        int buffer = 0;
        int bitsLeft = 0;
        for (byte b : data) {
            buffer = (buffer << 8) | (b & 0xFF);
            bitsLeft += 8;
            while (bitsLeft >= 5) {
                int idx = (buffer >> (bitsLeft - 5)) & 0x1F;
                bitsLeft -= 5;
                out.append(BASE32_ALPHABET.charAt(idx));
            }
        }
        if (bitsLeft > 0) {
            int idx = (buffer << (5 - bitsLeft)) & 0x1F;
            out.append(BASE32_ALPHABET.charAt(idx));
        }
        return out.toString();
    }

    private static byte[] decodeBase32(String input) {
        String clean = input.trim().replace("=", "").replace(" ", "").toUpperCase(Locale.ROOT);
        byte[] out = new byte[(clean.length() * 5) / 8];
        int buffer = 0;
        int bitsLeft = 0;
        int count = 0;
        for (int i = 0; i < clean.length(); i++) {
            int val = BASE32_ALPHABET.indexOf(clean.charAt(i));
            if (val < 0) continue;
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8) {
                out[count++] = (byte) ((buffer >> (bitsLeft - 8)) & 0xFF);
                bitsLeft -= 8;
            }
        }
        if (count == out.length) return out;
        byte[] trimmed = new byte[count];
        System.arraycopy(out, 0, trimmed, 0, count);
        return trimmed;
    }

    private static String urlEncode(String val) {
        return URLEncoder.encode(val, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
