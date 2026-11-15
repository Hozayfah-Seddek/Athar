package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "activity")
@Getter
@Setter
@NoArgsConstructor
public class Activity {

    public enum Type { EVENT, WORKSHOP, VOLUNTEER }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String titleAr;

    @Enumerated(EnumType.STRING)
    private Type type;

    private Instant startsAt;
    private int points;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
