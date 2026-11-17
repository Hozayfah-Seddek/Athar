package sa.cx.athar.ai.guardrails;

import org.springframework.ai.document.Document;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;

import java.util.ArrayList;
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
        if (matches == null || matches.isEmpty()) {
            return false;
        }
        for (Document d : matches) {
            if (d != null && d.getScore() != null && d.getScore() >= threshold) {
                return true;
            }
        }
        return false;
    }

    /** Only matches above threshold may be used as grounding context. */
    public List<Document> confidentOnly(List<Document> matches) {
        if (matches == null || matches.isEmpty()) {
            return List.of();
        }
        List<Document> result = new ArrayList<>();
        for (Document d : matches) {
            if (d != null && d.getScore() != null && d.getScore() >= threshold) {
                result.add(d);
            }
        }
        return List.copyOf(result);
    }
}
