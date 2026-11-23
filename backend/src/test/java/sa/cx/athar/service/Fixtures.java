package sa.cx.athar.service;

import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.PaymentRepository;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Shared builders for payment tests. */
final class Fixtures {

    private Fixtures() {}

    static UUID id(long n) {
        return new UUID(0L, n);
    }

    static MembershipTier tier(String code, int feeHalalas) {
        MembershipTier t = new MembershipTier();
        t.setId(id(1));
        t.setCode(code);
        t.setNameAr("عضوية");
        t.setNameEn("Membership");
        t.setAnnualFeeHalalas(feeHalalas);
        t.setStatus(MembershipTier.Status.PUBLISHED);
        t.setVisibility(MembershipTier.Visibility.PUBLIC);
        return t;
    }

    static Member member(long id, Member.Status status, MembershipTier tier) {
        Member m = new Member();
        m.setId(id(id));
        m.setMembershipNumber(String.format(Locale.ROOT, "ATH-%08d", id));
        m.setFullNameAr("حذيفة");
        m.setFullNameEn("Hozayfah");
        m.setEmail("member" + id + "@example.com");
        m.setPhone("+966512345678");
        m.setTier(tier);
        m.setStatus(status);
        return m;
    }

    static TapChargeDTO charge(String id, String amount, String currency, String status) {
        return new TapChargeDTO(id, new BigDecimal(amount), currency, status,
                new TapChargeDTO.Reference(null, null, "GW1", "PAY1"),
                new TapChargeDTO.Transaction("https://checkout.tap.company/pay/" + id, "1763370000000"));
    }

    /** Behaves like a table: save() keeps the row, lookups scan current state (charge id is attached after save). */
    static PaymentRepository inMemoryPayments() {
        PaymentRepository repo = mock(PaymentRepository.class);
        List<Payment> rows = new ArrayList<>();
        when(repo.save(any(Payment.class))).thenAnswer(inv -> {
            Payment p = inv.getArgument(0);
            if (!rows.contains(p)) rows.add(p);
            return p;
        });
        when(repo.findByTapChargeId(anyString())).thenAnswer(inv -> rows.stream()
                .filter(p -> inv.<String>getArgument(0).equals(p.getTapChargeId())).findFirst());
        when(repo.findByMemberAndStatus(any(Member.class), any(Payment.Status.class))).thenAnswer(inv -> rows.stream()
                .filter(p -> p.getMember().equals(inv.getArgument(0)) && p.getStatus() == inv.getArgument(1))
                .toList());
        return repo;
    }
}
