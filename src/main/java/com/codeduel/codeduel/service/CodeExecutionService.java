package com.codeduel.codeduel.service;

import org.springframework.stereotype.Service;

@Service
public class CodeExecutionService {
    public String execute(String code, String input) {
        throw new IllegalStateException("An isolated judge is required for code execution.");
    }
}
