package com.eventbooking.repository;

import java.util.Locale;

public final class LikePatternHelper {

    public static final char ESCAPE_CHAR = '!';

    private LikePatternHelper() {}

    public static String contains(String raw) {
        String lower = raw.toLowerCase(Locale.ROOT);
        StringBuilder escaped = new StringBuilder(lower.length() + 4);
        escaped.append('%');
        for (int i = 0; i < lower.length(); i++) {
            char c = lower.charAt(i);
            if (c == ESCAPE_CHAR || c == '%' || c == '_') {
                escaped.append(ESCAPE_CHAR);
            }
            escaped.append(c);
        }
        escaped.append('%');
        return escaped.toString();
    }
}
