package com.loopiaz.repository;

import com.loopiaz.model.PolicyVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PolicyVersionRepository extends JpaRepository<PolicyVersion, Long> {
    Optional<PolicyVersion> findFirstByPolicyTypeAndActiveTrueOrderByEffectiveAtDesc(String policyType);
    Optional<PolicyVersion> findByPolicyTypeAndVersion(String policyType, String version);
    List<PolicyVersion> findByPolicyTypeOrderByEffectiveAtDesc(String policyType);
    List<PolicyVersion> findAllByOrderByEffectiveAtDesc();
}
