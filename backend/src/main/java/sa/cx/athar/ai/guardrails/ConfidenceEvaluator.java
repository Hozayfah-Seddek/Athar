package sa.cx.athar.ai.guardrails;

import org.springframework.ai.document.Document;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;

import java.util.List;

/** Gate before generation: answer only if the best bylaw match clears athar.ai.confidence-threshold (cosine). */
@Component
@ConditionalOnAiEnabled
public class ConfidenceEvaluator {

    private final double threshold;

    public ConfidenceEvaluator(ModelClientProperties props) {
        this.threshold = props.confidenceThreshold();
    }

    public boolean isConfident(List<Document> matches) {
        return matches.stream()
                .map(Document::getScore)
                .anyMatch(score -> score != null && score >= threshold);
    }

    /** Only matches above threshold may be used as grounding context. */
    public List<Document> confidentOnly(List<Document> matches) {
        return matches.stream().filter(d -> d.getScore() != null && d.getScore() >= threshold).toList();
    }
}
