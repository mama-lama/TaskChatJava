package org.example.support;

import jakarta.servlet.http.Cookie;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.Arrays;

public final class CsrfMockMvc {

    public static final String TOKEN = "test-csrf-token";

    private CsrfMockMvc() {
    }

    public static RequestPostProcessor csrf() {
        return request -> {
            Cookie cookie = new Cookie("XSRF-TOKEN", TOKEN);
            cookie.setPath("/");
            Cookie[] existing = request.getCookies();
            Cookie[] cookies = existing == null
                    ? new Cookie[]{cookie}
                    : Arrays.copyOf(existing, existing.length + 1);
            if (existing != null) {
                cookies[cookies.length - 1] = cookie;
            }
            request.setCookies(cookies);
            request.addHeader("X-XSRF-TOKEN", TOKEN);
            return request;
        };
    }
}
