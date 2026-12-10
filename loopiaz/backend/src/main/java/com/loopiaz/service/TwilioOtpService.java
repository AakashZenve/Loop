package com.loopiaz.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

/**
 * Hardened Mobile OTP service using Twilio Verify v2 or Programmable SMS:
 * - CSPRNG 6-digit OTP generation
 * - Keyed HMAC-SHA256 storage bound to phone + purpose (never plaintext)
 * - Never exposes OTP values in logs or API responses
 * - Atomic max-attempt enforcement, temporary lockout, resend cooldown,
 * and per-IP / per-phone / per-device SMS pumping protection.
 */
@Service
public class TwilioOtpService {

    private static final Logger log = LoggerFactory.getLogger(TwilioOtpService.class);
    private static final Pattern E164_PATTERN = Pattern.compile("^\\+[1-9][0-9]{6,14}$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern OTP_PATTERN = Pattern.compile("^[0-9]{6,8}$");

    private static final String REDIS_OTP_PREFIX = "loopiaz:otp:code:";
    private static final String REDIS_EMAIL_RESET_TARGET_PREFIX = "loopiaz:otp:email_reset_target:";
    private static final String REDIS_COOLDOWN_PREFIX = "loopiaz:otp:cooldown:";
    private static final String REDIS_BLOCK_PREFIX = "loopiaz:otp:block:";
    private static final String REDIS_IP_HOURLY_PREFIX = "loopiaz:otp:ip:";
    private static final String REDIS_PHONE_DAILY_PREFIX = "loopiaz:otp:phone_day:";
    private static final String REDIS_DEVICE_HOURLY_PREFIX = "loopiaz:otp:dev:";
    private static final int MAX_LOCAL_ENTRIES = 50_000;

    private static final DefaultRedisScript<Long> ATOMIC_INCR_EXPIRE_SCRIPT = new DefaultRedisScript<>(
            "local c = redis.call('INCR', KEYS[1])\n" +
                    "if c == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1])) end\n" +
                    "return c",
            Long.class);

    private final SecureRandom secureRandom = new SecureRandom();
    private final TwilioHttpTransport twilioHttpTransport;
    private final ObjectMapper objectMapper;
    private final StringRedisTemplate redisTemplate;
    private final SecurityMonitorService securityMonitorService;

    private final String mode;
    private final String accountSid;
    private final String authToken;
    private final String fromNumber;
    private final String verifyServiceSid;
    private final String defaultCountryCode;
    private final long otpTtlSeconds;
    private final long cooldownSeconds;
    private final int maxAttempts;
    private final int perIpHourlyLimit;
    private final int perPhoneDailyLimit;
    private final long lockoutMinutes;
    private final byte[] hmacKeyBytes;

    private final Map<String, LocalOtpEntry> localOtpStore = new ConcurrentHashMap<>();
    private final Map<String, LocalResetTarget> localResetTargetStore = new ConcurrentHashMap<>();
    private final Map<String, Long> localCooldownStore = new ConcurrentHashMap<>();
    private final Map<String, Long> localBlockStore = new ConcurrentHashMap<>();
    private final Map<String, LocalWindowCounter> localQuotaStore = new ConcurrentHashMap<>();

    public TwilioOtpService(
            TwilioHttpTransport twilioHttpTransport,
            ObjectMapper objectMapper,
            Environment environment,
            @Value("${loopiaz.twilio.mode:auto}") String mode,
            @Value("${loopiaz.twilio.account-sid:}") String accountSid,
            @Value("${loopiaz.twilio.auth-token:}") String authToken,
            @Value("${loopiaz.twilio.from-number:}") String fromNumber,
            @Value("${loopiaz.twilio.verify-service-sid:}") String verifyServiceSid,
            @Value("${loopiaz.twilio.default-country-code:+91}") String defaultCountryCode,
            @Value("${loopiaz.twilio.otp-ttl-seconds:300}") long otpTtlSeconds,
            @Value("${loopiaz.twilio.otp-cooldown-seconds:30}") long cooldownSeconds,
            @Value("${loopiaz.twilio.otp-max-attempts:5}") int maxAttempts,
            @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this(
                twilioHttpTransport, objectMapper, environment,
                mode, accountSid, authToken, fromNumber, verifyServiceSid, defaultCountryCode,
                otpTtlSeconds, cooldownSeconds, maxAttempts,
                "", 15, 10, 15,
                redisTemplate, null);
    }

    @Autowired
    public TwilioOtpService(
            TwilioHttpTransport twilioHttpTransport,
            ObjectMapper objectMapper,
            Environment environment,
            @Value("${loopiaz.twilio.mode:auto}") String mode,
            @Value("${loopiaz.twilio.account-sid:}") String accountSid,
            @Value("${loopiaz.twilio.auth-token:}") String authToken,
            @Value("${loopiaz.twilio.from-number:}") String fromNumber,
            @Value("${loopiaz.twilio.verify-service-sid:}") String verifyServiceSid,
            @Value("${loopiaz.twilio.default-country-code:+91}") String defaultCountryCode,
            @Value("${loopiaz.twilio.otp-ttl-seconds:300}") long otpTtlSeconds,
            @Value("${loopiaz.twilio.otp-cooldown-seconds:30}") long cooldownSeconds,
            @Value("${loopiaz.twilio.otp-max-attempts:5}") int maxAttempts,
            @Value("${loopiaz.otp.hmac-secret:}") String hmacSecret,
            @Value("${loopiaz.otp.per-ip-hourly-limit:15}") int perIpHourlyLimit,
            @Value("${loopiaz.otp.per-phone-daily-limit:10}") int perPhoneDailyLimit,
            @Value("${loopiaz.otp.lockout-minutes:15}") long lockoutMinutes,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) SecurityMonitorService securityMonitorService) {
        this.twilioHttpTransport = twilioHttpTransport;
        this.objectMapper = objectMapper;
        this.mode = mode != null ? mode.trim().toLowerCase(Locale.ROOT) : "auto";
        this.accountSid = trimSafe(accountSid);
        this.authToken = trimSafe(authToken);
        this.fromNumber = trimSafe(fromNumber);
        this.verifyServiceSid = trimSafe(verifyServiceSid);
        this.defaultCountryCode = normalizeCountryCode(defaultCountryCode);
        this.otpTtlSeconds = Math.max(60L, Math.min(600L, otpTtlSeconds));
        this.cooldownSeconds = Math.max(30L, cooldownSeconds);
        this.maxAttempts = Math.max(1, Math.min(5, maxAttempts));
        this.perIpHourlyLimit = Math.max(1, perIpHourlyLimit);
        this.perPhoneDailyLimit = Math.max(1, perPhoneDailyLimit);
        this.lockoutMinutes = Math.max(1L, lockoutMinutes);
        this.redisTemplate = redisTemplate;
        this.securityMonitorService = securityMonitorService;

        boolean isProd = environment != null && Arrays.asList(environment.getActiveProfiles()).contains("prod");
        String trimmedSecret = trimSafe(hmacSecret);
        if (trimmedSecret.isEmpty()) {
            if (isProd) {
                throw new IllegalStateException("OTP_HMAC_SECRET must be configured in production.");
            }
            byte[] ephemeral = new byte[32];
            secureRandom.nextBytes(ephemeral);
            this.hmacKeyBytes = ephemeral;
        } else {
            this.hmacKeyBytes = trimmedSecret.getBytes(StandardCharsets.UTF_8);
        }
    }

    public String getEffectiveDeliveryMode() {
        boolean hasAccountCreds = !accountSid.isEmpty() && !authToken.isEmpty();
        if ("verify".equals(mode)) {
            return (hasAccountCreds && !verifyServiceSid.isEmpty()) ? "verify" : "unconfigured";
        }
        if ("sms".equals(mode)) {
            return (hasAccountCreds && !fromNumber.isEmpty()) ? "sms" : "unconfigured";
        }
        if (hasAccountCreds && !verifyServiceSid.isEmpty()) {
            return "verify";
        }
        if (hasAccountCreds && !fromNumber.isEmpty()) {
            return "sms";
        }
        return "unconfigured";
    }

    public boolean isTwilioConfigured() {
        String effective = getEffectiveDeliveryMode();
        return "verify".equals(effective) || "sms".equals(effective);
    }

    public String getDefaultCountryCode() {
        return defaultCountryCode;
    }

    public long getCooldownSeconds() {
        return cooldownSeconds;
    }

    public String normalizePhoneNumber(String rawPhone, String countryCodeOverride) {
        String cleaned = rawPhone == null ? "" : rawPhone.replaceAll("[\\s\\-()]", "").trim();
        if (cleaned.isEmpty()) {
            throw new IllegalArgumentException("Mobile number is required.");
        }
        if (cleaned.startsWith("00")) {
            cleaned = "+" + cleaned.substring(2);
        }

        if (!cleaned.startsWith("+")) {
            String digitsOnly = cleaned.replaceAll("[^0-9]", "");
            if (digitsOnly.length() == 11 && digitsOnly.startsWith("0")) {
                digitsOnly = digitsOnly.substring(1);
            }
            String cc = normalizeCountryCode(
                    countryCodeOverride != null && !countryCodeOverride.isBlank() ? countryCodeOverride
                            : defaultCountryCode);
            cleaned = cc + digitsOnly;
        } else {
            cleaned = "+" + cleaned.substring(1).replaceAll("[^0-9]", "");
        }

        if (!E164_PATTERN.matcher(cleaned).matches()) {
            throw new IllegalArgumentException(
                    "Please enter a valid mobile number with country code (e.g. +919876543210).");
        }
        return cleaned;
    }

    public String maskPhone(String e164Phone) {
        if (e164Phone == null || e164Phone.length() < 6) {
            return "******";
        }
        int visibleTail = Math.min(4, e164Phone.length() - 2);
        String prefix = e164Phone.substring(0, Math.min(4, e164Phone.length() - visibleTail));
        String suffix = e164Phone.substring(e164Phone.length() - visibleTail);
        return prefix + "****" + suffix;
    }

    public String normalizeEmail(String rawEmail) {
        String cleaned = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
        if (cleaned.isEmpty() || !EMAIL_PATTERN.matcher(cleaned).matches()) {
            throw new IllegalArgumentException("Please enter a valid registered email address.");
        }
        return cleaned;
    }

    public String maskEmail(String email) {
        return SecurityMonitorService.maskEmail(email);
    }

    private String maskIdentifier(String identifier) {
        if (identifier != null && identifier.startsWith("email:")) {
            return maskEmail(identifier.substring("email:".length()));
        }
        return maskPhone(identifier);
    }

    public void recordUnregisteredEmailResetAttempt(String rawEmail, String clientIp, String deviceSignal) {
        String normalizedEmail = normalizeEmail(rawEmail);
        String emailKey = "email:" + normalizedEmail;
        String maskedEmail = maskEmail(normalizedEmail);

        if (isTemporarilyBlocked(emailKey)) {
            recordSecurity("OTP_LOCKOUT", "WARN", clientIp, maskedEmail,
                    "Blocked email OTP request while temporary lockout active");
            throw new OtpRateLimitException("Too many failed attempts. Please wait " + lockoutMinutes
                    + " minutes before requesting a new OTP.");
        }
        if (isCooldownActive(emailKey)) {
            recordSecurity("OTP_RATE_LIMITED", "INFO", clientIp, maskedEmail, "Email OTP resend cooldown active");
            throw new OtpRateLimitException("Please wait " + cooldownSeconds + " seconds before requesting a new OTP.");
        }
        enforceAntiAbuseQuotas(emailKey, maskedEmail, clientIp, deviceSignal);
        markCooldown(emailKey);
    }

    public SendOtpResult sendEmailPasswordResetOtp(
            String rawEmail,
            String linkedPhone,
            String clientIp,
            String deviceSignal) {
        String normalizedEmail = normalizeEmail(rawEmail);
        String emailKey = "email:" + normalizedEmail;
        String maskedEmail = maskEmail(normalizedEmail);

        if (isTemporarilyBlocked(emailKey)) {
            recordSecurity("OTP_LOCKOUT", "WARN", clientIp, maskedEmail,
                    "Blocked email OTP request while temporary lockout active");
            throw new OtpRateLimitException("Too many failed attempts. Please wait " + lockoutMinutes
                    + " minutes before requesting a new OTP.");
        }
        if (isCooldownActive(emailKey)) {
            recordSecurity("OTP_RATE_LIMITED", "INFO", clientIp, maskedEmail, "Email OTP resend cooldown active");
            throw new OtpRateLimitException("Please wait " + cooldownSeconds + " seconds before requesting a new OTP.");
        }
        enforceAntiAbuseQuotas(emailKey, maskedEmail, clientIp, deviceSignal);

        String effectiveMode = getEffectiveDeliveryMode();
        if ("unconfigured".equals(effectiveMode)) {
            throw new IllegalStateException(
                    "Twilio OTP delivery is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID or TWILIO_FROM_NUMBER.");
        }

        if ("verify".equals(effectiveMode)) {
            String url = "https://verify.twilio.com/v2/Services/" + verifyServiceSid + "/Verifications";
            try {
                TwilioHttpTransport.TwilioApiResponse res = twilioHttpTransport.postForm(
                        url,
                        accountSid,
                        authToken,
                        Map.of("To", normalizedEmail, "Channel", "email"));
                if (res.isSuccess()) {
                    storeEmailResetTarget(normalizedEmail, normalizedEmail);
                    markCooldown(emailKey);
                    recordSecurity("OTP_SENT", "INFO", clientIp, maskedEmail,
                            "Password reset OTP dispatched via Twilio Verify Email");
                    return new SendOtpResult("verify_email", otpTtlSeconds);
                }

                // Fallback to Twilio Verify SMS or WhatsApp on the user's registered phone if email channel is not linked in Twilio Verify
                if (linkedPhone != null && !linkedPhone.isBlank()) {
                    try {
                        String normalizedPhone = normalizePhoneNumber(linkedPhone, null);
                        for (String fallbackChannel : List.of("sms", "whatsapp")) {
                            TwilioHttpTransport.TwilioApiResponse phoneRes = twilioHttpTransport.postForm(
                                    url,
                                    accountSid,
                                    authToken,
                                    Map.of("To", normalizedPhone, "Channel", fallbackChannel));
                            if (phoneRes.isSuccess()) {
                                storeEmailResetTarget(normalizedEmail, normalizedPhone);
                                markCooldown(emailKey);
                                recordSecurity("OTP_SENT", "INFO", clientIp, maskedEmail,
                                        "Password reset OTP dispatched via Twilio Verify " + fallbackChannel + " (linked mobile)");
                                return new SendOtpResult("verify_" + fallbackChannel, otpTtlSeconds);
                            }
                        }
                    } catch (IllegalArgumentException ignored) {
                    }
                }

                throw new TwilioDeliveryException(res.errorMessage("Twilio Verify failed to send OTP to registered email."));
            } catch (TwilioDeliveryException ex) {
                throw ex;
            } catch (Exception ex) {
                throw new TwilioDeliveryException("Failed to contact Twilio Verify API.");
            }
        }

        // Programmable SMS mode: look up linked mobile number for the registered email and dispatch OTP via Twilio SMS
        if (linkedPhone == null || linkedPhone.isBlank()) {
            throw new TwilioDeliveryException(
                    "Twilio Verify Service SID is required to send OTP directly to an email address when no mobile number is linked to the account.");
        }
        String normalizedPhone;
        try {
            normalizedPhone = normalizePhoneNumber(linkedPhone, null);
        } catch (IllegalArgumentException ex) {
            throw new TwilioDeliveryException("The mobile number linked to this account is invalid for Twilio SMS delivery.");
        }

        String otp = String.format("%06d", secureRandom.nextInt(1_000_000));
        storeOtpChallenge(emailKey, "password_reset_email", otp);

        String url = "https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Messages.json";
        String smsBody = "Your Loopiaz password reset code is " + otp + ". Valid for " + (otpTtlSeconds / 60)
                + " minutes. Do not share this code.";
        try {
            TwilioHttpTransport.TwilioApiResponse res = twilioHttpTransport.postForm(
                    url,
                    accountSid,
                    authToken,
                    Map.of("To", normalizedPhone, "From", fromNumber, "Body", smsBody));
            if (!res.isSuccess()) {
                clearOtpChallenge(emailKey, "password_reset_email");
                throw new TwilioDeliveryException(res.errorMessage("Twilio SMS delivery failed."));
            }
            markCooldown(emailKey);
            recordSecurity("OTP_SENT", "INFO", clientIp, maskedEmail,
                    "Password reset OTP dispatched via Twilio SMS (registered email lookup)");
            return new SendOtpResult("sms", otpTtlSeconds);
        } catch (TwilioDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            clearOtpChallenge(emailKey, "password_reset_email");
            throw new TwilioDeliveryException("Failed to send SMS via Twilio API.");
        }
    }

    public boolean verifyEmailPasswordResetOtp(String rawEmail, String rawOtp, String clientIp) {
        String normalizedEmail = normalizeEmail(rawEmail);
        String emailKey = "email:" + normalizedEmail;
        String maskedEmail = maskEmail(normalizedEmail);
        String otp = rawOtp == null ? "" : rawOtp.trim();
        if (!OTP_PATTERN.matcher(otp).matches()) {
            throw new IllegalArgumentException("Please enter the 6-digit numeric OTP code.");
        }

        if (isTemporarilyBlocked(emailKey)) {
            recordSecurity("OTP_LOCKOUT", "WARN", clientIp, maskedEmail,
                    "Email password reset OTP verification rejected during temporary lockout");
            throw new OtpRateLimitException(
                    "Too many invalid OTP attempts. Please try again after " + lockoutMinutes + " minutes.");
        }

        String effectiveMode = getEffectiveDeliveryMode();
        if ("unconfigured".equals(effectiveMode)) {
            throw new IllegalStateException("Twilio OTP delivery is not configured.");
        }

        if ("verify".equals(effectiveMode)) {
            String verifyTarget = resolveEmailResetTarget(normalizedEmail);
            String url = "https://verify.twilio.com/v2/Services/" + verifyServiceSid + "/VerificationCheck";
            try {
                TwilioHttpTransport.TwilioApiResponse res = twilioHttpTransport.postForm(
                        url,
                        accountSid,
                        authToken,
                        Map.of("To", verifyTarget, "Code", otp));
                if (!res.isSuccess()) {
                    recordSecurity("OTP_VERIFY_FAILURE", "WARN", clientIp, maskedEmail,
                            "Twilio Verify returned non-2xx for email password reset");
                    return false;
                }
                String status = res.json() != null && res.json().has("status")
                        ? res.json().get("status").asText()
                        : "";
                boolean approved = "approved".equalsIgnoreCase(status);
                if (approved) {
                    clearEmailResetTarget(normalizedEmail);
                } else {
                    recordSecurity("OTP_VERIFY_FAILURE", "WARN", clientIp, maskedEmail,
                            "Twilio Verify rejected email password reset OTP");
                }
                return approved;
            } catch (Exception ex) {
                throw new TwilioDeliveryException("Failed to verify code with Twilio Verify API.");
            }
        }

        boolean ok = verifyStoredChallenge(emailKey, "password_reset_email", otp, clientIp);
        if (!ok) {
            recordSecurity("OTP_VERIFY_FAILURE", "WARN", clientIp, maskedEmail,
                    "Invalid or expired email password reset OTP");
        }
        return ok;
    }

    public SendOtpResult sendOtp(String normalizedPhone) {
        return sendOtp(normalizedPhone, "auto", "unknown", "");
    }

    public SendOtpResult sendOtp(String normalizedPhone, String purpose, String clientIp, String deviceSignal) {
        String safePurpose = normalizePurpose(purpose);
        String maskedPhone = maskPhone(normalizedPhone);

        if (isTemporarilyBlocked(normalizedPhone)) {
            recordSecurity("OTP_LOCKOUT", "WARN", clientIp, maskedPhone,
                    "Blocked OTP request while temporary lockout active");
            throw new OtpRateLimitException("Too many failed attempts. Please wait " + lockoutMinutes
                    + " minutes before requesting a new OTP.");
        }
        if (isCooldownActive(normalizedPhone)) {
            recordSecurity("OTP_RATE_LIMITED", "INFO", clientIp, maskedPhone, "OTP resend cooldown active");
            throw new OtpRateLimitException("Please wait " + cooldownSeconds + " seconds before requesting a new OTP.");
        }
        enforceAntiAbuseQuotas(normalizedPhone, maskedPhone, clientIp, deviceSignal);

        String effectiveMode = getEffectiveDeliveryMode();
        if ("unconfigured".equals(effectiveMode)) {
            throw new IllegalStateException(
                    "Twilio OTP delivery is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID or TWILIO_FROM_NUMBER.");
        }

        if ("verify".equals(effectiveMode)) {
            String url = "https://verify.twilio.com/v2/Services/" + verifyServiceSid + "/Verifications";
            try {
                TwilioHttpTransport.TwilioApiResponse res = twilioHttpTransport.postForm(
                        url,
                        accountSid,
                        authToken,
                        Map.of("To", normalizedPhone, "Channel", "sms"));
                if (!res.isSuccess()) {
                    throw new TwilioDeliveryException(res.errorMessage("Twilio Verify failed to send OTP SMS."));
                }
                markCooldown(normalizedPhone);
                recordSecurity("OTP_SENT", "INFO", clientIp, maskedPhone,
                        "OTP dispatched via Twilio Verify (" + safePurpose + ")");
                return new SendOtpResult("verify", otpTtlSeconds);
            } catch (TwilioDeliveryException ex) {
                throw ex;
            } catch (Exception ex) {
                throw new TwilioDeliveryException("Failed to contact Twilio Verify API.");
            }
        }

        // Programmable SMS mode: generate CSPRNG 6-digit OTP and store keyed
        // HMAC-SHA256
        String otp = String.format("%06d", secureRandom.nextInt(1_000_000));
        storeOtpChallenge(normalizedPhone, safePurpose, otp);

        String url = "https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Messages.json";
        String smsBody = "Your Loopiaz verification code is " + otp + ". Valid for " + (otpTtlSeconds / 60)
                + " minutes. Do not share this code.";
        try {
            TwilioHttpTransport.TwilioApiResponse res = twilioHttpTransport.postForm(
                    url,
                    accountSid,
                    authToken,
                    Map.of("To", normalizedPhone, "From", fromNumber, "Body", smsBody));
            if (!res.isSuccess()) {
                clearOtpChallenge(normalizedPhone, safePurpose);
                throw new TwilioDeliveryException(res.errorMessage("Twilio SMS delivery failed."));
            }
            markCooldown(normalizedPhone);
            recordSecurity("OTP_SENT", "INFO", clientIp, maskedPhone,
                    "OTP dispatched via Twilio SMS (" + safePurpose + ")");
            return new SendOtpResult("sms", otpTtlSeconds);
        } catch (TwilioDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            clearOtpChallenge(normalizedPhone, safePurpose);
            throw new TwilioDeliveryException("Failed to send SMS via Twilio API.");
        }
    }

    public boolean verifyOtp(String normalizedPhone, String rawOtp) {
        return verifyOtp(normalizedPhone, rawOtp, "auto", "unknown");
    }

    public boolean verifyOtp(String normalizedPhone, String rawOtp, String purpose, String clientIp) {
        String safePurpose = normalizePurpose(purpose);
        String maskedPhone = maskPhone(normalizedPhone);
        String otp = rawOtp == null ? "" : rawOtp.trim();
        if (!OTP_PATTERN.matcher(otp).matches()) {
            throw new IllegalArgumentException("Please enter the 6-digit numeric OTP code sent to your mobile.");
        }

        if (isTemporarilyBlocked(normalizedPhone)) {
            recordSecurity("OTP_LOCKOUT", "WARN", clientIp, maskedPhone,
                    "OTP verification rejected during temporary lockout");
            throw new OtpRateLimitException(
                    "Too many invalid OTP attempts. Please try again after " + lockoutMinutes + " minutes.");
        }

        String effectiveMode = getEffectiveDeliveryMode();
        if ("unconfigured".equals(effectiveMode)) {
            throw new IllegalStateException("Twilio OTP delivery is not configured.");
        }

        if ("verify".equals(effectiveMode)) {
            String url = "https://verify.twilio.com/v2/Services/" + verifyServiceSid + "/VerificationCheck";
            try {
                TwilioHttpTransport.TwilioApiResponse res = twilioHttpTransport.postForm(
                        url,
                        accountSid,
                        authToken,
                        Map.of("To", normalizedPhone, "Code", otp));
                if (!res.isSuccess()) {
                    recordSecurity("OTP_VERIFY_FAILURE", "WARN", clientIp, maskedPhone,
                            "Twilio Verify returned non-2xx");
                    return false;
                }
                String status = res.json() != null && res.json().has("status")
                        ? res.json().get("status").asText()
                        : "";
                boolean approved = "approved".equalsIgnoreCase(status);
                if (!approved) {
                    recordSecurity("OTP_VERIFY_FAILURE", "WARN", clientIp, maskedPhone, "Twilio Verify rejected OTP");
                }
                return approved;
            } catch (Exception ex) {
                throw new TwilioDeliveryException("Failed to verify code with Twilio Verify API.");
            }
        }

        boolean ok = verifyStoredChallenge(normalizedPhone, safePurpose, otp, clientIp);
        if (!ok) {
            recordSecurity("OTP_VERIFY_FAILURE", "WARN", clientIp, maskedPhone,
                    "Invalid or expired OTP (" + safePurpose + ")");
        }
        return ok;
    }

    private void enforceAntiAbuseQuotas(String normalizedPhone, String maskedPhone, String clientIp,
            String deviceSignal) {
        if (clientIp != null && !clientIp.isBlank() && !"unknown".equals(clientIp)) {
            long ipCount = incrementQuota(REDIS_IP_HOURLY_PREFIX + clientIp, 3600L);
            if (ipCount > perIpHourlyLimit) {
                recordSecurity("OTP_RATE_LIMITED", "WARN", clientIp, maskedPhone, "Exceeded hourly per-IP OTP limit");
                throw new OtpRateLimitException("Too many OTP requests from this network. Please try again later.");
            }
        }
        String phoneKey = hmacHex("phone:" + normalizedPhone);
        long phoneDaily = incrementQuota(REDIS_PHONE_DAILY_PREFIX + phoneKey, 86_400L);
        if (phoneDaily > perPhoneDailyLimit) {
            recordSecurity("OTP_RATE_LIMITED", "WARN", clientIp, maskedPhone, "Exceeded daily per-phone OTP limit");
            throw new OtpRateLimitException(
                    "Daily OTP limit reached for this mobile number. Please contact support if needed.");
        }
        if (deviceSignal != null && !deviceSignal.isBlank()) {
            String devKey = hmacHex("dev:" + deviceSignal.trim());
            long devCount = incrementQuota(REDIS_DEVICE_HOURLY_PREFIX + devKey, 3600L);
            if (devCount > perIpHourlyLimit) {
                recordSecurity("OTP_RATE_LIMITED", "WARN", clientIp, maskedPhone,
                        "Exceeded hourly per-device OTP limit");
                throw new OtpRateLimitException("Too many OTP requests from this device. Please try again later.");
            }
        }
    }

    private long incrementQuota(String key, long windowSeconds) {
        if (redisTemplate != null) {
            try {
                Long c = redisTemplate.execute(
                        Objects.requireNonNull(ATOMIC_INCR_EXPIRE_SCRIPT),
                        Objects.requireNonNull(Collections.singletonList(key)),
                        String.valueOf(windowSeconds));
                if (c != null)
                    return c;
            } catch (Exception ignored) {
            }
        }
        long now = System.currentTimeMillis();
        if (localQuotaStore.size() > MAX_LOCAL_ENTRIES) {
            localQuotaStore.entrySet().removeIf(e -> e.getValue().expiresAtMs <= now);
        }
        LocalWindowCounter counter = localQuotaStore.compute(key, (k, existing) -> {
            if (existing == null || existing.expiresAtMs <= now) {
                return new LocalWindowCounter(now + windowSeconds * 1000L);
            }
            return existing;
        });
        return counter.count.incrementAndGet();
    }

    private String challengeKey(String phone, String purpose) {
        return hmacHex("chal:" + purpose + ":" + phone);
    }

    private void storeOtpChallenge(String phone, String purpose, String otp) {
        String hash = hmacHex(purpose + ":" + phone + ":" + otp);
        long expiresAtMs = System.currentTimeMillis() + otpTtlSeconds * 1000L;
        String keySuffix = challengeKey(phone, purpose);
        if (redisTemplate != null) {
            try {
                String json = objectMapper.writeValueAsString(Map.of(
                        "hash", hash,
                        "attempts", 0,
                        "expiresAtMs", expiresAtMs));
                Duration ttl = Objects.requireNonNull(Duration.ofSeconds(otpTtlSeconds));
                redisTemplate.opsForValue().set(
                        REDIS_OTP_PREFIX + keySuffix,
                        Objects.requireNonNull(json),
                        ttl);
                return;
            } catch (Exception ex) {
                log.warn("Redis OTP write failed, falling back to local store: {}", ex.getMessage());
            }
        }
        if (localOtpStore.size() > MAX_LOCAL_ENTRIES) {
            long now = System.currentTimeMillis();
            localOtpStore.entrySet().removeIf(e -> e.getValue().expiresAtMs <= now);
        }
        localOtpStore.put(keySuffix, new LocalOtpEntry(hash, expiresAtMs, 0));
    }

    private boolean verifyStoredChallenge(String phone, String purpose, String otp, String clientIp) {
        String expectedHash = hmacHex(purpose + ":" + phone + ":" + otp);
        String keySuffix = challengeKey(phone, purpose);
        long now = System.currentTimeMillis();

        if (redisTemplate != null) {
            try {
                String redisKey = REDIS_OTP_PREFIX + keySuffix;
                String raw = redisTemplate.opsForValue().get(redisKey);
                if (raw != null) {
                    @SuppressWarnings("unchecked")
                    Map<String, Object> stored = objectMapper.readValue(raw, Map.class);
                    long expiresAt = ((Number) stored.get("expiresAtMs")).longValue();
                    int attempts = ((Number) stored.get("attempts")).intValue();
                    String hash = String.valueOf(stored.get("hash"));
                    if (now > expiresAt) {
                        redisTemplate.delete(redisKey);
                        return false;
                    }
                    if (attempts >= maxAttempts) {
                        redisTemplate.delete(redisKey);
                        markTemporaryBlock(phone, clientIp);
                        throw new OtpRateLimitException("Too many invalid OTP attempts. Please try again later.");
                    }
                    if (MessageDigest.isEqual(hash.getBytes(StandardCharsets.UTF_8),
                            expectedHash.getBytes(StandardCharsets.UTF_8))) {
                        redisTemplate.delete(redisKey);
                        return true;
                    }
                    int nextAttempts = attempts + 1;
                    if (nextAttempts >= maxAttempts) {
                        redisTemplate.delete(redisKey);
                        markTemporaryBlock(phone, clientIp);
                        throw new OtpRateLimitException("Too many invalid OTP attempts. Please try again after "
                                + lockoutMinutes + " minutes.");
                    }
                    long remainingSec = Math.max(1L, (expiresAt - now) / 1000L);
                    String updated = objectMapper.writeValueAsString(Map.of(
                            "hash", hash,
                            "attempts", nextAttempts,
                            "expiresAtMs", expiresAt));
                    redisTemplate.opsForValue().set(
                            redisKey,
                            Objects.requireNonNull(updated),
                            Objects.requireNonNull(Duration.ofSeconds(remainingSec)));
                    return false;
                }
            } catch (OtpRateLimitException ex) {
                throw ex;
            } catch (Exception ex) {
                log.warn("Redis OTP verification failed, checking local store: {}", ex.getMessage());
            }
        }

        LocalOtpEntry entry = localOtpStore.get(keySuffix);
        if (entry == null) {
            return false;
        }
        synchronized (entry) {
            if (now > entry.expiresAtMs) {
                localOtpStore.remove(keySuffix);
                return false;
            }
            if (entry.attempts >= maxAttempts) {
                localOtpStore.remove(keySuffix);
                markTemporaryBlock(phone, clientIp);
                throw new OtpRateLimitException("Too many invalid OTP attempts. Please try again later.");
            }
            if (MessageDigest.isEqual(entry.hash.getBytes(StandardCharsets.UTF_8),
                    expectedHash.getBytes(StandardCharsets.UTF_8))) {
                localOtpStore.remove(keySuffix);
                return true;
            }
            entry.attempts += 1;
            if (entry.attempts >= maxAttempts) {
                localOtpStore.remove(keySuffix);
                markTemporaryBlock(phone, clientIp);
                throw new OtpRateLimitException(
                        "Too many invalid OTP attempts. Please try again after " + lockoutMinutes + " minutes.");
            }
            return false;
        }
    }

    private void clearOtpChallenge(String phone, String purpose) {
        String keySuffix = challengeKey(phone, purpose);
        localOtpStore.remove(keySuffix);
        if (redisTemplate != null) {
            try {
                redisTemplate.delete(REDIS_OTP_PREFIX + keySuffix);
            } catch (Exception ignored) {
            }
        }
    }

    private void storeEmailResetTarget(String normalizedEmail, String verifyTarget) {
        String keySuffix = hmacHex("email_reset_target:" + normalizedEmail);
        long expiresAtMs = System.currentTimeMillis() + otpTtlSeconds * 1000L;
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set(
                        REDIS_EMAIL_RESET_TARGET_PREFIX + keySuffix,
                        Objects.requireNonNull(verifyTarget),
                        Objects.requireNonNull(Duration.ofSeconds(otpTtlSeconds)));
                return;
            } catch (Exception ignored) {
            }
        }
        if (localResetTargetStore.size() > MAX_LOCAL_ENTRIES) {
            long now = System.currentTimeMillis();
            localResetTargetStore.entrySet().removeIf(e -> e.getValue().expiresAtMs <= now);
        }
        localResetTargetStore.put(keySuffix, new LocalResetTarget(verifyTarget, expiresAtMs));
    }

    private String resolveEmailResetTarget(String normalizedEmail) {
        String keySuffix = hmacHex("email_reset_target:" + normalizedEmail);
        if (redisTemplate != null) {
            try {
                String val = redisTemplate.opsForValue().get(REDIS_EMAIL_RESET_TARGET_PREFIX + keySuffix);
                if (val != null && !val.isBlank()) {
                    return val;
                }
            } catch (Exception ignored) {
            }
        }
        LocalResetTarget entry = localResetTargetStore.get(keySuffix);
        if (entry != null) {
            if (System.currentTimeMillis() <= entry.expiresAtMs) {
                return entry.target;
            }
            localResetTargetStore.remove(keySuffix);
        }
        return normalizedEmail;
    }

    private void clearEmailResetTarget(String normalizedEmail) {
        String keySuffix = hmacHex("email_reset_target:" + normalizedEmail);
        localResetTargetStore.remove(keySuffix);
        if (redisTemplate != null) {
            try {
                redisTemplate.delete(REDIS_EMAIL_RESET_TARGET_PREFIX + keySuffix);
            } catch (Exception ignored) {
            }
        }
    }

    private boolean isTemporarilyBlocked(String phone) {
        String key = hmacHex("block:" + phone);
        if (redisTemplate != null) {
            try {
                if (Boolean.TRUE.equals(redisTemplate.hasKey(REDIS_BLOCK_PREFIX + key))) {
                    return true;
                }
            } catch (Exception ignored) {
            }
        }
        Long until = localBlockStore.get(key);
        if (until == null)
            return false;
        if (System.currentTimeMillis() < until)
            return true;
        localBlockStore.remove(key);
        return false;
    }

    private void markTemporaryBlock(String phone, String clientIp) {
        String key = hmacHex("block:" + phone);
        recordSecurity("OTP_LOCKOUT", "WARN", clientIp, maskIdentifier(phone),
                "Temporary OTP lockout activated after max failed attempts");
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set(
                        REDIS_BLOCK_PREFIX + key,
                        "1",
                        Objects.requireNonNull(Duration.ofMinutes(lockoutMinutes)));
                return;
            } catch (Exception ignored) {
            }
        }
        localBlockStore.put(key, System.currentTimeMillis() + lockoutMinutes * 60_000L);
    }

    private boolean isCooldownActive(String phone) {
        String key = hmacHex("cd:" + phone);
        if (redisTemplate != null) {
            try {
                if (Boolean.TRUE.equals(redisTemplate.hasKey(REDIS_COOLDOWN_PREFIX + key))) {
                    return true;
                }
            } catch (Exception ignored) {
            }
        }
        Long until = localCooldownStore.get(key);
        if (until == null)
            return false;
        if (System.currentTimeMillis() < until)
            return true;
        localCooldownStore.remove(key);
        return false;
    }

    private void markCooldown(String phone) {
        String key = hmacHex("cd:" + phone);
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set(
                        REDIS_COOLDOWN_PREFIX + key,
                        "1",
                        Objects.requireNonNull(Duration.ofSeconds(cooldownSeconds)));
                return;
            } catch (Exception ignored) {
            }
        }
        if (localCooldownStore.size() > MAX_LOCAL_ENTRIES) {
            long now = System.currentTimeMillis();
            localCooldownStore.entrySet().removeIf(e -> e.getValue() <= now);
        }
        localCooldownStore.put(key, System.currentTimeMillis() + cooldownSeconds * 1000L);
    }

    private String normalizePurpose(String purpose) {
        if (purpose == null || purpose.isBlank())
            return "auto";
        String clean = purpose.trim().toLowerCase(Locale.ROOT);
        return switch (clean) {
            case "login", "register", "password_reset" -> clean;
            default -> "auto";
        };
    }

    private String normalizeCountryCode(String cc) {
        String cleaned = cc == null ? "" : cc.replaceAll("[^0-9+]", "").trim();
        if (cleaned.isEmpty())
            return "+91";
        return cleaned.startsWith("+") ? cleaned : "+" + cleaned;
    }

    private String trimSafe(String val) {
        return val == null ? "" : val.trim();
    }

    private String hmacHex(String input) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacKeyBytes, "HmacSHA256"));
            byte[] digest = mac.doFinal(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    private void recordSecurity(String type, String severity, String ip, String target, String details) {
        if (securityMonitorService != null) {
            securityMonitorService.recordEvent(type, severity, null, ip, target, details);
        }
    }

    private static final class LocalOtpEntry {
        final String hash;
        final long expiresAtMs;
        int attempts;

        LocalOtpEntry(String hash, long expiresAtMs, int attempts) {
            this.hash = hash;
            this.expiresAtMs = expiresAtMs;
            this.attempts = attempts;
        }
    }

    private static final class LocalWindowCounter {
        final long expiresAtMs;
        final AtomicInteger count = new AtomicInteger(0);

        LocalWindowCounter(long expiresAtMs) {
            this.expiresAtMs = expiresAtMs;
        }
    }

    private static final class LocalResetTarget {
        final String target;
        final long expiresAtMs;

        LocalResetTarget(String target, long expiresAtMs) {
            this.target = target;
            this.expiresAtMs = expiresAtMs;
        }
    }

    public record SendOtpResult(String deliveryMode, long expiresInSeconds) {
    }

    public static class OtpRateLimitException extends RuntimeException {
        public OtpRateLimitException(String message) {
            super(message);
        }
    }

    public static class TwilioDeliveryException extends RuntimeException {
        public TwilioDeliveryException(String message) {
            super(message);
        }
    }
}
