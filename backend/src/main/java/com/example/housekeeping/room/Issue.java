package com.example.housekeeping.room;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import javax.imageio.ImageIO;

record Issue(String actionId, String roomId, long expectedVersion, Category category, String notes,
             String photoType, byte[] photo) {
    enum Category { MAINTENANCE, ELECTRICAL, PLUMBING, MISSING_SUPPLIES, OTHER }

    Issue {
        if (actionId == null || !actionId.matches("[a-zA-Z0-9_-]{1,64}") ||
                roomId == null || roomId.isBlank() || expectedVersion < 0 || category == null ||
                notes == null || notes.isBlank() || notes.strip().length() > 300) {
            throw new IllegalArgumentException("INVALID_REPORT");
        }
        notes = notes.strip();
        if (photo != null || photoType != null) validatePhoto(photoType, photo);
    }

    private static void validatePhoto(String type, byte[] bytes) {
        if (bytes == null || bytes.length == 0 || bytes.length > 5 * 1024 * 1024 ||
                !("image/jpeg".equals(type) || "image/png".equals(type))) {
            throw new IllegalArgumentException("INVALID_PHOTO");
        }
        try (var stream = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw new IllegalArgumentException("INVALID_PHOTO");
            var reader = readers.next();
            try {
                reader.setInput(stream);
                if (!type.equals("image/" + reader.getFormatName().toLowerCase(Locale.ROOT))
                        || (long) reader.getWidth(0) * reader.getHeight(0) > 16_000_000) {
                    throw new IllegalArgumentException("INVALID_PHOTO");
                }
                reader.read(0);
            } finally {
                reader.dispose();
            }
        } catch (IOException ex) {
            throw new IllegalArgumentException("INVALID_PHOTO", ex);
        }
    }
}
