package sa.cx.athar.event;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * In-process event bus over Spring's ApplicationEventPublisher.
 * ponytail: in-JVM only; move to an outbox table + poller if events must survive restarts or span instances.
 */
@Component
@RequiredArgsConstructor
public class AtharEventBus {

    private final ApplicationEventPublisher publisher;

    public void publish(AtharEvent event) {
        publisher.publishEvent(event);
    }
}
