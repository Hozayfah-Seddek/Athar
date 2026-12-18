package sa.cx.athar.ai.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.ChatRequestDTO;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.guardrails.ChatRateLimiter;
import sa.cx.athar.ai.rag.BylawDocumentLoader;
import sa.cx.athar.ai.skill.SkillDispatcher;

import java.util.List;

/**
 * REST controller for Athar AI Assistant.
 * Routes chat requests through SkillDispatcher (Zero-PII filter -> RateLimit -> IntentClassifier -> Skill).
 * Provides admin management endpoints for bylaws inspection and vector reindexing.
 */
@Slf4j
@RestController
@RequestMapping("/api/ai")
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class AiAssistantController {

    private final SkillDispatcher dispatcher;
    private final BylawDocumentLoader bylaws;
    private final ChatRateLimiter rateLimiter;

    @PostMapping("/chat")
    public ChatResponseDTO chat(@Valid @RequestBody ChatRequestDTO req,
                                Authentication auth,
                                HttpServletRequest request) {
        String clientIp = extractClientIp(request);
        if (rateLimiter != null && !rateLimiter.tryAcquire(clientIp)) {
            log.warn("Rate limit exceeded for client IP: {}", clientIp);
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many requests. Please wait a moment before trying again.");
        }
        if (Boolean.TRUE.equals(req.escalate())) {
            return dispatcher.escalate(req.message(), auth, req.requesterName(), req.requesterEmail(), req.department());
        }
        return dispatcher.dispatch(req.message(), auth, req.requesterName(), req.requesterEmail());
    }

    public record UpdateBylawRequest(@NotBlank @Size(max = 50000) String content) {}

    @GetMapping("/admin/bylaws")
    public List<BylawDocumentLoader.BylawSummary> listBylaws() {
        return bylaws.summaries();
    }

    @GetMapping("/admin/bylaws/{file}")
    public BylawDocumentLoader.BylawContent getBylaw(@PathVariable String file) {
        return bylaws.getContent(file)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Bylaw file not found"));
    }

    @PutMapping("/admin/bylaws/{file}")
    public BylawDocumentLoader.BylawUpdateResult updateBylaw(@PathVariable String file,
                                                             @Valid @RequestBody UpdateBylawRequest req) {
        return bylaws.updateContent(file, req.content())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Bylaw file not found"));
    }

    public record ReindexResult(boolean indexed) {}

    @PostMapping("/admin/bylaws/reindex")
    public ReindexResult reindex() {
        return new ReindexResult(bylaws.reindexNow());
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String remoteAddr = request.getRemoteAddr();
        if (isTrustedProxy(remoteAddr)) {
            String forwarded = resolveForwardedIp(request.getHeader("X-Forwarded-For"));
            if (forwarded != null) {
                return forwarded;
            }
        }
        return (remoteAddr != null && !remoteAddr.isBlank()) ? remoteAddr : "unknown";
    }

    private String resolveForwardedIp(String xForwardedFor) {
        if (xForwardedFor == null || xForwardedFor.isBlank()) {
            return null;
        }
        String[] ips = xForwardedFor.split(",");
        String clientIp = findLastUntrustedIp(ips);
        return clientIp != null ? clientIp : findFirstNonBlankIp(ips);
    }

    private String findLastUntrustedIp(String[] ips) {
        for (int i = ips.length - 1; i >= 0; i--) {
            String ip = ips[i].trim();
            if (!ip.isBlank() && !isTrustedProxy(ip)) {
                return ip;
            }
        }
        return null;
    }

    private String findFirstNonBlankIp(String[] ips) {
        for (String ip : ips) {
            String candidate = ip.trim();
            if (!candidate.isBlank()) {
                return candidate;
            }
        }
        return null;
    }

    private boolean isTrustedProxy(String ip) {
        if (ip == null || ip.isBlank()) return false;
        return ip.equals("127.0.0.1") || ip.equals("0:0:0:0:0:0:0:1") || ip.equals("localhost")
                || ip.startsWith("10.") || ip.startsWith("192.168.")
                || ip.matches("^172\\.(1[6-9]|2\\d|3[0-1])\\..*");
    }
}
