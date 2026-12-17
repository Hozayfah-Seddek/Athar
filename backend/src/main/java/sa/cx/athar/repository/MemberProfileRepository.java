package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.dto.DirectoryEntryDTO;
import sa.cx.athar.dto.MentorDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberProfile;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface MemberProfileRepository extends JpaRepository<MemberProfile, UUID> {

    /** Public directory: opted-in, currently valid members only (Zero-PII projection). */
    @Query("""
            select new sa.cx.athar.dto.DirectoryEntryDTO(
                m.fullNameAr, m.fullNameEn, t.nameAr, p.bioAr, p.specialties, p.speakerAvailable)
            from MemberProfile p, Member m join m.tier t
            where p.memberId = m.id
              and p.showInDirectory = true
              and m.role = :role
              and m.status in :statuses
            order by m.fullNameAr""")
    List<DirectoryEntryDTO> findPublicDirectory(@Param("role") Member.Role role,
                                                @Param("statuses") Collection<Member.Status> statuses);

    /** Public mentors: opted into directory and speaker/mentor availability (Zero-PII projection). */
    @Query("""
            select new sa.cx.athar.dto.MentorDTO(
                m.id, m.fullNameAr, m.fullNameEn, t.nameAr, p.bioAr, p.specialties)
            from MemberProfile p, Member m join m.tier t
            where p.memberId = m.id
              and p.showInDirectory = true
              and p.speakerAvailable = true
              and m.role = :role
              and m.status in :statuses
            order by m.fullNameAr""")
    List<MentorDTO> findPublicMentors(@Param("role") Member.Role role,
                                      @Param("statuses") Collection<Member.Status> statuses);
}
