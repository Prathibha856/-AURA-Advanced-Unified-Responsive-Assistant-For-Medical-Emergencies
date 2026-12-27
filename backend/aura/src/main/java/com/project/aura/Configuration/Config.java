package com.project.aura.Configuration;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableMethodSecurity
public class Config {

    @Autowired
    public UserDetailsService userDetailsService;

    @Autowired
    private JwtFilter jwtFilter;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity httpSecurity) throws Exception {
        httpSecurity
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .authorizeHttpRequests(auth -> auth
                        // Public endpoints — no token required
                        .requestMatchers("/api/auth/**", "/", "/api/system/status", "/api/predict/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/hospitals/registration-options").permitAll()

                        // Lock down hospital modification routes to admins only
                        .requestMatchers(HttpMethod.POST, "/api/hospitals/**").hasAuthority("HOSPITAL_ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/hospitals/**").hasAuthority("HOSPITAL_ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/hospitals/**").hasAuthority("HOSPITAL_ADMIN")

                        // Allow all authenticated users (including patients) to view hospitals
                        .requestMatchers(HttpMethod.GET, "/api/hospitals/**").authenticated()

                        // Supply chain — SUPPLY_ADMIN and HOSPITAL_ADMIN only (method-level @PreAuthorize refines further)
                        .requestMatchers("/api/supply/**").hasAnyAuthority("SUPPLY_ADMIN", "HOSPITAL_ADMIN")
                        .requestMatchers("/api/inventory/**").hasAnyAuthority("SUPPLY_ADMIN", "HOSPITAL_ADMIN")
                        .requestMatchers("/api/admin/supply/**").hasAnyAuthority("SUPPLY_ADMIN", "HOSPITAL_ADMIN")

                        // All other endpoints require a valid JWT
                        .anyRequest().authenticated())
                // Stateless: no HTTP sessions, authentication is per-request via JWT
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // JWT filter runs before Spring's default username/password filter
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return httpSecurity.build();
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider daoAuthenticationProvider = new DaoAuthenticationProvider(userDetailsService);
        daoAuthenticationProvider.setPasswordEncoder(passwordEncoder());
        return daoAuthenticationProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(
            AuthenticationConfiguration authenticationConfiguration) throws Exception {
        return authenticationConfiguration.getAuthenticationManager();
    }


    @Bean
    public RestTemplate restTemplate() {
        return new RestTemplate();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(
                List.of(
                        "http://localhost:3000",
                        "http://localhost:5173",
                        "http://localhost:5174",
                        "http://localhost:5714",
                        "http://127.0.0.1:5173",
                        "http://127.0.0.1:5714"));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
