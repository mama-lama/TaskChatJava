package org.example.controller;

import java.util.List;
import java.util.UUID;

import org.example.dto.auth.MeResponse;
import org.example.dto.user.UpdateProfileRequest;
import org.example.dto.user.UserResponse;
import org.example.model.User;
import org.example.security.ChatUserPrincipal;
import org.example.service.UserService;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
    private final SecurityContextRepository securityContextRepository;

    public UserController(UserService userService,
                          SecurityContextRepository securityContextRepository) {
        this.userService = userService;
        this.securityContextRepository = securityContextRepository;
    }

    @GetMapping
    public List<UserResponse> search(@RequestParam(name = "q", defaultValue = "") String query,
                                     @RequestParam(defaultValue = "20") int limit) {
        return userService.search(query, limit).stream()
                .map(UserResponse::from)
                .toList();
    }

    @GetMapping("/{id}")
    public UserResponse get(@PathVariable UUID id) {
        return UserResponse.from(userService.getUser(id));
    }

    @PatchMapping("/me")
    public MeResponse updateProfile(@AuthenticationPrincipal ChatUserPrincipal principal,
                                    @Valid @RequestBody UpdateProfileRequest request,
                                    HttpServletRequest httpRequest,
                                    HttpServletResponse httpResponse) {
        User updated = userService.updateDisplayName(principal.getId(), request.displayName());

        ChatUserPrincipal updatedPrincipal = new ChatUserPrincipal(
                updated.getId(),
                updated.getUsername(),
                updated.getEmail(),
                updated.getDisplayName(),
                principal.getPassword()
        );
        Authentication authentication = new UsernamePasswordAuthenticationToken(
                updatedPrincipal, null, updatedPrincipal.getAuthorities());

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);

        return MeResponse.from(updated);
    }
}
