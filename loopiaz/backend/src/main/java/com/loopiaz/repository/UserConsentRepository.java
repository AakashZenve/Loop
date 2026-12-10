package com.loopiaz.repository;

import com.loopiaz.model.UserConsent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserConsentRepository extends JpaRepository<UserConsent, Long> {
    List<UserConsent> findByUserIdOrderByConsentTimestampDesc(Long userId);
    Optional<UserConsent> findFirstByUserIdOrderByConsentTimestampDesc(Long userId);
    Optional<UserConsent> findFirstByUserIdAndConsentStatusOrderByConsentTimestampDesc(Long userId, String consentStatus);
    boolean existsByUserIdAndPrivacyPolicyVersionAndTermsVersionAndConsentStatus(
            Long userId,
            String privacyPolicyVersion,
            String termsVersion,
            String consentStatus);
    List<UserConsent> findAllByOrderByConsentTimestampDesc();
}
