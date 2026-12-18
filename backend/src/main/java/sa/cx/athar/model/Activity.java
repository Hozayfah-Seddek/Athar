package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "activity")
@Getter
@Setter
@NoArgsConstructor
public class Activity {

    public enum Type { EVENT, WORKSHOP, VOLUNTEER }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String titleAr;

    @Enumerated(EnumType.STRING)
    private Type type;

    private Instant startsAt;
    private int basePriceHalalas;
    private int points;
    private int minLevel = 1;
    private String checkinToken;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
