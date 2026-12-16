package org.example.security;

import org.example.model.User;
import org.example.model.UserAccount;
import org.example.repository.UserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.Locale;

@Service
public class ChatUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public ChatUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        String normalized = username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
        return userRepository.findAccountByUsername(normalized)
                .map(this::toPrincipal)
                .orElseThrow(() -> new UsernameNotFoundException("Пользователь не найден"));
    }

    private ChatUserPrincipal toPrincipal(UserAccount account) {
        User user = account.user();
        return new ChatUserPrincipal(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getDisplayName(),
                account.passwordHash()
        );
    }
}
