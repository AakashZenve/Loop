package com.loopiaz.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.env.MockEnvironment;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SuppressWarnings("unchecked")
class TwilioOtpServiceTest {

    @Test
    void programmableSmsModeDispatchesThroughTwilioMessagesEndpointAndVerifiesOtp() throws Exception {
        TwilioHttpTransport transport = mock(TwilioHttpTransport.class);
        when(transport.postForm(anyString(), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(201, "{\"sid\":\"SM123\"}", null));

        TwilioOtpService service = new TwilioOtpService(
                transport,
                new ObjectMapper(),
                new MockEnvironment(),
                "sms",
                "AC1234567890",
                "auth_secret",
                "+15551234567",
                "",
                "+91",
                300,
                30,
                5,
                null
        );

        assertEquals("sms", service.getEffectiveDeliveryMode());
        assertTrue(service.isTwilioConfigured());

        TwilioOtpService.SendOtpResult result = service.sendOtp("+919876543210");
        assertEquals("sms", result.deliveryMode());

        ArgumentCaptor<String> urlCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Map<String, String>> formCaptor = ArgumentCaptor.forClass(Map.class);
        verify(transport).postForm(urlCaptor.capture(), eq("AC1234567890"), eq("auth_secret"), formCaptor.capture());

        assertEquals("https://api.twilio.com/2010-04-01/Accounts/AC1234567890/Messages.json", urlCaptor.getValue());
        assertEquals("+919876543210", formCaptor.getValue().get("To"));
        assertEquals("+15551234567", formCaptor.getValue().get("From"));
        String body = formCaptor.getValue().get("Body");
        assertNotNull(body);
        String otp = body.replaceAll(".*verification code is ([0-9]{6}).*", "$1");
        assertTrue(otp.matches("^[0-9]{6}$"));

        assertFalse(service.verifyOtp("+919876543210", "000000"));
        assertTrue(service.verifyOtp("+919876543210", otp));
        assertFalse(service.verifyOtp("+919876543210", otp), "OTP must be single-use");
    }

    @Test
    void verifyModeUsesTwilioVerifyServiceEndpoints() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        TwilioHttpTransport transport = mock(TwilioHttpTransport.class);
        when(transport.postForm(contains("/Verifications"), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(201, "{\"status\":\"pending\"}", mapper.readTree("{\"status\":\"pending\"}")));
        when(transport.postForm(contains("/VerificationCheck"), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(200, "{\"status\":\"approved\"}", mapper.readTree("{\"status\":\"approved\"}")));

        TwilioOtpService service = new TwilioOtpService(
                transport,
                mapper,
                new MockEnvironment(),
                "auto",
                "AC1234567890",
                "auth_secret",
                "",
                "VA99998888",
                "+91",
                300,
                30,
                5,
                null
        );

        assertEquals("verify", service.getEffectiveDeliveryMode());
        TwilioOtpService.SendOtpResult result = service.sendOtp("+919876543210");
        assertEquals("verify", result.deliveryMode());

        assertTrue(service.verifyOtp("+919876543210", "654321"));
        verify(transport).postForm(eq("https://verify.twilio.com/v2/Services/VA99998888/Verifications"),
                eq("AC1234567890"), eq("auth_secret"), eq(Map.of("To", "+919876543210", "Channel", "sms")));
        verify(transport).postForm(eq("https://verify.twilio.com/v2/Services/VA99998888/VerificationCheck"),
                eq("AC1234567890"), eq("auth_secret"), eq(Map.of("To", "+919876543210", "Code", "654321")));
    }

    @Test
    void verifyModeSendsPasswordResetOtpToRegisteredEmailViaTwilioVerifyEmailChannel() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        TwilioHttpTransport transport = mock(TwilioHttpTransport.class);
        when(transport.postForm(contains("/Verifications"), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(201, "{\"status\":\"pending\"}", mapper.readTree("{\"status\":\"pending\"}")));
        when(transport.postForm(contains("/VerificationCheck"), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(200, "{\"status\":\"approved\"}", mapper.readTree("{\"status\":\"approved\"}")));

        TwilioOtpService service = new TwilioOtpService(
                transport,
                mapper,
                new MockEnvironment(),
                "verify",
                "AC1234567890",
                "auth_secret",
                "",
                "VA99998888",
                "+91",
                300,
                30,
                5,
                null
        );

        TwilioOtpService.SendOtpResult result = service.sendEmailPasswordResetOtp(
                "Creator@Loopiaz.com", null, "127.0.0.1", "junit");
        assertEquals("verify_email", result.deliveryMode());
        assertTrue(service.verifyEmailPasswordResetOtp("creator@loopiaz.com", "123456", "127.0.0.1"));

        verify(transport).postForm(eq("https://verify.twilio.com/v2/Services/VA99998888/Verifications"),
                eq("AC1234567890"), eq("auth_secret"), eq(Map.of("To", "creator@loopiaz.com", "Channel", "email")));
        verify(transport).postForm(eq("https://verify.twilio.com/v2/Services/VA99998888/VerificationCheck"),
                eq("AC1234567890"), eq("auth_secret"), eq(Map.of("To", "creator@loopiaz.com", "Code", "123456")));
    }

    @Test
    void smsModeSendsEmailPasswordResetOtpToLinkedMobileAndEnforcesSingleUse() throws Exception {
        TwilioHttpTransport transport = mock(TwilioHttpTransport.class);
        when(transport.postForm(anyString(), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(201, "{\"sid\":\"SM456\"}", null));

        TwilioOtpService service = new TwilioOtpService(
                transport,
                new ObjectMapper(),
                new MockEnvironment(),
                "sms",
                "AC1234567890",
                "auth_secret",
                "+15551234567",
                "",
                "+91",
                300,
                30,
                5,
                null
        );

        TwilioOtpService.SendOtpResult result = service.sendEmailPasswordResetOtp(
                "user@loopiaz.com", "+919876543210", "127.0.0.1", "junit");
        assertEquals("sms", result.deliveryMode());

        ArgumentCaptor<Map<String, String>> formCaptor = ArgumentCaptor.forClass(Map.class);
        verify(transport).postForm(
                eq("https://api.twilio.com/2010-04-01/Accounts/AC1234567890/Messages.json"),
                eq("AC1234567890"), eq("auth_secret"), formCaptor.capture());

        String otp = formCaptor.getValue().get("Body").replaceAll(".*code is ([0-9]{6}).*", "$1");
        assertTrue(otp.matches("^[0-9]{6}$"));
        assertFalse(service.verifyEmailPasswordResetOtp("user@loopiaz.com", "000000", "127.0.0.1"));
        assertTrue(service.verifyEmailPasswordResetOtp("user@loopiaz.com", otp, "127.0.0.1"));
        assertFalse(service.verifyEmailPasswordResetOtp("user@loopiaz.com", otp, "127.0.0.1"));
    }

    @Test
    void verifyModeFallsBackToWhatsappWhenEmailAndSmsFailAndLinkedPhoneExists() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        TwilioHttpTransport transport = mock(TwilioHttpTransport.class);
        when(transport.postForm(contains("/Verifications"), anyString(), anyString(),
                argThat(m -> "email".equals(m.get("Channel")) || "sms".equals(m.get("Channel")))))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(400, "{\"message\":\"channel disabled\"}",
                        mapper.readTree("{\"message\":\"channel disabled\"}")));
        when(transport.postForm(contains("/Verifications"), anyString(), anyString(),
                argThat(m -> "whatsapp".equals(m.get("Channel")))))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(201, "{\"status\":\"pending\"}",
                        mapper.readTree("{\"status\":\"pending\"}")));
        when(transport.postForm(contains("/VerificationCheck"), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(200, "{\"status\":\"approved\"}",
                        mapper.readTree("{\"status\":\"approved\"}")));

        TwilioOtpService service = new TwilioOtpService(
                transport,
                mapper,
                new MockEnvironment(),
                "verify",
                "AC1234567890",
                "auth_secret",
                "",
                "VA99998888",
                "+91",
                300,
                30,
                5,
                null
        );

        TwilioOtpService.SendOtpResult result = service.sendEmailPasswordResetOtp(
                "creator@loopiaz.com", "+919876543210", "127.0.0.1", "junit");
        assertEquals("verify_whatsapp", result.deliveryMode());
        assertTrue(service.verifyEmailPasswordResetOtp("creator@loopiaz.com", "654321", "127.0.0.1"));

        verify(transport).postForm(eq("https://verify.twilio.com/v2/Services/VA99998888/VerificationCheck"),
                eq("AC1234567890"), eq("auth_secret"), eq(Map.of("To", "+919876543210", "Code", "654321")));
    }
}
