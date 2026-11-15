package sa.cx.athar.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.ActivityDTO;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.service.ActivityService;

import java.util.List;

@RestController
@RequiredArgsConstructor
public class ActivityController {

    private final ActivityRepository activities;
    private final ActivityService service;

    @GetMapping("/api/activities")
    public List<ActivityDTO> list() {
        return activities.findAllByOrderByStartsAtDesc().stream().map(ActivityDTO::of).toList();
    }

    @PostMapping("/api/admin/activities")
    @ResponseStatus(HttpStatus.CREATED)
    public ActivityDTO create(@Valid @RequestBody ActivityDTO dto) {
        return ActivityDTO.of(service.create(dto));
    }

    @PostMapping("/api/admin/activities/{id}/attendance")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void checkIn(@PathVariable Long id, @Valid @RequestBody ActivityDTO.AttendanceRequest req) {
        service.recordAttendance(id, req.membershipNumber());
    }
}
