package com.codeduel.codeduel.controller;

import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;

@RestController
public class HealthController {
    private final JdbcClient db;
    public HealthController(JdbcClient db) { this.db = db; }
    @GetMapping("/api/health/ready")
    public ResponseEntity<Void> ready() {
        try {
            db.sql("SELECT 1").query(Integer.class).single();
            return ResponseEntity.noContent().build();
        } catch (DataAccessException e) {
            return ResponseEntity.status(503).build();
        }
    }
}
