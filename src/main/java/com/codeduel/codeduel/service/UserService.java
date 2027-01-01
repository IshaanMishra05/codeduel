package com.codeduel.codeduel.service;

import com.codeduel.codeduel.dto.request.UserRequest;
import com.codeduel.codeduel.dto.response.UserResponse;
import com.codeduel.codeduel.entity.Role;
import com.codeduel.codeduel.entity.User;
import com.codeduel.codeduel.repository.UserRepository;
import com.codeduel.codeduel.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import com.codeduel.codeduel.dto.request.RegisterRequest;
import com.codeduel.codeduel.dto.request.LoginRequest;
import com.codeduel.codeduel.dto.response.AuthResponse;

import java.util.List;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final JdbcClient db;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService,
                       JdbcClient db) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.db = db;
    }

    public AuthResponse register(RegisterRequest request) {
        User user = new User();
        user.setUsername(request.getUsername());
        user.setEmail(request.getEmail());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(Role.PLAYER);
        try {
            userRepository.saveAndFlush(user);
        } catch (org.springframework.dao.DataIntegrityViolationException e) {
            throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.CONFLICT, "Username or email already registered", e);
        }

        String token = jwtService.generateToken(user.getId());
        return new AuthResponse(token, toUserResponse(user));
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByUsername(request.getUsername())
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Invalid credentials"));

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }

        String token = jwtService.generateToken(user.getId());
        return new AuthResponse(token, toUserResponse(user));
    }


    public List<UserResponse> getAll() {
        return userRepository.findAll().stream()
                .map(this::toUserResponse)
                .toList();
    }

    public UserResponse getById(Long id) {
        return userRepository.findById(id)
                .map(this::toUserResponse)
                .orElse(null);
    }

    public UserResponse create(UserRequest request) {
        User user = new User();
        user.setUsername(request.getUsername());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setEmail(request.getEmail());
        user.setRole(Role.PLAYER);
        userRepository.save(user);
        return toUserResponse(user);
    }

    public void delete(Long id) {
        userRepository.deleteById(id);
    }

    public UserResponse toUserResponse(User user) {
        UserResponse response = new UserResponse();
        response.setId(user.getId());
        response.setUsername(user.getUsername());
        response.setMatchesPlayed(user.getTotalMatches());
        response.setEloRating(user.getEloRating());
        response.setWins(user.getWins());
        response.setLosses(user.getLosses());
        response.setRole(user.getRole().name());
        return response;
    }

    public void updateElo(Long winnerId, Long loserId) {
        User winner = userRepository.findById(winnerId)
                .orElseThrow(() -> new RuntimeException("Winner not found"));
        User loser = userRepository.findById(loserId)
                .orElseThrow(() -> new RuntimeException("Loser not found"));

        double expectedWinner = 1.0 / (1 + Math.pow(10,
                (loser.getEloRating() - winner.getEloRating()) / 400.0));
        double expectedLoser = 1.0 - expectedWinner;

        int K = 32;

        int newWinnerRating = (int) Math.round(winner.getEloRating() + K * (1 - expectedWinner));
        int newLoserRating  = (int) Math.round(loser.getEloRating()  + K * (0 - expectedLoser));

        winner.setEloRating(newWinnerRating);
        winner.setWins(winner.getWins() + 1);
        winner.setTotalMatches(winner.getTotalMatches() + 1);

        loser.setEloRating(newLoserRating);
        loser.setLosses(loser.getLosses() + 1);
        loser.setTotalMatches(loser.getTotalMatches() + 1);

        userRepository.save(winner);
        userRepository.save(loser);
    }

    public record Standing(long id, String username, int eloRating, Integer wins, Integer losses,
                           Integer matchesPlayed, String role, long rank) {}

    public record Standings(List<Standing> players, boolean hasNext) {}

    public Standings getLeaderboard(int page, int size) {
        if (page < 1 || size < 1 || size > 50)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Page starts at 1 and size must be between 1 and 50");

        // Rank the entire field by Elo alone. ID stabilizes the order within a tie.
        // One extra row tells us if another page exists in this same snapshot.
        var rows = db.sql("""
                SELECT id, username, elo_rating, wins, losses, total_matches AS matches_played, role,
                       rank() OVER (ORDER BY elo_rating DESC) AS rank
                FROM users WHERE elo_rating IS NOT NULL
                ORDER BY elo_rating DESC, id ASC
                LIMIT ? OFFSET ?
                """).param(size + 1).param((page - 1L) * size).query(Standing.class).list();
        return new Standings(rows.subList(0, Math.min(size, rows.size())), rows.size() > size);
    }
}
