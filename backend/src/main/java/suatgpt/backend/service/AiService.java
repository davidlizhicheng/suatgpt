
package suatgpt.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import suatgpt.backend.model.ChatMessage;
import suatgpt.backend.model.ChatSession;
import suatgpt.backend.model.User;
import suatgpt.backend.repository.ChatMessageRepository;
import suatgpt.backend.repository.ChatSessionRepository;
import suatgpt.backend.repository.UserRepository;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

@Service
public class AiService implements InitializingBean {

    private final ChatMessageRepository chatMessageRepository;
    private final ChatSessionRepository chatSessionRepository;
    private final UserRepository userRepository;
    private final RestTemplate restTemplate;
    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${ai.qwen-public.base-url}")
    private String qwenPublicBaseUrl;
    @Value("${ai.qwen-public.api-key}")
    private String qwenPublicApiKey;

    @Value("${ai.qwen-internal.base-url}")
    private String qwenInternalBaseUrl;
    @Value("${ai.qwen-internal.api-key}")
    private String qwenInternalApiKey;

    @Value("${ai.deepseek.base-url}")
    private String deepseekBaseUrl;
    @Value("${ai.deepseek.api-key}")
    private String deepseekApiKey;

    private static final String QWEN_INTERNAL_MODEL = "Qwen3-30B-A3B";
    private static final String QWEN_PUBLIC_MODEL = "qwen-plus";
    private static final String DASHSCOPE_PUBLIC_BASE = "https://dashscope.aliyuncs.com/compatible-mode/v1";

    public AiService(ChatMessageRepository chatMessageRepository,
                     ChatSessionRepository chatSessionRepository,
                     UserRepository userRepository,
                     RestTemplate restTemplate) {
        this.chatMessageRepository = chatMessageRepository;
        this.chatSessionRepository = chatSessionRepository;
        this.userRepository = userRepository;
        this.restTemplate = restTemplate;
    }

    @Override
    public void afterPropertiesSet() {
        if (this.qwenPublicBaseUrl == null || this.qwenPublicBaseUrl.isBlank() || this.qwenPublicBaseUrl.contains("qwen.cloud")) {
            this.qwenPublicBaseUrl = DASHSCOPE_PUBLIC_BASE;
        }
    }

    @Transactional
    public void streamProcessWithSession(User user,
                                         Long sessionId,
                                         String userMessage,
                                         String modelKey,
                                         SseEmitter emitter) {

        ChatSession session = chatSessionRepository.findById(sessionId)
                .orElseThrow(() -> new RuntimeException("Session not found with id: " + sessionId));

        chatMessageRepository.save(new ChatMessage(session, "USER", userMessage));

        String baseUrl;
        String apiKey;
        String modelId;

        switch (modelKey) {
            case "qwen-internal":
                baseUrl = qwenInternalBaseUrl;
                apiKey = qwenInternalApiKey;
                modelId = QWEN_INTERNAL_MODEL;
                break;
            case "deepseek":
                baseUrl = deepseekBaseUrl;
                apiKey = deepseekApiKey;
                modelId = "deepseek-r1-0528-w8a8";
                break;
            default:
                baseUrl = qwenPublicBaseUrl;
                apiKey = qwenPublicApiKey;
                modelId = QWEN_PUBLIC_MODEL;
        }

        String escapedMessage = userMessage.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
        String jsonRequest = String.format(
                "{\"model\":\"%s\",\"messages\":[{\"role\":\"user\",\"content\":\"%s\"}],\"stream\":true,\"temperature\":0.7}",
                modelId, escapedMessage);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/chat/completions"))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(jsonRequest))
                .build();

        StringBuilder fullResponse = new StringBuilder();

        CompletableFuture.runAsync(() -> {
            try {
                HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());

                try (BufferedReader reader = new BufferedReader(new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        if (line.startsWith("data: ")) {
                            String data = line.substring(6).trim();
                            if ("[DONE]".equals(data)) break;
                            JsonNode node = objectMapper.readTree(data);
                            String chunk = node.path("choices").get(0).path("delta").path("content").asText("");
                            if (!chunk.isEmpty()) {
                                emitter.send(chunk);
                                fullResponse.append(chunk);
                            }
                        }
                    }
                }
                chatMessageRepository.save(new ChatMessage(session, "AI", fullResponse.toString()));
                emitter.complete();
            } catch (Exception e) {
                emitter.completeWithError(e);
            }
        });
    }

    private String callExternalAiApi(String userContent, String modelKey) {
        // 保持同步调用逻辑
        return "Not implemented in streaming focus";
    }
}
