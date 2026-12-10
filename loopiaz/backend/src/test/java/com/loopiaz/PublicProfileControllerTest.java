package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.model.User;
import com.loopiaz.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_public_profile_test;DB_CLOSE_DELAY=-1",
        "loopiaz.upload.dir=target/test-uploads-public-profile",
        "loopiaz.seed.demo-data=true"
})
@SuppressWarnings("null")
class PublicProfileControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Test
    void resolvesProfileByNameWithSpacesPageLinkAndSlugWithoutLeakingPrivateCredentials() throws Exception {
        String email = "vasanth.m.test@loopiaz.com";
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "vasanth M",
                                "email", email,
                                "password", "StrongVasanthPass123!",
                                "role", "Director",
                                "department", "Director",
                                "consentAccepted", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String token = objectMapper.readTree(regRes.getResponse().getContentAsString()).get("token").asText();

        Map<String, Object> profilePayload = Map.ofEntries(
                Map.entry("fullName", "vasanth M"),
                Map.entry("email", email),
                Map.entry("phone", "+91 98765 00000"),
                Map.entry("pageLink", "vasanth-m-director"),
                Map.entry("location", "Chennai"),
                Map.entry("languages", "Tamil, English, Hindi"),
                Map.entry("primaryRole", "Director"),
                Map.entry("secondaryRoles", List.of("Writer", "Editor")),
                Map.entry("bio", "Independent filmmaker focusing on realistic coastal dramas."),
                Map.entry("credits", "Kadal Breeze (2025)"),
                Map.entry("showreelUrl", "https://youtube.com/watch?v=dQw4w9WgXcQ"),
                Map.entry("experiences", List.of(Map.of(
                        "id", 101,
                        "title", "Kadal Breeze",
                        "format", "Feature film",
                        "role", "Director",
                        "year", "2025",
                        "watchLink", "https://example.com/kadal"
                ))),
                Map.entry("youtubeVideos", List.of("https://youtu.be/dQw4w9WgXcQ")),
                Map.entry("instagram", "https://instagram.com/vasanthm"),
                Map.entry("imdb", "https://imdb.com/name/nm1234567"),
                Map.entry("availableForWork", true),
                Map.entry("publishInDiscover", true),
                Map.entry("confirmedAge", true)
        );

        mockMvc.perform(put("/api/studio/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(profilePayload)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        MockMultipartFile validPng = new MockMultipartFile(
                "file", "still.png", "image/png",
                new byte[] { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00 });

        mockMvc.perform(multipart("/api/studio/gallery")
                        .file(validPng)
                        .param("caption", "Set still")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true));

        MockMultipartFile validPdf = new MockMultipartFile(
                "file", "lookbook.pdf", "application/pdf",
                "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n".getBytes());

        mockMvc.perform(multipart("/api/portfolio/upload")
                        .file(validPdf)
                        .param("title", "Director Lookbook")
                        .param("description", "Visual pitch deck PDF")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true));

        mockMvc.perform(post("/api/portfolio")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Festival Teaser",
                                "externalUrl", "https://vimeo.com/123456789",
                                "description", "2K Vimeo master"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true));

        // 1. Lookup by spaced name via query param
        MvcResult byQuery = mockMvc.perform(get("/api/profiles").param("slug", "vasanth M"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.profile.name").value("vasanth M"))
                .andExpect(jsonPath("$.profile.primaryRole").value("Director"))
                .andExpect(jsonPath("$.profile.location").value("Chennai"))
                .andExpect(jsonPath("$.profile.bio").value("Independent filmmaker focusing on realistic coastal dramas."))
                .andExpect(jsonPath("$.profile.experiences[0].title").value("Kadal Breeze"))
                .andExpect(jsonPath("$.profile.secondaryRoles[0]").value("Writer"))
                .andExpect(jsonPath("$.profile.socialLinks.instagram").value("https://instagram.com/vasanthm"))
                .andExpect(jsonPath("$.profile.galleryCount").value(1))
                .andExpect(jsonPath("$.profile.galleryPhotos[0].caption").value("Set still"))
                .andExpect(jsonPath("$.profile.portfolioItems.length()").value(2))
                .andReturn();

        JsonNode profileNode = objectMapper.readTree(byQuery.getResponse().getContentAsString()).get("profile");
        assertNull(profileNode.get("email"), "Public profile must not leak private email");
        assertNull(profileNode.get("phone"), "Public profile must not leak private phone");
        assertNull(profileNode.get("password"), "Public profile must not leak password");

        // 2. Lookup by URL path segment (e.g. /api/profiles/vasanth%20M -> decoded by Spring to "vasanth M")
        mockMvc.perform(get("/api/profiles/{identifier}", "vasanth M"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.name").value("vasanth M"));

        // 3. Lookup by hyphenated normalized slug & custom pageLink
        mockMvc.perform(get("/api/profiles").param("slug", "vasanth-m"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.name").value("vasanth M"));

        mockMvc.perform(get("/api/profiles").param("slug", "VASANTH-M-DIRECTOR"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.name").value("vasanth M"));

        // 4. Lookup by space-less compact slug (e.g. /vasanthM and seeded /AnanyaDeshmukh)
        mockMvc.perform(get("/api/profiles").param("slug", "vasanthM"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.name").value("vasanth M"));

        mockMvc.perform(get("/api/profiles").param("slug", "AnanyaDeshmukh"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.name").value("Ananya Deshmukh"));

        // Ensure seeded user row still exists
        User savedUser = userRepository.findByEmail(email).orElseThrow();
        assertEquals("vasanth M", savedUser.getName());
    }

    @Test
    void resolvesSeededFilmiazLegendAndReturns404ForMissingProfile() throws Exception {
        mockMvc.perform(get("/api/profiles").param("slug", "Mani Ratnam"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.profileType").value("LEGEND"))
                .andExpect(jsonPath("$.profile.name").value("Mani Ratnam"))
                .andExpect(jsonPath("$.profile.notableWorks").isNotEmpty());

        mockMvc.perform(get("/api/profiles").param("slug", "Non Existent Talent 9999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/profiles").param("slug", "   "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void unpublishedStudioProfileIsNotExposedPublicly() throws Exception {
        String email = "private.draft." + System.nanoTime() + "@loopiaz.com";
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Private Draft Creator",
                                "email", email,
                                "password", "PrivateDraftPass123!",
                                "role", "Editor",
                                "department", "Editor",
                                "consentAccepted", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String token = objectMapper.readTree(regRes.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/studio/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Private Draft Creator",
                                "email", email,
                                "pageLink", "private-draft-slug",
                                "bio", "Unpublished private draft",
                                "publishInDiscover", false
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/profiles").param("slug", "private-draft-slug"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/profiles/{identifier}", "Private Draft Creator"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));
    }
}
