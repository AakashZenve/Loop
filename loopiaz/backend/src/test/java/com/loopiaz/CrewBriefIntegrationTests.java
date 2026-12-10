package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_brief_tests;DB_CLOSE_DELAY=-1",
        "loopiaz.upload.dir=target/test-uploads-briefs",
        "loopiaz.mail.mode=staging",
        "loopiaz.ratelimit.api-rpm=1000",
        "loopiaz.ratelimit.auth-rpm=1000"
})
@SuppressWarnings("null")
class CrewBriefIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private JsonNode registerUser(String name, String email) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", name,
                                "email", email,
                                "password", "StrongPass123!",
                                "consentAccepted", true))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    @Test
    void briefSendAcceptAndTwoWayRepliesWorkEndToEnd() throws Exception {
        JsonNode senderAuth = registerUser("Sender Producer", "sender_" + System.nanoTime() + "@loopiaz.com");
        JsonNode receiverAuth = registerUser("Receiver DP", "receiver_" + System.nanoTime() + "@loopiaz.com");
        JsonNode outsiderAuth = registerUser("Outsider User", "outsider_" + System.nanoTime() + "@loopiaz.com");

        String senderToken = senderAuth.get("token").asText();
        String receiverToken = receiverAuth.get("token").asText();
        String outsiderToken = outsiderAuth.get("token").asText();
        long receiverId = receiverAuth.get("user").get("id").asLong();

        // 1. Sender sends brief 1 and brief 2 to receiver
        MvcResult send1 = mockMvc.perform(post("/api/briefs")
                        .header("Authorization", "Bearer " + senderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "recipientUserId", receiverId,
                                "recipientName", "Receiver DP",
                                "projectTitle", "Monsoon Noir",
                                "department", "Cinematographer",
                                "details", "Looking for DP for 15-day schedule"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.brief.status").value("SENT"))
                .andReturn();
        long brief1Id = objectMapper.readTree(send1.getResponse().getContentAsString()).get("brief").get("id").asLong();

        MvcResult send2 = mockMvc.perform(post("/api/briefs")
                        .header("Authorization", "Bearer " + senderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "recipientUserId", receiverId,
                                "recipientName", "Receiver DP",
                                "projectTitle", "Separate Project",
                                "department", "Cinematographer"))))
                .andExpect(status().isCreated())
                .andReturn();
        long brief2Id = objectMapper.readTree(send2.getResponse().getContentAsString()).get("brief").get("id").asLong();

        // 2. Receiver sees both in received; sender sees both in sent
        mockMvc.perform(get("/api/briefs").header("Authorization", "Bearer " + receiverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.received.length()").value(2));

        // 3. Replies rejected before acceptance
        mockMvc.perform(post("/api/briefs/" + brief1Id + "/replies")
                        .header("Authorization", "Bearer " + receiverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Before accept"))))
                .andExpect(status().isBadRequest());

        // 4. Outsider cannot accept or reply
        mockMvc.perform(put("/api/briefs/" + brief1Id)
                        .header("Authorization", "Bearer " + outsiderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "ACCEPTED"))))
                .andExpect(status().isForbidden());

        // 5. Receiver accepts brief 1 (idempotent)
        mockMvc.perform(put("/api/briefs/" + brief1Id)
                        .header("Authorization", "Bearer " + receiverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "ACCEPTED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.brief.status").value("ACCEPTED"));

        mockMvc.perform(put("/api/briefs/" + brief1Id)
                        .header("Authorization", "Bearer " + receiverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "ACCEPTED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.brief.status").value("ACCEPTED"));

        // 6. Empty reply rejected & outsider reply rejected
        mockMvc.perform(post("/api/briefs/" + brief1Id + "/replies")
                        .header("Authorization", "Bearer " + receiverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "   "))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/briefs/" + brief1Id + "/replies")
                        .header("Authorization", "Bearer " + outsiderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Intruder"))))
                .andExpect(status().isForbidden());

        // 7. Exchange 5 consecutive replies between receiver and sender
        for (int i = 1; i <= 5; i++) {
            String token = (i % 2 == 1) ? receiverToken : senderToken;
            mockMvc.perform(post("/api/briefs/" + brief1Id + "/replies")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("message", "Reply #" + i))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.brief.replies.length()").value(i));
        }

        // 8. Verify brief 1 has 5 chronological replies and brief 2 has 0 replies
        MvcResult senderInbox = mockMvc.perform(get("/api/briefs")
                        .header("Authorization", "Bearer " + senderToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode sentArr = objectMapper.readTree(senderInbox.getResponse().getContentAsString()).get("sent");
        JsonNode b1 = null;
        JsonNode b2 = null;
        for (JsonNode item : sentArr) {
            if (item.get("id").asLong() == brief1Id) b1 = item;
            if (item.get("id").asLong() == brief2Id) b2 = item;
        }
        assertNotNull(b1);
        assertNotNull(b2);
        assertEquals("ACCEPTED", b1.get("status").asText());
        assertEquals(5, b1.get("replies").size());
        assertEquals("Reply #1", b1.get("replies").get(0).get("message").asText());
        assertEquals("Reply #5", b1.get("replies").get(4).get("message").asText());
        assertEquals(0, b2.get("replies").size());

        long reply1Id = b1.get("replies").get(0).get("id").asLong(); // Receiver's reply
        long reply2Id = b1.get("replies").get(1).get("id").asLong(); // Sender's reply

        // 9. Sender edits own reply (reply2); receiver cannot edit sender's reply
        mockMvc.perform(put("/api/briefs/" + brief1Id + "/replies/" + reply2Id)
                        .header("Authorization", "Bearer " + receiverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Hijack"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/briefs/" + brief1Id + "/replies/" + reply2Id)
                        .header("Authorization", "Bearer " + senderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "   "))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/briefs/" + brief1Id + "/replies/" + reply2Id)
                        .header("Authorization", "Bearer " + senderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Reply #2 (updated)"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply.message").value("Reply #2 (updated)"))
                .andExpect(jsonPath("$.reply.edited").value(true))
                .andExpect(jsonPath("$.brief.replies[1].message").value("Reply #2 (updated)"));

        // 10. Receiver deletes own reply (reply1); sender cannot delete receiver's reply
        mockMvc.perform(delete("/api/briefs/" + brief1Id + "/replies/" + reply1Id)
                        .header("Authorization", "Bearer " + senderToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/briefs/" + brief1Id + "/replies/" + reply1Id)
                        .header("Authorization", "Bearer " + receiverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply.deleted").value(true))
                .andExpect(jsonPath("$.reply.message").value(""))
                .andExpect(jsonPath("$.brief.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.brief.replies.length()").value(5));

        // Deleted reply cannot be edited
        mockMvc.perform(put("/api/briefs/" + brief1Id + "/replies/" + reply1Id)
                        .header("Authorization", "Bearer " + receiverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Restore attempt"))))
                .andExpect(status().isBadRequest());

        // 11. Both participants can continue exchanging replies after edit & delete
        mockMvc.perform(post("/api/briefs/" + brief1Id + "/replies")
                        .header("Authorization", "Bearer " + senderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Reply #6"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.brief.replies.length()").value(6));
    }
}
