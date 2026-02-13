package suatgpt.backend.controller;

import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import suatgpt.backend.model.ChatMessage;
import suatgpt.backend.model.User;
import suatgpt.backend.repository.UserRepository;
import suatgpt.backend.service.AiService;
import suatgpt.backend.service.DiaryAgentService;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * AI 交互控制器（最终合并版）
 * 包含：
 * - 普通聊天
 * - 流式聊天
 * - 日记Agent拦截
 * - 日记下载
 * - 聊天历史
 * - 管理员数据导出
 * - AI模型连通性测试
 */
@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final AiService aiService;
    private final UserRepository userRepository;
    private final DiaryAgentService diaryAgentService;

    public AiController(AiService aiService,
                        UserRepository userRepository,
                        DiaryAgentService diaryAgentService) {
        this.aiService = aiService;
        this.userRepository = userRepository;
        this.diaryAgentService = diaryAgentService;
    }

    // ===== DTO =====

    public record ChatRequest(String message, String modelKey) {}
    public record MessageResponse(String sender, String content, LocalDateTime timestamp) {}

    // ============================================================
    // 普通聊天接口（包含Agent指令拦截）
    // ============================================================

    @PostMapping("/chat")
    public ResponseEntity<MessageResponse> chat(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody ChatRequest request) {

        if (request.message() == null || request.message().trim().isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(new MessageResponse("AI", "消息内容不能为空。", LocalDateTime.now()));
        }

        User user = getUser(userDetails);
        String userMsg = request.message();

        // 🤖 Agent拦截：生成日记
        if (userMsg.contains("写日记") || userMsg.contains("生成日记")) {
            try {
                String context = diaryAgentService.getTodayContext(user);
                String prompt = "请作为个人秘书，根据以下对话记录生成一份 Markdown 日记：\n\n" + context;

                String aiDiary = aiService.processUserMessage(user.getId(), prompt, request.modelKey());
                String path = diaryAgentService.saveDiaryToDisk(aiDiary);

                return ResponseEntity.ok(
                        new MessageResponse("AI",
                                "✅ 智能体任务已完成。\n日记已保存至：" + path +
                                        "\n可通过 /api/ai/diary/download/{filename} 下载。",
                                LocalDateTime.now())
                );

            } catch (IOException e) {
                return ResponseEntity.status(500)
                        .body(new MessageResponse("AI",
                                "日记生成失败：" + e.getMessage(),
                                LocalDateTime.now()));
            }
        }

        // 默认普通对话
        String aiResponse = aiService.processUserMessage(user.getId(), userMsg, request.modelKey());
        return ResponseEntity.ok(new MessageResponse("AI", aiResponse, LocalDateTime.now()));
    }

    // ============================================================
    // 流式聊天
    // ============================================================

    @PostMapping(value = "/chat/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamChat(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody ChatRequest request) {

        SseEmitter emitter = new SseEmitter(180000L);
        User user = getUser(userDetails);

        if (request.message() == null || request.message().trim().isEmpty()) {
            try {
                emitter.send("消息内容不能为空");
                emitter.complete();
            } catch (Exception ignored) {}
            return emitter;
        }

        try {
            aiService.streamProcessUserMessage(
                    user.getId(),
                    request.message(),
                    request.modelKey(),
                    emitter
            );
        } catch (Exception e) {
            emitter.completeWithError(e);
        }

        return emitter;
    }

    // ============================================================
    // 聊天历史
    // ============================================================

    @GetMapping("/history")
    public ResponseEntity<List<MessageResponse>> getHistory(
            @AuthenticationPrincipal UserDetails userDetails) {

        User user = getUser(userDetails);

        List<MessageResponse> history = aiService.getChatHistory(user.getId())
                .stream()
                .map(msg -> new MessageResponse(
                        msg.getSender(),
                        msg.getContent(),
                        msg.getTimestamp()))
                .collect(Collectors.toList());

        return ResponseEntity.ok(history);
    }

    // ============================================================
    // 日记下载接口
    // ============================================================

    @GetMapping("/diary/download/{filename}")
    public ResponseEntity<Resource> downloadDiary(@PathVariable String filename) {

        try {
            Path filePath = Paths.get("./my_diaries/")
                    .resolve(filename)
                    .normalize(); // 防止路径穿越攻击

            Resource resource = new UrlResource(filePath.toUri());

            if (resource.exists() && resource.isReadable()) {
                return ResponseEntity.ok()
                        .contentType(MediaType.APPLICATION_OCTET_STREAM)
                        .header(HttpHeaders.CONTENT_DISPOSITION,
                                "attachment; filename=\"" + resource.getFilename() + "\"")
                        .body(resource);
            }

            return ResponseEntity.notFound().build();

        } catch (Exception e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    // ============================================================
    // 管理员导出全量聊天记录（用于微调 / 知识库）
    // ============================================================

    @GetMapping("/admin/all-messages")
    public ResponseEntity<List<ChatMessage>> getAllMessagesForTraining(
            @AuthenticationPrincipal UserDetails userDetails) {

        User user = getUser(userDetails);

        if (!"ADMIN".equals(user.getRole())) {
            return ResponseEntity.status(403).build();
        }

        return ResponseEntity.ok(aiService.getAllChatHistory());
    }

    // ============================================================
    // AI模型连通性测试
    // ============================================================

    @GetMapping("/test")
    public ResponseEntity<?> testAiConnection(
            @RequestParam(required = false, defaultValue = "qwen-public") String modelKey) {

        String baseUrl = switch (modelKey) {
            case "qwen-internal" -> aiService.qwenInternalBaseUrl();
            case "deepseek" -> aiService.deepseekBaseUrl();
            default -> aiService.qwenPublicBaseUrl();
        };

        Map<String, Object> result = new HashMap<>();
        result.put("modelKey", modelKey);
        result.put("baseUrl", baseUrl);

        try {
            URI uri = new URI(baseUrl);
            String host = uri.getHost();
            int port = uri.getPort() == -1
                    ? ("https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80)
                    : uri.getPort();

            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(host, port), 5000);
                result.put("tcpConnect", true);
            } catch (Exception e) {
                result.put("tcpConnect", false);
                result.put("error", e.getMessage());
            }

            return ResponseEntity.ok(result);

        } catch (Exception ex) {
            return ResponseEntity.status(500).body(ex.getMessage());
        }
    }

    // ============================================================
    // 用户获取（支持匿名兜底）
    // ============================================================

    private User getUser(UserDetails userDetails) {

        if (userDetails != null) {
            return userRepository.findByUsername(userDetails.getUsername())
                    .orElseThrow(() -> new RuntimeException("用户不存在"));
        }

        // 匿名用户兜底
        return userRepository.findByUsername("anonymous")
                .orElseGet(() -> {
                    User u = new User();
                    u.setUsername("anonymous");
                    u.setPassword("anonymous-nopass");
                    u.setRole("ANONYMOUS");
                    return userRepository.save(u);
                });
    }
}
