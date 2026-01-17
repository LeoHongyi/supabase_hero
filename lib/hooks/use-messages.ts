"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Message, CreateMessageInput } from "@/lib/types/database";

export function useMessages() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  const fetchMessages = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setMessages([]);
        return;
      }

      const { data, error } = await supabase
        .from("messages")
        .select(`
          *,
          from_user:profiles!messages_from_user_id_fkey_profiles (*)
        `)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      setMessages(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch messages");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchMessages();

    // Subscribe to realtime changes
    const channel = supabase
      .channel("messages_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        () => {
          fetchMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchMessages]);

  const markAsRead = useCallback(
    async (id: string) => {
      const { error } = await supabase
        .from("messages")
        .update({ read: true })
        .eq("id", id);

      if (error) throw error;

      setMessages((prev) =>
        prev.map((msg) => (msg.id === id ? { ...msg, read: true } : msg))
      );
    },
    [supabase]
  );

  const markAllAsRead = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from("messages")
      .update({ read: true })
      .eq("user_id", user.id)
      .eq("read", false);

    if (error) throw error;

    setMessages((prev) => prev.map((msg) => ({ ...msg, read: true })));
  }, [supabase]);

  const createMessage = useCallback(
    async (input: CreateMessageInput) => {
      const { data, error } = await supabase
        .from("messages")
        .insert(input)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    [supabase]
  );

  const unreadCount = messages.filter((m) => !m.read).length;

  return {
    messages,
    loading,
    error,
    unreadCount,
    markAsRead,
    markAllAsRead,
    createMessage,
    refetch: fetchMessages,
  };
}
