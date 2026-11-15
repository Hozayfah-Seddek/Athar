package sa.cx.athar.ai.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;

import java.lang.annotation.*;

/**
 * Put on every bean in sa.cx.athar.ai. With athar.ai.enabled=false none of them exist,
 * and nothing in the core packages references them, so the platform boots unchanged.
 */
@Target({ElementType.TYPE, ElementType.METHOD})
@Retention(RetentionPolicy.RUNTIME)
@Documented
@ConditionalOnProperty(name = "athar.ai.enabled", havingValue = "true")
public @interface ConditionalOnAiEnabled {}
