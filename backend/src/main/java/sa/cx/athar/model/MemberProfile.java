package sa.cx.athar.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/**
 * PDPL-gated expertise profile stored in V3 {@code member_profile}.
 * Maps only the directory-consent subset; JSONB and impact columns stay untouched for Phase 2.
 */
@Entity
@Table(name = "member_profile")
@Getter
@Setter
@NoArgsConstructor
public class MemberProfile {

    @Id
    private UUID memberId;

    private String bioAr;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(columnDefinition = "text[]")
    private String[] specialties = new String[0];

    private boolean showInDirectory;

    @Column(name = "is_speaker_available")
    private boolean speakerAvailable;

    private Instant updatedAt;
}
