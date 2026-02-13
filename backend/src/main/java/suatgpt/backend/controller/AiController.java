
package suatgpt.backend.controller;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import suatgpt.backend.model.ChatMessage;
import suatgpt.backend.model.ChatSession;
import suatgpt.backend.model.User;
import suatgpt.backend.repository.ChatMessageRepository;
import suatgpt.backend.repository.ChatSessionRepository;
import suatgpt.backend.repository.UserRepository;
import suatgpt.backend.service.AiService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final AiService aiService;
    private final UserRepository userRepository;
    private final ChatSessionRepository sessionRepository;
    private final ChatMessageRepository messageRepository;

    public AiController(AiService aiService, 
                        UserRepository userRepository,
                        ChatSessionRepository sessionRepository,
                        ChatMessageRepository messageRepository) {
        this.aiService = aiService;
        this.userRepository = userRepository;
        this.sessionRepository = sessionRepository;
        this.messageRepository = messageRepository;
    }

    public record ChatRequest(String message, String modelKey, Long sessionId) {}
    public record CreateSessionRequest(String title) {}
    public record SessionResponse(Long id, String title, LocalDateTime createdAt) {}
    public record MessageResponse(String sender, String content, LocalDateTime timestamp) {}

    @GetMapping("/sessions")
    public ResponseEntity<List<SessionResponse>> getSessions(@AuthenticationPrincipal UserDetails userDetails) {
        User user = getUser(userDetails);
        List<SessionResponse> sessions = sessionRepository.findByUserOrderByCreatedAtDesc(user).stream()
                .map(s -> new SessionResponse(s.getId(), s.getTitle(), s.getCreatedAt()))
                .collect(Collectors.toList());
        return ResponseEntity.ok(sessions);
    }

    @PostMapping("/sessions")
    public ResponseEntity<SessionResponse> createSession(@AuthenticationPrincipal UserDetails userDetails, @RequestBody CreateSessionRequest body) {
        User user = getUser(userDetails);
        ChatSession session = new ChatSession(user, body.title());
        ChatSession saved = sessionRepository.save(session);
        return ResponseEntity.ok(new SessionResponse(saved.getId(), saved.getTitle(), saved.getCreatedAt()));
    }

    @GetMapping("/history/{sessionId}")
    public ResponseEntity<List<MessageResponse>> getSessionHistory(@PathVariable Long sessionId) {
        List<MessageResponse> messages = messageRepository.findBySessionIdOrderByTimestampAsc(sessionId).stream()
                .map(m -> new MessageResponse(m.getSender(), m.getContent(), m.getTimestamp()))
                .collect(Collectors.toList());
        return ResponseEntity.ok(messages);
    }

    @PostMapping(value = "/chat/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamChat(@AuthenticationPrincipal UserDetails userDetails, @RequestBody ChatRequest request) {
        SseEmitter emitter = new SseEmitter(180000L);
        User user = getUser(userDetails);

        try {
            aiService.streamProcessWithSession(
                    user,
                    request.sessionId(),
                    request.message(),
                    request.modelKey(),
                    emitter
            );
        } catch (Exception e) {
            emitter.completeWithError(e);
        }
        return emitter;
    }

    private User getUser(UserDetails userDetails) {
        return userRepository.findByUsername(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("User not found"));
    }
}
