"use client";

import { useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

const BUCKET_NAME = "my-todo";

export function useImageUpload() {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  const uploadImage = useCallback(
    async (file: File): Promise<string | null> => {
      try {
        setUploading(true);
        setError(null);

        // Get current user
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          throw new Error("Not authenticated");
        }

        // Validate file type
        if (!file.type.startsWith("image/")) {
          throw new Error("Only image files are allowed");
        }

        // Validate file size (max 5MB)
        const MAX_SIZE = 5 * 1024 * 1024;
        if (file.size > MAX_SIZE) {
          throw new Error("File size must be less than 5MB");
        }

        // Generate unique filename
        const fileExt = file.name.split(".").pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
        const filePath = `${user.id}/${fileName}`;

        // Upload to Supabase Storage
        const { error: uploadError } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) {
          throw uploadError;
        }

        // Get public URL
        const { data: urlData } = supabase.storage
          .from(BUCKET_NAME)
          .getPublicUrl(filePath);

        return urlData.publicUrl;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to upload image";
        setError(message);
        return null;
      } finally {
        setUploading(false);
      }
    },
    [supabase]
  );

  const deleteImage = useCallback(
    async (imageUrl: string): Promise<boolean> => {
      try {
        // Extract file path from URL
        const urlParts = imageUrl.split(`${BUCKET_NAME}/`);
        if (urlParts.length < 2) {
          throw new Error("Invalid image URL");
        }
        const filePath = urlParts[1];

        const { error: deleteError } = await supabase.storage
          .from(BUCKET_NAME)
          .remove([filePath]);

        if (deleteError) {
          throw deleteError;
        }

        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to delete image";
        setError(message);
        return false;
      }
    },
    [supabase]
  );

  return {
    uploadImage,
    deleteImage,
    uploading,
    error,
  };
}
