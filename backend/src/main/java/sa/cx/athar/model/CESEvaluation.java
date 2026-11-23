package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Customer Effort Score pulse (1 = very hard, 7 = very easy). */
@Entity
@Table(name = "ces_evaluation")
@Getter
@Setter
@NoArgsConstructor
public class CESEvaluation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "member_id")
    private Member member;

    private String touchpoint;
    private short score;
    private String comment;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
