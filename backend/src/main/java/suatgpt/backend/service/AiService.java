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
import suatgpt.backend.model.User;
import suatgpt.backend.repository.ChatMessageRepository;
import suatgpt.backend.repository.UserRepository;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

@Service
public class AiService implements InitializingBean {

    private final ChatMessageRepository chatMessageRepository;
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
    private static final String DASHSCOPE_PUBLIC_BASE =
            "https://dashscope.aliyuncs.com/compatible-mode/v1";

    public AiService(ChatMessageRepository chatMessageRepository,
                     UserRepository userRepository,
                     RestTemplate restTemplate) {
        this.chatMessageRepository = chatMessageRepository;
        this.userRepository = userRepository;
        this.restTemplate = restTemplate;
    }

    /**
     * 启动时自动修正公网 Qwen Base URL
     */
    @Override
    public void afterPropertiesSet() {
        if (this.qwenPublicBaseUrl == null ||
                this.qwenPublicBaseUrl.isBlank() ||
                this.qwenPublicBaseUrl.contains("qwen.cloud") ||
                this.qwenPublicBaseUrl.contains("api.qwen.cloud")) {

            this.qwenPublicBaseUrl = DASHSCOPE_PUBLIC_BASE;
            System.out.println("AiService: Using DashScope public base URL");
        }
    }

    // ==========================
    // 普通同步调用
    // ==========================

    @Transactional
    public String processUserMessage(Long userId,
                                     String userMessage,
                                     String modelKey) {

        User user = userRepository.findById(userId)
                .orElseThrow(() ->
                        new RuntimeException("User not found with id: " + userId));

        chatMessageRepository.save(
                new ChatMessage(user, "USER", userMessage, LocalDateTime.now()));

        String aiResponse = callExternalAiApi(userMessage, modelKey);

        chatMessageRepository.save(
                new ChatMessage(user, "AI", aiResponse, LocalDateTime.now()));

        return aiResponse;
    }

    private String callExternalAiApi(String userContent, String modelKey) {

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

            case "qwen-public":
            default:
                baseUrl = qwenPublicBaseUrl;
                apiKey = qwenPublicApiKey;
                modelId = QWEN_PUBLIC_MODEL;
                break;
        }

        if (apiKey == null || apiKey.isBlank()) {
            return "AI服务未配置API Key，请检查环境变量。";
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(apiKey);

        Map<String, Object> requestBody = Map.of(
                "model", modelId,
                "messages", List.of(
                        Map.of("role", "user", "content", userContent)
                ),
                "temperature", 0.7
        );

        try {
            ResponseEntity<JsonNode> response =
                    restTemplate.postForEntity(
                            baseUrl + "/chat/completions",
                            new HttpEntity<>(requestBody, headers),
                            JsonNode.class
                    );

            if (response.getStatusCode().is2xxSuccessful()
                    && response.getBody() != null) {

                return response.getBody()
                        .path("choices")
                        .get(0)
                        .path("message")
                        .path("content")
                        .asText("");
            }

        } catch (RestClientException e) {
            System.err.println("AI调用失败: " + e.getMessage());
            return "AI服务调用失败，请检查网络或API Key。";
        }

        return "AI未返回有效响应。";
    }

    // ==========================
    // 流式调用
    // ==========================

    public void streamProcessUserMessage(Long userId,
                                         String userMessage,
                                         String modelKey,
                                         SseEmitter emitter) {

        User user = userRepository.findById(userId)
                .orElseThrow(() ->
                        new RuntimeException("User not found"));

        chatMessageRepository.save(
                new ChatMessage(user, "USER", userMessage, LocalDateTime.now()));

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

        String escapedMessage = userMessage
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n");

        String jsonRequest = String.format(
                "{\"model\":\"%s\",\"messages\":[{\"role\":\"user\",\"content\":\"%s\"}],\"stream\":true}",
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
                HttpResponse<InputStream> response =
                        httpClient.send(request,
                                HttpResponse.BodyHandlers.ofInputStream());

                try (BufferedReader reader =
                             new BufferedReader(
                                     new InputStreamReader(
                                             response.body(),
                                             StandardCharsets.UTF_8))) {

                    String line;
                    while ((line = reader.readLine()) != null) {

                        if (line.startsWith("data: ")) {
                            String data = line.substring(6).trim();

                            if ("[DONE]".equals(data)) break;

                            JsonNode node =
                                    objectMapper.readTree(data);

                            String chunk =
                                    node.path("choices")
                                            .get(0)
                                            .path("delta")
                                            .path("content")
                                            .asText("");

                            emitter.send(chunk);
                            fullResponse.append(chunk);
                        }
                    }
                }

                chatMessageRepository.save(
                        new ChatMessage(user,
                                "AI",
                                fullResponse.toString(),
                                LocalDateTime.now()));

                emitter.complete();

            } catch (Exception e) {
                emitter.completeWithError(e);
            }
        });
    }

    // ==========================
    // 查询接口
    // ==========================

    public List<ChatMessage> getChatHistory(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() ->
                        new RuntimeException("User not found"));
        return chatMessageRepository
                .findByUserOrderByTimestampAsc(user);
    }

    /**
     * 用于知识库训练的数据获取接口
     */
    public List<ChatMessage> getAllChatHistory() {
        return chatMessageRepository.findAll();
    }

    // ==========================
    // 诊断接口
    // ==========================

    public String qwenPublicBaseUrl() { return qwenPublicBaseUrl; }
    public String qwenInternalBaseUrl() { return qwenInternalBaseUrl; }
    public String deepseekBaseUrl() { return deepseekBaseUrl; }
}
