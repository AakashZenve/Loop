package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.StudioProfileRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
                "spring.datasource.url=jdbc:h2:mem:loopiaz_test_db;DB_CLOSE_DELAY=-1",
                "loopiaz.upload.dir=target/test-uploads",
                "loopiaz.seed.demo-data=true",
                "loopiaz.seed.demo-password=SeedDemoPass123!"
})
@SuppressWarnings("null")
class StudioIntegrationTest {

        @Autowired
        private MockMvc mockMvc;

        @Autowired
        private ObjectMapper objectMapper;

        @Autowired
        private StudioProfileRepository studioProfileRepository;

        @Autowired
        private CrewMemberRepository crewMemberRepository;

        private String loginAndGetToken(String email, String password) throws Exception {
                MvcResult res = mockMvc.perform(post("/api/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
                                .andExpect(status().isOk())
                                .andReturn();
                JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
                return json.get("token").asText();
        }

        private String registerAndGetToken(String name, String email, String password) throws Exception {
                MvcResult res = mockMvc.perform(post("/api/auth/register")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "name", name,
                                                "email", email,
                                                "password", password,
                                                "consentAccepted", true))))
                                .andExpect(status().isCreated())
                                .andReturn();
                JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
                return json.get("token").asText();
        }

        @Test
        void unauthorizedRequestsAreRejected() throws Exception {
                mockMvc.perform(get("/api/studio/profile"))
                                .andExpect(status().isUnauthorized());

                mockMvc.perform(put("/api/studio/profile")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                                .andExpect(status().isUnauthorized());

                MockMultipartFile validPng = new MockMultipartFile(
                                "file", "avatar.png", "image/png",
                                new byte[] { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00 });
                mockMvc.perform(multipart("/api/studio/profile/photo").file(validPng))
                                .andExpect(status().isUnauthorized());
        }

        @Test
        void studioProfileUpdateValidationAndNoDuplicates() throws Exception {
                String token = loginAndGetToken("aditi@loopiaz.com", "SeedDemoPass123!");

                // Invalid email rejected
                mockMvc.perform(put("/api/studio/profile")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "fullName", "Aditi Rao",
                                                "email", "not-an-email"))))
                                .andExpect(status().isBadRequest())
                                .andExpect(jsonPath("$.fieldErrors.email").exists());

                long initialCrewCount = crewMemberRepository.count();

                // Save twice to verify upsert creates only 1 StudioProfile and 1 CrewMember
                Map<String, Object> validPayload = Map.ofEntries(
                                Map.entry("fullName", "Aditi Rao Updated"),
                                Map.entry("email", "aditi@loopiaz.com"),
                                Map.entry("phone", "+91 98765 43210"),
                                Map.entry("location", "Mumbai"),
                                Map.entry("languages", "Hindi, English, Kannada"),
                                Map.entry("primaryRole", "Director"),
                                Map.entry("bio", "Updated filmmaker biography."),
                                Map.entry("credits", "Feature Film 2026"),
                                Map.entry("availableForWork", true),
                                Map.entry("publishInDiscover", true),
                                Map.entry("confirmedAge", true),
                                Map.entry("secondaryRoles", List.of("Producer")),
                                Map.entry("youtubeVideos", List.of("https://www.youtube.com/watch?v=dQw4w9WgXcQ")));

                for (int i = 0; i < 3; i++) {
                        mockMvc.perform(put("/api/studio/profile")
                                        .header("Authorization", "Bearer " + token)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(validPayload)))
                                        .andExpect(status().isOk())
                                        .andExpect(jsonPath("$.success").value(true))
                                        .andExpect(jsonPath("$.profile.fullName").value("Aditi Rao Updated"))
                                        .andExpect(jsonPath("$.profile.phone").value("+91 98765 43210"))
                                        .andExpect(jsonPath("$.user.name").value("Aditi Rao Updated"));
                }

                assertEquals(initialCrewCount + 1, crewMemberRepository.count(),
                                "Repeated saves must not duplicate CrewMember records");
                assertEquals(1, studioProfileRepository.findAll().stream()
                                .filter(p -> p.getEmail().equals("aditi@loopiaz.com")).count(),
                                "Repeated saves must not duplicate StudioProfile records");

                // Logout & re-login preserves updated profile
                mockMvc.perform(post("/api/auth/logout").header("Authorization", "Bearer " + token))
                                .andExpect(status().isOk());

                // Old token rejected after logout
                mockMvc.perform(get("/api/studio/profile").header("Authorization", "Bearer " + token))
                                .andExpect(status().isUnauthorized());

                String newToken = loginAndGetToken("aditi@loopiaz.com", "SeedDemoPass123!");
                mockMvc.perform(get("/api/studio/profile").header("Authorization", "Bearer " + newToken))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.profile.fullName").value("Aditi Rao Updated"))
                                .andExpect(jsonPath("$.profile.phone").value("+91 98765 43210"))
                                .andExpect(jsonPath("$.profile.bio").value("Updated filmmaker biography."));
        }

        @Test
        void profilePhotoUploadReplaceDeleteAndValidation() throws Exception {
                String token = registerAndGetToken("Photo User", "photo.user@loopiaz.com", "secret123");

                // Invalid extension / content rejected
                MockMultipartFile invalidTxt = new MockMultipartFile(
                                "file", "notes.txt", "text/plain", "not an image".getBytes());
                mockMvc.perform(multipart("/api/studio/profile/photo")
                                .file(invalidTxt)
                                .header("Authorization", "Bearer " + token))
                                .andExpect(status().isBadRequest())
                                .andExpect(jsonPath("$.success").value(false));

                // Spoofed .jpg with invalid magic bytes rejected
                MockMultipartFile spoofedJpg = new MockMultipartFile(
                                "file", "fake.jpg", "image/jpeg", "hello world text".getBytes());
                mockMvc.perform(multipart("/api/studio/profile/photo")
                                .file(spoofedJpg)
                                .header("Authorization", "Bearer " + token))
                                .andExpect(status().isBadRequest())
                                .andExpect(jsonPath("$.success").value(false));

                // Valid PNG upload succeeds and file is served
                byte[] pngBytes = new byte[] { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00,
                                0x0D };
                MockMultipartFile validPng = new MockMultipartFile("file", "headshot.png", "image/png", pngBytes);

                MvcResult uploadRes = mockMvc.perform(multipart("/api/studio/profile/photo")
                                .file(validPng)
                                .header("Authorization", "Bearer " + token))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.success").value(true))
                                .andReturn();

                String firstPhotoUrl = objectMapper.readTree(uploadRes.getResponse().getContentAsString())
                                .get("photoUrl").asText();
                assertTrue(firstPhotoUrl.startsWith("/uploads/profile-photos/"));

                mockMvc.perform(get(firstPhotoUrl))
                                .andExpect(status().isOk());

                // Replace with valid JPEG -> old file deleted, new file served
                byte[] jpgBytes = new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10 };
                MockMultipartFile validJpg = new MockMultipartFile("file", "newshot.jpg", "image/jpeg", jpgBytes);

                MvcResult replaceRes = mockMvc.perform(multipart("/api/studio/profile/photo")
                                .file(validJpg)
                                .header("Authorization", "Bearer " + token))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.success").value(true))
                                .andReturn();

                String secondPhotoUrl = objectMapper.readTree(replaceRes.getResponse().getContentAsString())
                                .get("photoUrl").asText();
                assertNotEquals(firstPhotoUrl, secondPhotoUrl);

                Path firstDiskPath = Paths.get("target/test-uploads/profile-photos",
                                firstPhotoUrl.substring("/uploads/profile-photos/".length()));
                assertFalse(Files.exists(firstDiskPath), "Replaced photo file should be removed from disk");

                // Delete photo -> clears photoUrl and deletes file
                mockMvc.perform(delete("/api/studio/profile/photo")
                                .header("Authorization", "Bearer " + token))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.photoUrl").value(""));

                Path secondDiskPath = Paths.get("target/test-uploads/profile-photos",
                                secondPhotoUrl.substring("/uploads/profile-photos/".length()));
                assertFalse(Files.exists(secondDiskPath), "Deleted photo file should be removed from disk");
        }

        @Test
        void freePageGalleryPortfolioAndCreditsEndToEnd() throws Exception {
                String tokenA = registerAndGetToken("User Alpha", "alpha@loopiaz.com", "pass1234");
                String tokenB = registerAndGetToken("User Beta", "beta@loopiaz.com", "pass1234");

                // 1. Free Page creation works once and rejects duplicates
                mockMvc.perform(post("/api/crew")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "name", "User Alpha",
                                                "department", "Director",
                                                "role", "DIRECTOR",
                                                "location", "Chennai",
                                                "languages", "Tamil, English"))))
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.success").value(true))
                                .andExpect(jsonPath("$.user.hasFreePage").value(true));

                mockMvc.perform(post("/api/crew")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "name", "User Alpha Duplicate",
                                                "department", "Director",
                                                "role", "DIRECTOR"))))
                                .andExpect(status().isConflict())
                                .andExpect(jsonPath("$.alreadyExists").value(true));

                // 2. Gallery photos: upload up to 5, reject 6th, delete one
                byte[] pngBytes = new byte[] { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D };
                Long firstPhotoId = null;
                for (int i = 0; i < 5; i++) {
                        MockMultipartFile photo = new MockMultipartFile("file", "still" + i + ".png", "image/png", pngBytes);
                        MvcResult res = mockMvc.perform(multipart("/api/studio/gallery")
                                        .file(photo)
                                        .header("Authorization", "Bearer " + tokenA))
                                        .andExpect(status().isCreated())
                                        .andExpect(jsonPath("$.count").value(i + 1))
                                        .andReturn();
                        if (i == 0) {
                                firstPhotoId = objectMapper.readTree(res.getResponse().getContentAsString())
                                                .get("photo").get("id").asLong();
                        }
                }
                MockMultipartFile sixthPhoto = new MockMultipartFile("file", "still6.png", "image/png", pngBytes);
                mockMvc.perform(multipart("/api/studio/gallery")
                                .file(sixthPhoto)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isBadRequest());

                mockMvc.perform(delete("/api/studio/gallery/" + firstPhotoId)
                                .header("Authorization", "Bearer " + tokenB))
                                .andExpect(status().isForbidden());

                mockMvc.perform(delete("/api/studio/gallery/" + firstPhotoId)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.count").value(4));

                // 3. Portfolio upload (PDF) + URL item + edit + delete
                MockMultipartFile pdfFile = new MockMultipartFile("file", "reel.pdf", "application/pdf", "%PDF-1.4\n".getBytes());
                MvcResult portRes = mockMvc.perform(multipart("/api/portfolio/upload")
                                .file(pdfFile)
                                .param("title", "Director Treatment")
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.item.itemType").value("DOCUMENT"))
                                .andReturn();
                long portId = objectMapper.readTree(portRes.getResponse().getContentAsString()).get("item").get("id").asLong();

                mockMvc.perform(put("/api/portfolio/" + portId)
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Updated Treatment"))))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.item.title").value("Updated Treatment"));

                mockMvc.perform(delete("/api/portfolio/" + portId)
                                .header("Authorization", "Bearer " + tokenB))
                                .andExpect(status().isForbidden());

                mockMvc.perform(delete("/api/portfolio/" + portId)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk());

                // 4. Film Credits CRUD
                MvcResult creditRes = mockMvc.perform(post("/api/credits")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "title", "Midnight Frame",
                                                "format", "Short film",
                                                "year", "2026",
                                                "role", "Director"))))
                                .andExpect(status().isCreated())
                                .andReturn();
                long creditId = objectMapper.readTree(creditRes.getResponse().getContentAsString()).get("credit").get("id").asLong();

                mockMvc.perform(put("/api/credits/" + creditId)
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Midnight Frame Cut", "role", "Director & Editor"))))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.credit.title").value("Midnight Frame Cut"));

                mockMvc.perform(delete("/api/credits/" + creditId)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk());
        }

        @Test
        void castingProjectsBriefsFilmsAndPlansEndToEnd() throws Exception {
                String tokenA = registerAndGetToken("Producer One", "producer1@loopiaz.com", "pass1234");
                String tokenB = registerAndGetToken("Actor Two", "actor2@loopiaz.com", "pass1234");

                // 1. Casting CRUD + apply
                MvcResult castRes = mockMvc.perform(post("/api/casting")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "title", "Lead Role for Neo Noir",
                                                "roleRequired", "Lead Actor",
                                                "department", "Actor",
                                                "location", "Bengaluru"))))
                                .andExpect(status().isCreated())
                                .andReturn();
                long castId = objectMapper.readTree(castRes.getResponse().getContentAsString()).get("castingCall").get("id").asLong();

                mockMvc.perform(put("/api/casting/" + castId)
                                .header("Authorization", "Bearer " + tokenB)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Hacked", "roleRequired", "X"))))
                                .andExpect(status().isForbidden());

                mockMvc.perform(put("/api/casting/" + castId)
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Lead Role Updated", "roleRequired", "Lead Actor"))))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.castingCall.title").value("Lead Role Updated"));

                mockMvc.perform(post("/api/casting/apply")
                                .header("Authorization", "Bearer " + tokenB)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("castingCallId", castId, "message", "Interested"))))
                                .andExpect(status().isCreated());

                mockMvc.perform(delete("/api/casting/" + castId)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk());

                // 2. Production Workspace Projects CRUD
                MvcResult projRes = mockMvc.perform(post("/api/projects")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Monsoon Noir", "status", "Draft"))))
                                .andExpect(status().isCreated())
                                .andReturn();
                long projId = objectMapper.readTree(projRes.getResponse().getContentAsString()).get("project").get("id").asLong();

                mockMvc.perform(put("/api/projects/" + projId)
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Monsoon Noir Final", "status", "Crew search"))))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.project.status").value("Crew search"));

                mockMvc.perform(delete("/api/projects/" + projId)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk());

                // 3. Crew Briefs send + receive + update + delete
                MvcResult crewRes = mockMvc.perform(post("/api/crew")
                                .header("Authorization", "Bearer " + tokenB)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("name", "Actor Two", "department", "Actor", "role", "ACTOR"))))
                                .andExpect(status().isCreated())
                                .andReturn();
                long crewIdB = objectMapper.readTree(crewRes.getResponse().getContentAsString()).get("crewMember").get("id").asLong();

                MvcResult briefRes = mockMvc.perform(post("/api/briefs")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                                "recipientCrewMemberId", crewIdB,
                                                "projectTitle", "Coastal Thriller",
                                                "department", "Actor"))))
                                .andExpect(status().isCreated())
                                .andReturn();
                long briefId = objectMapper.readTree(briefRes.getResponse().getContentAsString()).get("brief").get("id").asLong();

                mockMvc.perform(get("/api/briefs").header("Authorization", "Bearer " + tokenB))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.received[0].projectTitle").value("Coastal Thriller"));

                mockMvc.perform(delete("/api/briefs/" + briefId)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk());

                // 4. Plans: prevent simultaneous duplicate active plans in same category
                MvcResult planRes = mockMvc.perform(post("/api/plans/request")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("planCode", "CREATOR_PRO", "billingCycle", "monthly"))))
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.galleryPhotoLimit").value(50))
                                .andReturn();
                long planId = objectMapper.readTree(planRes.getResponse().getContentAsString()).get("request").get("id").asLong();

                mockMvc.perform(post("/api/plans/request")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("planCode", "CREATOR_PRO", "billingCycle", "threeMonths"))))
                                .andExpect(status().isConflict());

                mockMvc.perform(post("/api/plans/" + planId + "/cancel")
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.galleryPhotoLimit").value(5));

                // 5. Films CRUD
                MvcResult filmRes = mockMvc.perform(post("/api/films")
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Echoes of Rain", "language", "Tamil"))))
                                .andExpect(status().isCreated())
                                .andReturn();
                long filmId = objectMapper.readTree(filmRes.getResponse().getContentAsString()).get("film").get("id").asLong();

                mockMvc.perform(put("/api/films/" + filmId)
                                .header("Authorization", "Bearer " + tokenA)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("title", "Echoes of Rain (Director's Cut)"))))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.film.title").value("Echoes of Rain (Director's Cut)"));

                mockMvc.perform(delete("/api/films/" + filmId)
                                .header("Authorization", "Bearer " + tokenA))
                                .andExpect(status().isOk());
        }
}
