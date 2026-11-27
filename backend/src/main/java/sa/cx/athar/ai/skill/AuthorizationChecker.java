package sa.cx.athar.ai.skill;

import lombok.extern.slf4j.Slf4j;
import org.springframework.aop.support.AopUtils;
import org.springframework.core.annotation.AnnotationUtils;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;
import org.springframework.util.ReflectionUtils;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.skill.annotation.RequiresRole;

import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;

/**
 * Checks role requirements defined by @RequiresRole on skills.
 * Inspects both class-level and method-level annotations, safely unwrapping
 * Spring AOP proxies (CGLIB and JDK dynamic proxies) to inspect the underlying bean.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
public class AuthorizationChecker {

    public boolean isAuthorized(Skill skill, Authentication auth) {
        if (skill == null) {
            return false;
        }

        Class<?> targetClass = AopUtils.getTargetClass(skill);
        RequiresRole classAnnotation = AnnotationUtils.findAnnotation(targetClass, RequiresRole.class);
        RequiresRole methodAnnotation = findExecuteAnnotation(skill, targetClass);

        if (!hasRoleRequirement(classAnnotation) && !hasRoleRequirement(methodAnnotation)) {
            return true;
        }

        if (auth == null || !auth.isAuthenticated()) {
            log.warn("Unauthenticated access attempt to protected skill {}", skill.getName());
            return false;
        }

        Set<String> authorities = extractAuthorities(auth);
        return isRolePermitted(classAnnotation, authorities, "Class-level", skill.getName())
                && isRolePermitted(methodAnnotation, authorities, "Method-level", skill.getName());
    }

    /** Returns true if requiredRoles is empty (public route) or the authenticated user holds at least one required role. */
    public boolean hasAnyRole(Collection<String> requiredRoles, Authentication auth) {
        if (requiredRoles == null || requiredRoles.isEmpty()) {
            return true;
        }
        if (auth == null || !auth.isAuthenticated()) {
            return false;
        }
        Set<String> authorities = extractAuthorities(auth);
        return requiredRoles.stream().anyMatch(authorities::contains);
    }

    private static boolean hasRoleRequirement(RequiresRole annotation) {
        return annotation != null && annotation.value().length > 0;
    }

    private static Set<String> extractAuthorities(Authentication auth) {
        Set<String> authorities = new HashSet<>();
        for (GrantedAuthority ga : auth.getAuthorities()) {
            if (ga != null) {
                authorities.add(ga.getAuthority());
            }
        }
        return authorities;
    }

    private boolean isRolePermitted(RequiresRole annotation, Set<String> authorities, String level, String skillName) {
        if (!hasRoleRequirement(annotation)) {
            return true;
        }
        boolean matched = Arrays.stream(annotation.value()).anyMatch(authorities::contains);
        if (!matched && log.isWarnEnabled()) {
            log.warn("{} access denied for skill {} - authorities: {}, required: {}",
                    level, skillName, authorities, Arrays.toString(annotation.value()));
        }
        return matched;
    }

    private static RequiresRole findExecuteAnnotation(Skill skill, Class<?> targetClass) {
        Method method = ReflectionUtils.findMethod(targetClass, "execute", IntentClassificationDTO.class, Authentication.class);
        if (method != null) {
            RequiresRole ann = AnnotationUtils.findAnnotation(method, RequiresRole.class);
            if (ann != null) return ann;
        }
        return searchInterfacesForExecuteAnnotation(targetClass);
    }

    private static RequiresRole searchInterfacesForExecuteAnnotation(Class<?> clazz) {
        if (clazz == null || Object.class.equals(clazz)) {
            return null;
        }
        for (Class<?> iface : clazz.getInterfaces()) {
            Method ifaceMethod = ReflectionUtils.findMethod(iface, "execute", IntentClassificationDTO.class, Authentication.class);
            if (ifaceMethod != null) {
                RequiresRole ann = AnnotationUtils.findAnnotation(ifaceMethod, RequiresRole.class);
                if (ann != null) return ann;
            }
            RequiresRole parentAnn = searchInterfacesForExecuteAnnotation(iface);
            if (parentAnn != null) return parentAnn;
        }
        return searchInterfacesForExecuteAnnotation(clazz.getSuperclass());
    }
}
