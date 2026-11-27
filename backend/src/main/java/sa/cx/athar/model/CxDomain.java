package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Admin-managed CX domain/category (Q8: domains are editable from the admin panel). */
@Entity
@Table(name = "cx_domain")
@Getter
@Setter
@NoArgsConstructor
public class CxDomain {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String nameAr;
    private String nameEn;
    private String category = "المجالات المهنية";

    @Column(name = "is_active")
    private boolean active = true;

    private int sortOrder;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
