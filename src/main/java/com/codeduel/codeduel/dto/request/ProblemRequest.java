package com.codeduel.codeduel.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.hibernate.validator.constraints.CodePointLength;

import java.util.Locale;

public record ProblemRequest(
        @NotBlank(message = "Enter a title.")
        @CodePointLength(max = 255, message = "Use at most 255 characters for the title.")
        @Pattern(regexp = "[^\\x00]*", message = "Remove null characters from the title.")
        String title,

        @NotBlank(message = "Enter a description.")
        @Pattern(regexp = "[^\\x00]*", message = "Remove null characters from the description.")
        String description,

        @NotNull(message = "Choose a difficulty.")
        @Pattern(regexp = "EASY|MEDIUM|HARD", message = "Choose Easy, Medium or Hard.")
        String difficulty,

        @NotNull(message = "Choose a language.")
        @Pattern(regexp = "JAVA|PYTHON|CPP|ANY", message = "Choose Java, Python, C++ or Any.")
        String language) {

    public ProblemRequest {
        if (title != null) title = title.strip();
        if (description != null) description = description.strip();
        if (difficulty != null) difficulty = difficulty.strip().toUpperCase(Locale.ROOT);
        if (language != null) language = language.strip().toUpperCase(Locale.ROOT);
    }
}
