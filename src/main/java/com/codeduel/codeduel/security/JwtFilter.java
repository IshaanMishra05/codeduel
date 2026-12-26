package com.codeduel.codeduel.security;

import com.codeduel.codeduel.entity.User;
import com.codeduel.codeduel.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final UserRepository userRepository;

    private final BrowserSession browserSession;

    public JwtFilter(JwtService jwtService, UserRepository userRepository, BrowserSession browserSession) {
        this.jwtService = jwtService;
        this.browserSession = browserSession;
        this.userRepository = userRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain)
            throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        String username = null;
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            try {
                username = jwtService.extractUsername(authHeader.substring(7));
            } catch (io.jsonwebtoken.JwtException | IllegalArgumentException invalid) {
                // Spring rejects unauthenticated callers on protected routes.
            }
        } else {
            String token = BrowserSession.token(request);
            if (token == null) {
                filterChain.doFilter(request, response);
                return;
            }
            // Cross-origin scripts need a successful CORS preflight for this header.
            if (!List.of("GET", "HEAD", "OPTIONS").contains(request.getMethod())
                    && !BrowserSession.browserRequest(request)) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                return;
            }
            username = browserSession.username(token).orElse(null);
        }

        if (username != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            userRepository.findByUsername(username).ifPresent(user -> {
                var authorities = List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name()));
                SecurityContextHolder.getContext().setAuthentication(
                        new UsernamePasswordAuthenticationToken(user.getUsername(), null, authorities));
            });
        }

        filterChain.doFilter(request, response);
    }
}