package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "support_ticket_message")
@Getter
@Setter
@NoArgsConstructor
public class SupportTicketMessage {

    public enum SenderType { MEMBER, STAFF }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "ticket_id", nullable = false)
    private UUID ticketId;

    @Enumerated(EnumType.STRING)
    @Column(name = "sender_type", nullable = false, length = 16)
    private SenderType senderType;

    @Column(name = "sender_id")
    private UUID senderId;

    @Column(name = "sender_name_ar", nullable = false, length = 160)
    private String senderNameAr;

    /** Never store raw text here — always NoteRedactor output. */
    @Column(name = "body_redacted", nullable = false)
    private String bodyRedacted;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;
}
