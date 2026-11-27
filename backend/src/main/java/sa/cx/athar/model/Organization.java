package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "organization")
@Getter
@Setter
@NoArgsConstructor
public class Organization {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String companyName;
    private String unifiedNumber;
    private String representativeName;
    private String representativeMobile;
    private Short cxMaturityScore;
    private String descriptionAr;
    private String websiteUrl;
    private String productsSummaryAr;
    private boolean showInDirectory = true;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
