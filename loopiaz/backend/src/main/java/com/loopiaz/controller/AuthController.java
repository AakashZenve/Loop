package com.loopiaz.controller;

import com.loopiaz.config.RequestIpResolver;
import com.loopiaz.model.User;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AccountDeletionService;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.EmailNotificationService;
import com.loopiaz.service.PrivacyConsentService;
import com.loopiaz.service.SecurityMonitorService;
import com.loopiaz.service.SessionTokenService;
import com.loopiaz.service.TotpService;
import com.loopiaz.service.TwilioOtpService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/auth")
@SuppressWarnings("null")
public class AuthController {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final UserRepository userRepository;
    private final AuthService authService;
    private final AccountDeletionService accountDeletionService;
    private final SessionTokenService sessionTokenService;
    private final EmailNotificationService emailNotificationService;
    private final TwilioOtpService twilioOtpService;
    private final TotpService totpService;
    private final SecurityMonitorService securityMonitorService;
    private final RequestIpResolver requestIpResolver;
    private final PrivacyConsentService privacyConsentService;
    private final TransactionTemplate transactionTemplate;

    public AuthController(
            UserRepository userRepository,
            AuthService authService,
            AccountDeletionService accountDeletionService,
            SessionTokenService sessionTokenService,
            EmailNotificationService emailNotificationService,
            TwilioOtpService twilioOtpService,
            TotpService totpService,
            SecurityMonitorService securityMonitorService,
            RequestIpResolver requestIpResolver,
            PrivacyConsentService privacyConsentService,
            TransactionTemplate transactionTemplate) {
        this.userRepository = userRepository;
        this.authService = authService;
        this.accountDeletionService = accountDeletionService;
        this.sessionTokenService = sessionTokenService;
        this.emailNotificationService = emailNotificationService;
        this.twilioOtpService = twilioOtpService;
        this.totpService = totpService;
        this.securityMonitorService = securityMonitorService;
        this.requestIpResolver = requestIpResolver;
        this.privacyConsentService = privacyConsentService;
        this.transactionTemplate = transactionTemplate;
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(
            @RequestBody Map<String, String> credentials,
            HttpServletRequest request,
            HttpServletResponse response) {
        String email = credentials.get("email");
        String password = credentials.get("password");
        String clientIp = requestIpResolver.resolveClientIp(request);

        if (email == null || email.trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Email is required."));
        }
        if (password == null || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Password is required."));
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        Optional<User> userOpt = userRepository.findByEmail(normalizedEmail);

        if (userOpt.isEmpty()) {
            securityMonitorService.recordEvent("AUTH_LOGIN_FAILURE", "INFO", null, clientIp,
                    SecurityMonitorService.maskEmail(normalizedEmail), "Login failed (unknown email)");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "Invalid email or password."));
        }

        User user = userOpt.get();
        if ("CLOSED".equalsIgnoreCase(user.getAccountStatus())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("success", false, "error", "This account has been closed."));
        }
        if (authService.isAccountLocked(user)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "error",
                            "Account temporarily locked due to repeated failed sign-in attempts. Please try again shortly."));
        }

        if (!authService.verifyAndUpgradePassword(password, user)) {
            authService.recordFailedLogin(user, clientIp);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "Invalid email or password."));
        }

        authService.resetFailedLogins(user);

        if (user.isAdmin() && authService.isAdminMfaRequired()) {
            if (user.isMfaEnabled()) {
                String challenge = sessionTokenService.createMfaChallenge(user.getId());
                return ResponseEntity.ok(Map.of(
                        "success", true,
                        "mfaRequired", true,
                        "mfaChallengeToken", challenge,
                        "message", "Enter the 6-digit code from your authenticator app to complete admin sign-in."));
            }
            // Admin has not enrolled MFA yet: issue restricted session solely for MFA
            // enrollment
            SessionTokenService.IssuedSession restricted = authService.issueSession(user, false, true, request,
                    response);
            securityMonitorService.recordEvent("AUTH_ADMIN_MFA_SETUP_PENDING", "INFO", user.getId(), clientIp,
                    SecurityMonitorService.maskEmail(normalizedEmail),
                    "Admin signed in with restricted MFA-setup session");
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "mfaSetupRequired", true,
                    "token", restricted.accessToken(),
                    "user", authService.toUserDto(user)));
        }

        SessionTokenService.IssuedSession issued = authService.issueSession(user, true, false, request, response);
        emailNotificationService.enqueueWelcomeEmailIfNeeded(user);
        securityMonitorService.recordEvent("AUTH_LOGIN_SUCCESS", "INFO", user.getId(), clientIp,
                SecurityMonitorService.maskEmail(normalizedEmail), "User signed in via password");

        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("token", issued.accessToken());
        body.put("user", authService.toUserDto(user));
        return ResponseEntity.ok(body);
    }

    @PostMapping("/mfa/verify")
    public ResponseEntity<?> verifyMfaChallenge(
            @RequestBody Map<String, String> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        String challengeToken = payload.get("mfaChallengeToken");
        String code = payload.get("code");
        String clientIp = requestIpResolver.resolveClientIp(request);

        Optional<Long> userIdOpt = sessionTokenService.consumeMfaChallenge(challengeToken);
        if (userIdOpt.isEmpty()) {
            securityMonitorService.recordEvent("AUTH_MFA_FAILURE", "WARN", null, clientIp, "mfa/verify",
                    "Invalid or expired MFA challenge");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "MFA challenge expired or invalid. Please sign in again."));
        }
        User user = userRepository.findById(userIdOpt.get()).orElse(null);
        if (user == null || !user.isMfaEnabled() || !totpService.verifyCode(user.getMfaSecret(), code)) {
            securityMonitorService.recordEvent("AUTH_MFA_FAILURE", "WARN", userIdOpt.get(), clientIp, "mfa/verify",
                    "Invalid TOTP verification code");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "Invalid authenticator verification code."));
        }

        SessionTokenService.IssuedSession issued = authService.issueSession(user, true, false, request, response);
        emailNotificationService.enqueueWelcomeEmailIfNeeded(user);
        securityMonitorService.recordEvent("AUTH_LOGIN_SUCCESS", "INFO", user.getId(), clientIp,
                SecurityMonitorService.maskEmail(user.getEmail()), "Admin signed in with MFA");
        return ResponseEntity.ok(Map.of(
                "success", true,
                "token", issued.accessToken(),
                "user", authService.toUserDto(user)));
    }

    @PostMapping("/mfa/setup")
    public ResponseEntity<?> setupMfa(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, String> payload,
            HttpServletRequest request) {
        AuthService.AuthenticatedPrincipal principal = authService.authenticatePrincipal(authHeader, request);
        if (principal == null) {
            return authService.unauthorized();
        }
        User user = principal.user();
        if (user.isMfaEnabled()) {
            String currentCode = payload != null ? payload.get("currentCode") : null;
            String currentPassword = payload != null ? payload.get("currentPassword") : null;
            boolean validTotp = currentCode != null && totpService.verifyCode(user.getMfaSecret(), currentCode);
            boolean validPass = currentPassword != null && authService.verifyAndUpgradePassword(currentPassword, user);
            if (!validTotp && !validPass) {
                securityMonitorService.recordEvent("AUTH_MFA_FAILURE", "WARN", user.getId(),
                        requestIpResolver.resolveClientIp(request), "mfa/setup",
                        "Blocked MFA secret reset without step-up verification");
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                        "success", false,
                        "error", "Current password or authenticator code is required to reconfigure MFA."));
            }
        }
        String secret = totpService.generateSecret();
        user.setMfaSecret(totpService.encryptSecret(secret));
        user.setMfaEnabled(false);
        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "secret", secret,
                "otpauthUri", totpService.buildOtpAuthUri(user.getEmail(), secret)));
    }

    @PostMapping("/mfa/enable")
    public ResponseEntity<?> enableMfa(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        AuthService.AuthenticatedPrincipal principal = authService.authenticatePrincipal(authHeader, request);
        if (principal == null) {
            return authService.unauthorized();
        }
        User user = principal.user();
        String code = payload.get("code");
        if (user.getMfaSecret() == null || !totpService.verifyCode(user.getMfaSecret(), code)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error",
                            "Invalid authenticator code. Please verify and try again."));
        }
        user.setMfaEnabled(true);
        userRepository.save(user);

        authService.revokeAllUserSessions(user);
        SessionTokenService.IssuedSession upgraded = authService.issueSession(user, true, false, request, response);
        securityMonitorService.recordEvent("AUTH_MFA_ENABLED", "INFO", user.getId(),
                requestIpResolver.resolveClientIp(request), SecurityMonitorService.maskEmail(user.getEmail()),
                "MFA enabled");

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Multi-factor authentication enabled.",
                "token", upgraded.accessToken(),
                "user", authService.toUserDto(user)));
    }

    private static String asString(Map<String, Object> payload, String key) {
        if (payload == null)
            return null;
        Object val = payload.get(key);
        return val != null ? String.valueOf(val) : null;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        try {
            privacyConsentService.validateRegistrationConsent(payload);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }

        String email = asString(payload, "email");
        String name = asString(payload, "name");
        String password = asString(payload, "password");
        String phone = asString(payload, "phone");
        String location = asString(payload, "location");
        String role = asString(payload, "role");
        String department = asString(payload, "department");

        if (email == null || email.trim().isEmpty() || !EMAIL_PATTERN.matcher(email.trim()).matches()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", "Please enter a valid email address."));
        }
        Optional<String> pwdError = authService.validatePasswordStrength(password);
        if (pwdError.isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", pwdError.get()));
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        Optional<User> existing = userRepository.findByEmail(normalizedEmail);
        if (existing.isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("success", false, "error",
                            "An account with this email already exists. Please sign in instead."));
        }

        String normalizedPhone = null;
        if (phone != null && !phone.trim().isEmpty()) {
            try {
                normalizedPhone = twilioOtpService.normalizePhoneNumber(phone.trim(), asString(payload, "countryCode"));
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
            }
            if (findUserByNormalizedPhone(normalizedPhone).isPresent()) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("success", false, "error",
                                "An account with this mobile number already exists. Please sign in instead."));
            }
        }

        User user = new User(
                name != null && !name.trim().isEmpty() ? name.trim() : normalizedEmail.split("@")[0],
                normalizedEmail,
                authService.hashPassword(password),
                role != null && !role.isBlank() ? role.trim() : "Creator",
                department != null && !department.isBlank() ? department.trim() : "Direction",
                "");
        user.setPasswordChangedAt(Instant.now());
        if (normalizedPhone != null) {
            user.setPhone(normalizedPhone);
        }
        if (location != null && !location.trim().isEmpty()) {
            user.setLocation(location.trim());
        }
        final User candidateUser = user;
        final String clientIp = requestIpResolver.resolveClientIp(request);
        user = transactionTemplate.execute(status -> {
            User saved = userRepository.save(candidateUser);
            privacyConsentService.recordAcceptedConsent(
                    saved,
                    "WEB_REGISTRATION_EMAIL",
                    clientIp);
            return saved;
        });

        SessionTokenService.IssuedSession issued = authService.issueSession(user, true, false, request, response);
        emailNotificationService.enqueueWelcomeEmailIfNeeded(user);

        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("token", issued.accessToken());
        body.put("user", authService.toUserDto(user));
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(
            @RequestBody(required = false) Map<String, String> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        String refreshToken = AuthService.extractCookie(request, AuthService.REFRESH_COOKIE_NAME);
        if ((refreshToken == null || refreshToken.isBlank()) && payload != null) {
            refreshToken = payload.get("refreshToken");
        }
        Optional<AuthService.RefreshOutcome> outcome = authService.refreshSession(refreshToken, request, response);
        if (outcome.isEmpty()) {
            authService.clearAuthCookies(response);
            return authService.unauthorized();
        }
        return ResponseEntity.ok(Map.of(
                "success", true,
                "token", outcome.get().session().accessToken(),
                "user", authService.toUserDto(outcome.get().user())));
    }

    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        AuthService.AuthenticatedPrincipal principal = authService.authenticatePrincipal(authHeader, request);
        if (principal == null) {
            return authService.unauthorized();
        }
        Map<String, Object> resp = new HashMap<>();
        resp.put("success", true);
        resp.put("user", authService.toUserDto(principal.user()));
        if (principal.mfaRestricted()) {
            resp.put("mfaSetupRequired", true);
        }
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/session")
    public ResponseEntity<?> getSessionStatus(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request,
            HttpServletResponse response) {
        AuthService.AuthenticatedPrincipal principal = authService.authenticatePrincipal(authHeader, request);
        if (principal == null) {
            String refreshToken = AuthService.extractCookie(request, AuthService.REFRESH_COOKIE_NAME);
            boolean canRefresh = authService.canRefreshSession(refreshToken);
            if (!canRefresh && refreshToken != null && !refreshToken.isBlank()) {
                authService.clearAuthCookies(response);
            }
            Map<String, Object> resp = new HashMap<>();
            resp.put("success", true);
            resp.put("authenticated", false);
            resp.put("canRefresh", canRefresh);
            resp.put("user", null);
            return ResponseEntity.ok(resp);
        }
        Map<String, Object> resp = new HashMap<>();
        resp.put("success", true);
        resp.put("authenticated", true);
        resp.put("canRefresh", false);
        resp.put("user", authService.toUserDto(principal.user()));
        if (principal.mfaRestricted()) {
            resp.put("mfaSetupRequired", true);
        }
        return ResponseEntity.ok(resp);
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request,
            HttpServletResponse response) {
        String token = AuthService.extractAccessToken(authHeader, request);
        if (token != null) {
            authService.revokeToken(token);
        }
        String refreshToken = AuthService.extractCookie(request, AuthService.REFRESH_COOKIE_NAME);
        if (refreshToken != null && !refreshToken.isBlank()) {
            authService.revokeRefreshToken(refreshToken);
        }
        authService.clearAuthCookies(response);
        return ResponseEntity.ok(Map.of("success", true, "message", "Signed out successfully"));
    }

    @PostMapping("/logout-all")
    @Transactional
    public ResponseEntity<?> logoutAll(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request,
            HttpServletResponse response) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        authService.revokeAllUserSessions(user);
        authService.clearAuthCookies(response);
        return ResponseEntity.ok(Map.of("success", true, "message", "Signed out from all active sessions."));
    }

    @PostMapping("/change-password")
    @Transactional
    public ResponseEntity<?> changePassword(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        String currentPassword = payload.get("currentPassword");
        String newPassword = payload.get("newPassword");
        if (currentPassword == null || !authService.verifyAndUpgradePassword(currentPassword, user)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "Current password is incorrect."));
        }
        Optional<String> pwdError = authService.validatePasswordStrength(newPassword);
        if (pwdError.isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", pwdError.get()));
        }

        user.setPassword(authService.hashPassword(newPassword));
        user.setPasswordChangedAt(Instant.now());
        authService.revokeAllUserSessions(user);

        SessionTokenService.IssuedSession issued = authService.issueSession(user,
                !user.isAdmin() || !authService.isAdminMfaRequired(), false, request, response);
        securityMonitorService.recordEvent("AUTH_PASSWORD_CHANGED", "INFO", user.getId(),
                requestIpResolver.resolveClientIp(request), SecurityMonitorService.maskEmail(user.getEmail()),
                "Password updated and old sessions revoked");
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Password updated. All previous sessions have been signed out.",
                "token", issued.accessToken()));
    }

    @PostMapping("/password-reset/send-otp")
    public ResponseEntity<?> sendPasswordResetOtp(
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        String rawEmail = payload.get("email");
        String rawPhone = payload.get("phone");
        String countryCode = payload.get("countryCode");
        String clientIp = requestIpResolver.resolveClientIp(request);
        String deviceSignal = request.getHeader("X-Device-Id") != null
                ? request.getHeader("X-Device-Id")
                : request.getHeader("User-Agent");

        if (rawEmail != null && !rawEmail.trim().isEmpty()) {
            final String normalizedEmail;
            try {
                normalizedEmail = twilioOtpService.normalizeEmail(rawEmail);
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
            }

            if (!twilioOtpService.isTwilioConfigured()) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                        "success", false,
                        "error",
                        "Twilio OTP delivery is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_VERIFY_SERVICE_SID or TWILIO_FROM_NUMBER."));
            }

            String maskedEmail = twilioOtpService.maskEmail(normalizedEmail);
            try {
                Optional<User> userOpt = userRepository.findByEmail(normalizedEmail);
                String deliveryMode;
                long expiresInSeconds = 300L;
                if (userOpt.isPresent()) {
                    TwilioOtpService.SendOtpResult result = twilioOtpService.sendEmailPasswordResetOtp(
                            normalizedEmail, userOpt.get().getPhone(), clientIp, deviceSignal);
                    deliveryMode = result.deliveryMode();
                    expiresInSeconds = result.expiresInSeconds();
                } else {
                    twilioOtpService.recordUnregisteredEmailResetAttempt(normalizedEmail, clientIp, deviceSignal);
                    deliveryMode = twilioOtpService.getEffectiveDeliveryMode();
                }

                Map<String, Object> response = new HashMap<>();
                response.put("success", true);
                response.put("deliveryMode", deliveryMode);
                response.put("targetMasked", maskedEmail);
                response.put("expiresInSeconds", expiresInSeconds);
                response.put("cooldownSeconds", twilioOtpService.getCooldownSeconds());
                response.put("message", "If an account is registered with " + maskedEmail
                        + ", a verification OTP has been sent.");
                return ResponseEntity.ok(response);
            } catch (TwilioOtpService.OtpRateLimitException ex) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                        .body(Map.of("success", false, "error", ex.getMessage()));
            } catch (TwilioOtpService.TwilioDeliveryException | IllegalStateException ex) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("success", false, "error", ex.getMessage()));
            }
        }

        if (rawPhone != null && !rawPhone.trim().isEmpty()) {
            final String normalizedPhone;
            try {
                normalizedPhone = twilioOtpService.normalizePhoneNumber(rawPhone, countryCode);
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
            }
            try {
                TwilioOtpService.SendOtpResult result = twilioOtpService.sendOtp(
                        normalizedPhone, "password_reset", clientIp, deviceSignal);
                String masked = twilioOtpService.maskPhone(normalizedPhone);
                Map<String, Object> response = new HashMap<>();
                response.put("success", true);
                response.put("deliveryMode", result.deliveryMode());
                response.put("phoneMasked", masked);
                response.put("targetMasked", masked);
                response.put("expiresInSeconds", result.expiresInSeconds());
                response.put("cooldownSeconds", twilioOtpService.getCooldownSeconds());
                response.put("message", "Verification code sent to " + masked + ".");
                return ResponseEntity.ok(response);
            } catch (TwilioOtpService.OtpRateLimitException ex) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                        .body(Map.of("success", false, "error", ex.getMessage()));
            } catch (TwilioOtpService.TwilioDeliveryException | IllegalStateException ex) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("success", false, "error", ex.getMessage()));
            }
        }

        return ResponseEntity.badRequest()
                .body(Map.of("success", false, "error", "Registered email address or mobile number is required."));
    }

    @PostMapping("/password-reset/confirm")
    @Transactional
    public ResponseEntity<?> confirmPasswordResetByOtp(
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        String rawEmail = payload.get("email");
        String rawPhone = payload.get("phone");
        String countryCode = payload.get("countryCode");
        String otp = payload.get("otp");
        String newPassword = payload.get("newPassword");
        String clientIp = requestIpResolver.resolveClientIp(request);

        Optional<String> pwdError = authService.validatePasswordStrength(newPassword);
        if (pwdError.isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", pwdError.get()));
        }

        if (rawEmail != null && !rawEmail.trim().isEmpty()) {
            final String normalizedEmail;
            try {
                normalizedEmail = twilioOtpService.normalizeEmail(rawEmail);
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
            }

            try {
                boolean valid = twilioOtpService.verifyEmailPasswordResetOtp(normalizedEmail, otp, clientIp);
                if (!valid) {
                    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                            .body(Map.of("success", false, "error", "Invalid or expired OTP code."));
                }
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
            } catch (TwilioOtpService.OtpRateLimitException ex) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                        .body(Map.of("success", false, "error", ex.getMessage()));
            } catch (TwilioOtpService.TwilioDeliveryException | IllegalStateException ex) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("success", false, "error", ex.getMessage()));
            }

            Optional<User> userOpt = userRepository.findByEmail(normalizedEmail);
            if (userOpt.isEmpty()) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("success", false, "error", "Invalid or expired OTP code."));
            }
            User user = userOpt.get();
            user.setPassword(authService.hashPassword(newPassword));
            user.setPasswordChangedAt(Instant.now());
            authService.resetFailedLogins(user);
            authService.revokeAllUserSessions(user);
            securityMonitorService.recordEvent("AUTH_PASSWORD_RESET", "INFO", user.getId(), clientIp,
                    twilioOtpService.maskEmail(normalizedEmail), "Password reset via Twilio OTP for registered email");
            return ResponseEntity.ok(Map.of("success", true, "message",
                    "Password reset successfully. Please sign in with your new password."));
        }

        if (rawPhone == null || rawPhone.trim().isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", "Registered email address or mobile number is required."));
        }

        final String normalizedPhone;
        try {
            normalizedPhone = twilioOtpService.normalizePhoneNumber(rawPhone, countryCode);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }

        try {
            boolean valid = twilioOtpService.verifyOtp(normalizedPhone, otp, "password_reset", clientIp);
            if (!valid) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("success", false, "error", "Invalid or expired OTP code."));
            }
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (TwilioOtpService.OtpRateLimitException ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        } catch (TwilioOtpService.TwilioDeliveryException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        }

        Optional<User> userOpt = findUserByNormalizedPhone(normalizedPhone);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "Invalid or expired OTP code."));
        }
        User user = userOpt.get();
        user.setPassword(authService.hashPassword(newPassword));
        user.setPasswordChangedAt(Instant.now());
        authService.resetFailedLogins(user);
        authService.revokeAllUserSessions(user);
        securityMonitorService.recordEvent("AUTH_PASSWORD_RESET", "INFO", user.getId(), clientIp,
                twilioOtpService.maskPhone(normalizedPhone), "Password reset via verified mobile OTP");
        return ResponseEntity.ok(Map.of("success", true, "message",
                "Password reset successfully. Please sign in with your new password."));
    }

    @DeleteMapping("/account")
    @Transactional
    public ResponseEntity<?> deleteAccountPermanently(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, String> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        AuthService.AuthenticatedPrincipal principal = authService.authenticatePrincipal(authHeader, request);
        if (principal == null) {
            return authService.unauthorized();
        }
        if (principal.mfaRestricted()) {
            return authService.forbidden("Complete multi-factor authentication setup before deleting your account.");
        }
        User user = principal.user();
        String confirmation = payload != null ? payload.get("confirmation") : null;
        if (confirmation == null || !"DELETE".equals(confirmation.trim())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Please type DELETE to confirm permanent account deletion."));
        }

        String currentPassword = payload != null ? payload.get("currentPassword") : null;
        if (currentPassword != null && !currentPassword.isEmpty()
                && !authService.verifyAndUpgradePassword(currentPassword, user)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "Current password is incorrect."));
        }

        if (user.isMfaEnabled()) {
            String mfaCode = payload != null ? payload.get("mfaCode") : null;
            if (mfaCode == null || !totpService.verifyCode(user.getMfaSecret(), mfaCode.trim())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                        "success", false,
                        "error",
                        "Please enter a valid 6-digit authenticator code to delete your MFA-protected account."));
            }
        }

        String clientIp = requestIpResolver.resolveClientIp(request);
        accountDeletionService.permanentlyDeleteUser(user, clientIp);
        authService.clearAuthCookies(response);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Your account and all associated data have been permanently deleted."));
    }

    @GetMapping("/phone/config")
    public ResponseEntity<?> getPhoneAuthConfig() {
        return ResponseEntity.ok(Map.of(
                "success", true,
                "enabled", true,
                "twilioConfigured", twilioOtpService.isTwilioConfigured(),
                "mode", twilioOtpService.getEffectiveDeliveryMode(),
                "defaultCountryCode", twilioOtpService.getDefaultCountryCode(),
                "cooldownSeconds", twilioOtpService.getCooldownSeconds()));
    }

    @PostMapping("/phone/send-otp")
    public ResponseEntity<?> sendPhoneOtp(
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        String rawPhone = payload.get("phone");
        String countryCode = payload.get("countryCode");
        String purpose = payload.get("purpose") != null
                ? payload.get("purpose").trim().toLowerCase(Locale.ROOT)
                : "auto";
        String clientIp = requestIpResolver.resolveClientIp(request);
        String deviceSignal = request.getHeader("X-Device-Id") != null
                ? request.getHeader("X-Device-Id")
                : request.getHeader("User-Agent");

        final String normalizedPhone;
        try {
            normalizedPhone = twilioOtpService.normalizePhoneNumber(rawPhone, countryCode);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }

        try {
            TwilioOtpService.SendOtpResult result = twilioOtpService.sendOtp(normalizedPhone, purpose, clientIp,
                    deviceSignal);
            String masked = twilioOtpService.maskPhone(normalizedPhone);

            // Uniform anti-enumeration response: never disclose account existence or OTP
            // value
            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("deliveryMode", result.deliveryMode());
            response.put("phoneMasked", masked);
            response.put("expiresInSeconds", result.expiresInSeconds());
            response.put("cooldownSeconds", twilioOtpService.getCooldownSeconds());
            response.put("message", "Verification code sent to " + masked + ".");
            return ResponseEntity.ok(response);
        } catch (TwilioOtpService.OtpRateLimitException ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        } catch (TwilioOtpService.TwilioDeliveryException | IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        }
    }

    @PostMapping("/phone/verify-login")
    public ResponseEntity<?> verifyPhoneLogin(
            @RequestBody Map<String, String> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        String rawPhone = payload.get("phone");
        String countryCode = payload.get("countryCode");
        String otp = payload.get("otp");
        String clientIp = requestIpResolver.resolveClientIp(request);

        final String normalizedPhone;
        try {
            normalizedPhone = twilioOtpService.normalizePhoneNumber(rawPhone, countryCode);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }

        // Always verify OTP before checking account existence to prevent
        // unauthenticated phone enumeration
        try {
            boolean valid = twilioOtpService.verifyOtp(normalizedPhone, otp, "login", clientIp);
            if (!valid) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("success", false, "error", "Invalid or expired OTP code. Please try again."));
            }
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (TwilioOtpService.OtpRateLimitException ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        } catch (TwilioOtpService.TwilioDeliveryException | IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        }

        Optional<User> userOpt = findUserByNormalizedPhone(normalizedPhone);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                    "success", false,
                    "needsRegistration", true,
                    "error", "No Loopiaz account found for this mobile number. Please create an account."));
        }

        User user = userOpt.get();
        if ("CLOSED".equalsIgnoreCase(user.getAccountStatus())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("success", false, "error", "This account has been closed."));
        }
        if (user.isAdmin() && authService.isAdminMfaRequired()) {
            if (user.isMfaEnabled()) {
                String challenge = sessionTokenService.createMfaChallenge(user.getId());
                return ResponseEntity.ok(Map.of(
                        "success", true,
                        "mfaRequired", true,
                        "mfaChallengeToken", challenge));
            }
            SessionTokenService.IssuedSession restricted = authService.issueSession(user, false, true, request,
                    response);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "mfaSetupRequired", true,
                    "token", restricted.accessToken(),
                    "user", authService.toUserDto(user)));
        }

        if (user.getPhone() == null || !user.getPhone().equals(normalizedPhone)) {
            user.setPhone(normalizedPhone);
            userRepository.save(user);
        }

        SessionTokenService.IssuedSession issued = authService.issueSession(user, true, false, request, response);
        if (user.getEmail() != null && !user.getEmail().endsWith("@loopiaz.local")) {
            emailNotificationService.enqueueWelcomeEmailIfNeeded(user);
        }

        return ResponseEntity.ok(Map.of(
                "success", true,
                "token", issued.accessToken(),
                "user", authService.toUserDto(user)));
    }

    @PostMapping("/phone/register")
    public ResponseEntity<?> registerWithPhone(
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        try {
            privacyConsentService.validateRegistrationConsent(payload);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }

        String rawPhone = asString(payload, "phone");
        String countryCode = asString(payload, "countryCode");
        String otp = asString(payload, "otp");
        String name = asString(payload, "name");
        String email = asString(payload, "email");
        String location = asString(payload, "location");
        String role = asString(payload, "role");
        String department = asString(payload, "department");
        String clientIp = requestIpResolver.resolveClientIp(request);

        final String normalizedPhone;
        try {
            normalizedPhone = twilioOtpService.normalizePhoneNumber(rawPhone, countryCode);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }

        if (name == null || name.trim().length() < 2) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", "Full name (at least 2 characters) is required."));
        }

        try {
            boolean valid = twilioOtpService.verifyOtp(normalizedPhone, otp, "register", clientIp);
            if (!valid) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("success", false, "error", "Invalid or expired OTP code. Please try again."));
            }
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (TwilioOtpService.OtpRateLimitException ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        } catch (TwilioOtpService.TwilioDeliveryException | IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("success", false, "error", ex.getMessage()));
        }

        if (findUserByNormalizedPhone(normalizedPhone).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "success", false,
                    "alreadyExists", true,
                    "error", "An account with this mobile number already exists. Please sign in instead."));
        }

        boolean hasRealEmail = email != null && !email.trim().isEmpty();
        String resolvedEmail;
        if (hasRealEmail) {
            resolvedEmail = email.trim().toLowerCase(Locale.ROOT);
            if (!EMAIL_PATTERN.matcher(resolvedEmail).matches()) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "error", "Please enter a valid email address."));
            }
            if (userRepository.findByEmail(resolvedEmail).isPresent()) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                        "success", false,
                        "error", "An account with this email already exists. Please sign in instead."));
            }
        } else {
            String digits = normalizedPhone.replaceAll("[^0-9]", "");
            String candidate = "mobile." + digits + "@loopiaz.local";
            if (userRepository.findByEmail(candidate).isPresent()) {
                candidate = "mobile." + digits + "." + UUID.randomUUID().toString().substring(0, 6) + "@loopiaz.local";
            }
            resolvedEmail = candidate;
        }

        User user = new User(
                name.trim(),
                resolvedEmail,
                authService.hashPassword("otp_" + UUID.randomUUID()),
                role != null && !role.isBlank() ? role.trim() : "Creator",
                department != null && !department.isBlank() ? department.trim() : "Direction",
                "");
        user.setPhone(normalizedPhone);
        user.setPasswordChangedAt(Instant.now());
        if (location != null && !location.trim().isEmpty()) {
            user.setLocation(location.trim());
        }
        final User candidateUser = user;
        user = transactionTemplate.execute(status -> {
            User saved = userRepository.save(candidateUser);
            privacyConsentService.recordAcceptedConsent(
                    saved,
                    "WEB_REGISTRATION_PHONE",
                    clientIp);
            return saved;
        });

        SessionTokenService.IssuedSession issued = authService.issueSession(user, true, false, request, response);
        if (hasRealEmail) {
            emailNotificationService.enqueueWelcomeEmailIfNeeded(user);
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "token", issued.accessToken(),
                "user", authService.toUserDto(user)));
    }

    private Optional<User> findUserByNormalizedPhone(String normalizedE164Phone) {
        Optional<User> exact = userRepository.findFirstByPhone(normalizedE164Phone);
        if (exact.isPresent()) {
            return exact;
        }

        String targetDigits = normalizedE164Phone.replaceAll("[^0-9]", "");
        String targetLast10 = targetDigits.length() >= 10
                ? targetDigits.substring(targetDigits.length() - 10)
                : targetDigits;

        for (User candidate : userRepository.findPhoneCandidates(normalizedE164Phone, targetLast10,
                PageRequest.of(0, 10))) {
            if (candidate.getPhone() == null || candidate.getPhone().isBlank())
                continue;
            String digits = candidate.getPhone().replaceAll("[^0-9]", "");
            if (digits.isEmpty())
                continue;
            if (digits.equals(targetDigits) || (digits.length() >= 10 && targetLast10.length() == 10
                    && digits.substring(digits.length() - 10).equals(targetLast10))) {
                return Optional.of(candidate);
            }
        }
        return Optional.empty();
    }
}
