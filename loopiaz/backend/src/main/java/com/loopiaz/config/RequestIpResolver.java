package com.loopiaz.config;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.util.Arrays;
import java.util.List;

/**
 * Resolves the true client IP address, trusting X-Real-IP / X-Forwarded-For ONLY when
 * the direct TCP peer matches configured reverse-proxy CIDRs.
 */
@Component
public class RequestIpResolver {

    private final boolean trustProxyHeaders;
    private final List<CidrMatcher> trustedProxyMatchers;

    public RequestIpResolver(
            @Value("${loopiaz.ratelimit.trust-proxy:true}") boolean trustProxyHeaders,
            @Value("${loopiaz.ratelimit.trusted-proxies:127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16}") String trustedProxiesCsv) {
        this.trustProxyHeaders = trustProxyHeaders;
        this.trustedProxyMatchers = Arrays.stream(trustedProxiesCsv.split(","))
                .map(s -> s == null ? "" : s.trim())
                .filter(s -> !s.isEmpty())
                .map(CidrMatcher::new)
                .toList();
    }

    public String resolveClientIp(HttpServletRequest request) {
        if (request == null) return "unknown";
        String remoteAddr = request.getRemoteAddr();
        if (trustProxyHeaders && isTrustedProxy(remoteAddr)) {
            String realIp = request.getHeader("X-Real-IP");
            if (realIp != null && !realIp.isBlank()) {
                return sanitizeIp(realIp);
            }
            String forwarded = request.getHeader("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                int comma = forwarded.indexOf(',');
                return sanitizeIp(comma > 0 ? forwarded.substring(0, comma) : forwarded);
            }
        }
        return remoteAddr != null ? remoteAddr : "unknown";
    }

    private String sanitizeIp(String candidate) {
        String clean = candidate.trim().replaceAll("[^0-9a-fA-F:.]", "");
        return clean.isEmpty() ? "unknown" : clean;
    }

    private boolean isTrustedProxy(String remoteAddr) {
        if (remoteAddr == null || remoteAddr.isBlank()) return false;
        for (CidrMatcher matcher : trustedProxyMatchers) {
            if (matcher.matches(remoteAddr)) {
                return true;
            }
        }
        return false;
    }

    private static final class CidrMatcher {
        private final byte[] networkBytes;
        private final int prefixLength;
        private final String exactIp;

        CidrMatcher(String cidrOrIp) {
            int slash = cidrOrIp.indexOf('/');
            if (slash < 0) {
                this.exactIp = cidrOrIp;
                this.networkBytes = null;
                this.prefixLength = -1;
            } else {
                this.exactIp = null;
                this.prefixLength = Integer.parseInt(cidrOrIp.substring(slash + 1));
                byte[] bytes = null;
                try {
                    bytes = InetAddress.getByName(cidrOrIp.substring(0, slash)).getAddress();
                } catch (Exception ignored) {
                }
                this.networkBytes = bytes;
            }
        }

        boolean matches(String ip) {
            if (exactIp != null) {
                return exactIp.equals(ip);
            }
            if (networkBytes == null) return false;
            try {
                byte[] target = InetAddress.getByName(ip).getAddress();
                if (target.length != networkBytes.length) return false;
                int fullBytes = prefixLength / 8;
                int remBits = prefixLength % 8;
                for (int i = 0; i < fullBytes; i++) {
                    if (target[i] != networkBytes[i]) return false;
                }
                if (remBits > 0) {
                    int mask = (0xFF << (8 - remBits)) & 0xFF;
                    return (target[fullBytes] & mask) == (networkBytes[fullBytes] & mask);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }
}
