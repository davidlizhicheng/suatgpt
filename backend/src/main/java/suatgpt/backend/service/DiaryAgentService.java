// src/main/java/suatgpt/backend/service/DiaryAgentService.java
package suatgpt.backend.service;

import org.springframework.stereotype.Service;
import suatgpt.backend.model.User;
import suatgpt.backend.repository.ChatMessageRepository;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.stream.Collectors;

@Service
public class DiaryAgentService {

    private final ChatMessageRepository chatMessageRepository;
    // 默认保存在项目根目录下的 my_diaries 文件夹
    private static final String DIARY_DIR = "./my_diaries/";

    public DiaryAgentService(ChatMessageRepository chatMessageRepository) {
        this.chatMessageRepository = chatMessageRepository;
    }

    /**
     * 获取用户今日的聊天内容作为日记素材
     */
    public String getTodayContext(User user) {
        return chatMessageRepository.findByUserOrderByTimestampAsc(user).stream()
                .filter(msg -> msg.getTimestamp().toLocalDate().isEqual(LocalDate.now()))
                .map(msg -> msg.getSender() + ": " + msg.getContent())
                .collect(Collectors.joining("\n"));
    }

    /**
     * 将 AI 生成的内容写入本地磁盘
     */
    public String saveDiaryToDisk(String diaryContent) throws IOException {
        Path dirPath = Paths.get(DIARY_DIR);
        if (!Files.exists(dirPath)) {
            Files.createDirectories(dirPath);
        }

        String fileName = "diary_" + LocalDate.now() + ".md";
        Path filePath = dirPath.resolve(fileName);

        Files.writeString(filePath, diaryContent);
        return filePath.toAbsolutePath().toString();
    }
}