"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Todo, CreateTodoInput, UpdateTodoInput, Profile } from "@/lib/types/database";

export function useTodos() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  const fetchTodos = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("todos")
        .select(`
          *,
          todo_assignees (
            user_id,
            profile:profiles!todo_assignees_user_id_fkey_profiles (*)
          )
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Transform data to include assignees as Profile[]
      const todosWithAssignees = (data || []).map((todo: any) => ({
        ...todo,
        assignees: todo.todo_assignees?.map((ta: any) => ta.profile).filter(Boolean) || [],
      }));

      setTodos(todosWithAssignees);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch todos");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchTodos();

    // Subscribe to realtime changes
    const channel = supabase
      .channel("todos_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "todos" },
        () => {
          fetchTodos();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchTodos]);

  const createTodo = useCallback(
    async (input: CreateTodoInput) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("todos")
        .insert({
          user_id: user.id,
          title: input.title,
          project: input.project || "Personal",
          scheduled_date: input.scheduled_date || new Date().toISOString().split("T")[0],
          start_time: input.start_time || "09:00",
          end_time: input.end_time || "10:00",
          image_url: input.image_url || null,
        })
        .select()
        .single();

      if (error) throw error;

      // Immediately refetch to update UI
      await fetchTodos();
      return data;
    },
    [supabase, fetchTodos]
  );

  const updateTodo = useCallback(
    async (id: string, input: UpdateTodoInput) => {
      const { data, error } = await supabase
        .from("todos")
        .update(input)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      // Immediately refetch to update UI
      await fetchTodos();
      return data;
    },
    [supabase, fetchTodos]
  );

  const deleteTodo = useCallback(
    async (id: string) => {
      // Optimistically remove from UI first
      setTodos((prev) => prev.filter((t) => t.id !== id));

      const { error } = await supabase.from("todos").delete().eq("id", id);
      if (error) {
        // Refetch if error to restore correct state
        await fetchTodos();
        throw error;
      }
    },
    [supabase, fetchTodos]
  );

  const toggleTodo = useCallback(
    async (id: string) => {
      const todo = todos.find((t) => t.id === id);
      if (!todo) return;

      // Optimistically update UI
      setTodos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
      );

      try {
        const { error } = await supabase
          .from("todos")
          .update({ completed: !todo.completed })
          .eq("id", id);

        if (error) throw error;
      } catch (err) {
        // Revert on error
        setTodos((prev) =>
          prev.map((t) => (t.id === id ? { ...t, completed: todo.completed } : t))
        );
        throw err;
      }
    },
    [todos, supabase]
  );

  const archiveTodo = useCallback(
    async (id: string) => {
      // Optimistically update UI
      setTodos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, archived: true } : t))
      );

      try {
        const { error } = await supabase
          .from("todos")
          .update({ archived: true })
          .eq("id", id);

        if (error) throw error;
      } catch (err) {
        // Revert on error
        setTodos((prev) =>
          prev.map((t) => (t.id === id ? { ...t, archived: false } : t))
        );
        throw err;
      }
    },
    [supabase]
  );

  return {
    todos,
    loading,
    error,
    createTodo,
    updateTodo,
    deleteTodo,
    toggleTodo,
    archiveTodo,
    refetch: fetchTodos,
  };
}
