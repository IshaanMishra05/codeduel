package com.codeduel.codeduel.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter

public class RegisterRequest {

    @NotBlank @Size(max=48) @Pattern(regexp="[A-Za-z0-9_.-]+") private String username;
    @Email @Size(max=254) @NotBlank private String email;
    @NotBlank @Size(min=6,max=72) private String password;
}