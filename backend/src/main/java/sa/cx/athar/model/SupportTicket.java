package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "support_ticket")
@Getter
@Setter
@NoArgsConstructor
public class SupportTicket {

    public enum Department { MEMBERSHIP, FINANCE, EVENTS, LEGAL }

    public enum Status { OPEN, IN_PROGRESS, CLOSED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    private Department department;

    private String intent;

    /** Never store raw user text here — only PrivacyFilter output. */
    private String questionRedacted;

    @Enumerated(EnumType.STRING)
    private Status status = Status.OPEN;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
