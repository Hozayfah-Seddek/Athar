package sa.cx.athar.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.ActivityCountDTO;
import sa.cx.athar.dto.ActivityDTO;
import sa.cx.athar.dto.AdminActivityDTO;
import sa.cx.athar.dto.AttendeeDTO;
import sa.cx.athar.dto.CheckInCodeDTO;
import sa.cx.athar.dto.CheckInResultDTO;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.Member;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.service.ActivityService;
import sa.cx.athar.service.CheckInCodeService;
import sa.cx.athar.service.KpiService;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Activities for members, staff CRUD, and attendance. Staff show a rotating QR for the activity and
 * members scan it with their own phone ({@code POST /api/activities/{id}/check-in}); staff can still
 * type a membership number for a member without a phone (/api/admin/** is ROLE_STAFF).
 */
@RestController
@RequiredArgsConstructor
public class ActivityController {

    /**
     * The member QR badge encodes exactly this canonical membership number. The look-arounds reject
     * longer numbers ("ATH-123456789") and prefixes glued to letters or digits ("XATH-...").
     */
    static final Pattern MEMBERSHIP_NUMBER = Pattern.compile("(?<![A-Z0-9])ATH-\\d{8}(?!\\d)");

    private final ActivityRepository activities;
    private final ActivityAttendanceRepository attendance;
    private final MemberRepository members;
    private final ActivityService service;
    private final KpiService kpis;
    private final CheckInCodeService codes;

    @GetMapping("/api/activities")
    public List<ActivityDTO> list() {
        return activities.findAllByOrderByStartsAtDesc().stream().map(ActivityDTO::of).toList();
    }

    // ---------------------------------------------------------------- staff CRUD

    @GetMapping("/api/admin/activities")
    public List<AdminActivityDTO> adminList() {
        Map<UUID, Long> counts = attendance.countPerActivity().stream()
                .collect(Collectors.toMap(ActivityCountDTO::activityId, ActivityCountDTO::attendees));
        return activities.findAllByOrderByStartsAtDesc().stream()
                .map(a -> AdminActivityDTO.of(a, counts.getOrDefault(a.getId(), 0L)))
                .toList();
    }

    @PostMapping("/api/admin/activities")
    @ResponseStatus(HttpStatus.CREATED)
    public ActivityDTO create(@Valid @RequestBody ActivityDTO dto) {
        requireNotPast(dto.startsAt());
        ActivityDTO created = ActivityDTO.of(service.create(dto));
        kpis.refreshAfterCommit();
        return created;
    }

    @PutMapping("/api/admin/activities/{id}")
    @Transactional
    public ActivityDTO update(@PathVariable UUID id, @Valid @RequestBody ActivityDTO dto) {
        Activity a = activities.findById(id).orElseThrow();
        if (!dto.startsAt().equals(a.getStartsAt())) {
            requireNotPast(dto.startsAt());
        }
        a.setTitleAr(dto.titleAr().strip());
        a.setType(dto.type());
        a.setStartsAt(dto.startsAt());
        a.setPoints(dto.points());
        a.setMinLevel(dto.minLevel() != null ? dto.minLevel() : 1);
        kpis.refreshAfterCommit(); // a new start date can change the "upcoming activities" KPI
        return ActivityDTO.of(a);
    }

    private static void requireNotPast(Instant startsAt) {
        if (startsAt.isBefore(Instant.now().minusSeconds(60))) {
            throw new IllegalArgumentException("Activity start time cannot be in the past");
        }
    }

    /** Deleting would orphan earned points, so activities with attendance are kept (409). */
    @DeleteMapping("/api/admin/activities/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable UUID id) {
        Activity a = activities.findById(id).orElseThrow();
        if (attendance.countByActivityId(id) > 0) {
            throw new IllegalStateException("Activity already has attendance records");
        }
        activities.delete(a);
        kpis.refreshAfterCommit();
    }

    // ---------------------------------------------------------------- attendance

    @GetMapping("/api/admin/activities/{id}/attendance")
    @Transactional(readOnly = true)
    public List<AttendeeDTO> attendees(@PathVariable UUID id) {
        activities.findById(id).orElseThrow();
        return attendance.findByActivityIdOrderByAttendedAtDesc(id).stream().map(AttendeeDTO::of).toList();
    }

    /** Permanent attendance QR token for an activity (lazily generated and persisted once). */
    @GetMapping("/api/admin/activities/{id}/checkin-code")
    @Transactional
    public CheckInCodeDTO checkInCode(@PathVariable UUID id) {
        Activity activity = activities.findById(id).orElseThrow();
        if (CheckInCodeService.ensureToken(activity)) {
            activities.save(activity);
        }
        Instant now = Instant.now();
        return new CheckInCodeDTO(id, activity.getCheckinToken(), null, 0L,
                CheckInCodeService.isOpen(activity.getStartsAt(), now),
                activity.getStartsAt().minus(CheckInCodeService.OPENS_BEFORE),
                activity.getStartsAt().plus(CheckInCodeService.CLOSES_AFTER));
    }

    /**
     * A member checks themselves in by scanning the activity QR with their phone. The member comes
     * from the session, never from the request, and the code must be the one on screen right now.
     */
    @PostMapping("/api/activities/{id}/check-in")
    public CheckInResultDTO selfCheckIn(@PathVariable UUID id, @Valid @RequestBody SelfCheckInRequest req,
                                        Authentication auth) {
        Activity activity = activities.findById(id).orElseThrow();
        Instant now = Instant.now();
        if (!CheckInCodeService.matches(activity.getCheckinToken(), req.token())) {
            throw new IllegalArgumentException("Check-in code expired or invalid");
        }
        if (!CheckInCodeService.isOpen(activity.getStartsAt(), now)) {
            throw new IllegalStateException("Check-in is closed for this activity");
        }
        Member member = members.findByEmailIgnoreCase(auth.getName()).orElseThrow();
        if (member.getRole() != Member.Role.MEMBER || member.getMembershipNumber() == null) {
            throw new IllegalArgumentException("Only members can check in to activities");
        }
        return record(activity, members.findByMembershipNumber(member.getMembershipNumber()).orElseThrow());
    }

    public record SelfCheckInRequest(@NotBlank @Size(max = 64) String token) {}

    /**
     * Staff fallback for a member without a phone: check in by typed membership number. Idempotent;
     * the response tells staff who was checked in and whether it was a repeat.
     */
    @PostMapping("/api/admin/activities/{id}/attendance")
    public CheckInResultDTO checkIn(@PathVariable UUID id, @Valid @RequestBody ActivityDTO.AttendanceRequest req) {
        String number = normalise(req.membershipNumber());
        Activity activity = activities.findById(id).orElseThrow();
        Member member = members.findByMembershipNumber(number)
                .orElseThrow(() -> new IllegalArgumentException("Unknown membership number " + number));
        return record(activity, member);
    }

    /** Records attendance once; a second scan (or a race between two) is reported as a repeat. */
    private CheckInResultDTO record(Activity activity, Member member) {
        UUID id = activity.getId();
        String number = member.getMembershipNumber();
        boolean already = attendance.existsByActivityIdAndMemberId(id, member.getId());

        try {
            service.recordAttendance(id, number); // idempotent; rejects non-ACTIVE members with 400
        } catch (DataIntegrityViolationException raced) {
            // Two requests for the same member at once: the unique (activity, member) row was written
            // by the other request, so this one is a repeat, not a server error. Points go out once.
            already = true;
        }

        int awarded = already ? 0 : activity.getPoints();
        if (!already) kpis.refreshAfterCommit(); // attendance feeds the 30-day attendance KPI
        return new CheckInResultDTO(member.getMembershipNumber(), member.getFullNameAr(),
                member.getTier().getNameAr(), already, awarded, member.getPoints() + awarded,
                attendance.countByActivityId(id));
    }

    /** Accepts "ath-00001001", stray spaces, or a QR payload that contains the number among other text. */
    static String normalise(String raw) {
        String upper = raw.strip().toUpperCase(Locale.ROOT);
        var m = MEMBERSHIP_NUMBER.matcher(upper);
        if (!m.find()) {
            throw new IllegalArgumentException("Expected a membership number like ATH-00001001");
        }
        return m.group();
    }
}
