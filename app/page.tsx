"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { User } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useTodos } from "@/lib/hooks/use-todos";
import { useMessages } from "@/lib/hooks/use-messages";
import { useActivities } from "@/lib/hooks/use-activities";
import { useProfile, useProfiles } from "@/lib/hooks/use-profile";
import { useImageUpload } from "@/lib/hooks/use-image-upload";
import type { Profile, Todo, Message, Activity } from "@/lib/types/database";
import {
  Plus,
  Check,
  MessageSquare,
  CalendarDays,
  Clock,
  Archive,
  CircleCheck,
  Circle,
  X,
  LogOut,
  Bell,
  Users,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Edit3,
  UserPlus,
  Send,
  Loader2,
  ImagePlus,
  Image,
} from "lucide-react";

type FilterType = "all" | "open" | "closed" | "archived";
type TabType = "messages" | "tasks" | "activity";

const getActivityIcon = (type: Activity["type"]) => {
  switch (type) {
    case "completed":
      return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
    case "created":
      return <Plus className="w-4 h-4 text-blue-500" />;
    case "edited":
      return <Edit3 className="w-4 h-4 text-amber-500" />;
    case "deleted":
      return <Trash2 className="w-4 h-4 text-rose-500" />;
    case "joined":
      return <UserPlus className="w-4 h-4 text-purple-500" />;
    case "archived":
      return <Archive className="w-4 h-4 text-slate-500" />;
  }
};

const getMessageIcon = (type: Message["type"]) => {
  switch (type) {
    case "mention":
      return <Users className="w-4 h-4 text-blue-500" />;
    case "comment":
      return <MessageSquare className="w-4 h-4 text-emerald-500" />;
    case "invite":
      return <Send className="w-4 h-4 text-purple-500" />;
    case "system":
      return <AlertCircle className="w-4 h-4 text-amber-500" />;
  }
};

const formatTime = (dateString: string) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} min ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  return date.toLocaleDateString();
};

const formatScheduledDate = (dateString: string) => {
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>("tasks");
  const [filter, setFilter] = useState<FilterType>("all");
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskProject, setNewTaskProject] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editProject, setEditProject] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [newTaskImage, setNewTaskImage] = useState<string | null>(null);
  const [editImage, setEditImage] = useState<string | null>(null);

  const router = useRouter();
  const supabase = createClient();

  const { profile } = useProfile();
  const { profiles } = useProfiles();
  const {
    todos,
    loading: todosLoading,
    createTodo,
    updateTodo,
    deleteTodo,
    toggleTodo,
    archiveTodo,
  } = useTodos();
  const {
    messages,
    loading: messagesLoading,
    unreadCount,
    markAsRead,
    markAllAsRead,
  } = useMessages();
  const { activities, loading: activitiesLoading, refetch: refetchActivities } = useActivities();
  const { uploadImage, uploading: imageUploading } = useImageUpload();

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);
      setAuthLoading(false);
    };
    getUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [supabase.auth]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/auth/login");
  };

  const filteredTodos = todos.filter((todo) => {
    switch (filter) {
      case "open":
        return !todo.completed && !todo.archived;
      case "closed":
        return todo.completed && !todo.archived;
      case "archived":
        return todo.archived;
      default:
        return !todo.archived;
    }
  });

  const counts = {
    all: todos.filter((t) => !t.archived).length,
    open: todos.filter((t) => !t.completed && !t.archived).length,
    closed: todos.filter((t) => t.completed && !t.archived).length,
    archived: todos.filter((t) => t.archived).length,
  };

  const handleToggleTodo = async (id: string) => {
    try {
      await toggleTodo(id);
      // Refetch activities after a short delay (trigger logs the activity)
      setTimeout(() => refetchActivities(), 500);
    } catch (err) {
      console.error("Failed to toggle todo:", err);
    }
  };

  const handleEditTodo = (todo: Todo) => {
    setEditingTodo(todo);
    setEditTitle(todo.title);
    setEditProject(todo.project);
    setEditDate(todo.scheduled_date);
    setEditStartTime(todo.start_time || "09:00");
    setEditEndTime(todo.end_time || "10:00");
    setEditImage(todo.image_url);
  };

  const handleSaveEdit = async () => {
    if (!editingTodo || !editTitle.trim() || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await updateTodo(editingTodo.id, {
        title: editTitle,
        project: editProject || "Personal",
        scheduled_date: editDate,
        start_time: editStartTime,
        end_time: editEndTime,
        image_url: editImage,
      });
      setEditingTodo(null);
      setEditImage(null);
      // Refetch activities after a short delay
      setTimeout(() => refetchActivities(), 500);
    } catch (err) {
      console.error("Failed to update todo:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const url = await uploadImage(file);
    if (url) {
      setEditImage(url);
    }
  };

  const handleDeleteTodo = async (id: string) => {
    try {
      await deleteTodo(id);
      // Refetch activities after a short delay
      setTimeout(() => refetchActivities(), 500);
    } catch (err) {
      console.error("Failed to delete todo:", err);
    }
  };

  const handleArchiveTodo = async (id: string) => {
    try {
      await archiveTodo(id);
      // Refetch activities after a short delay
      setTimeout(() => refetchActivities(), 500);
    } catch (err) {
      console.error("Failed to archive todo:", err);
    }
  };

  const handleAddTodo = async () => {
    if (!newTaskTitle.trim() || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await createTodo({
        title: newTaskTitle,
        project: newTaskProject || "Personal",
        image_url: newTaskImage || undefined,
      });
      setNewTaskTitle("");
      setNewTaskProject("");
      setNewTaskImage(null);
      setShowNewTaskModal(false);
      // Refetch activities after a short delay
      setTimeout(() => refetchActivities(), 500);
    } catch (err) {
      console.error("Failed to create todo:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNewTaskImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const url = await uploadImage(file);
    if (url) {
      setNewTaskImage(url);
    }
  };

  const [dateString, setDateString] = useState("");

  useEffect(() => {
    const today = new Date();
    setDateString(
      today.toLocaleDateString("en-US", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    );
  }, []);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-purple-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-purple-50 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-blue-200/40 rounded-full blur-3xl animate-float" />
        <div
          className="absolute -bottom-40 -left-40 w-96 h-96 bg-purple-200/40 rounded-full blur-3xl animate-float"
          style={{ animationDelay: "-3s" }}
        />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-gradient-radial from-blue-100/30 to-transparent rounded-full" />
      </div>

      {/* Main content */}
      <div className="relative z-10 max-w-2xl mx-auto px-4 py-8">
        {/* User Header */}
        <div className="flex items-center justify-between mb-6">
          {user ? (
            <div className="flex items-center gap-3">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.name || ""}
                  className="w-12 h-12 rounded-full shadow-lg"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center text-white font-bold text-lg shadow-lg">
                  {user.email?.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="font-semibold text-slate-900">
                  {profile?.name || user.email?.split("@")[0]}
                </p>
                <p className="text-sm text-slate-400">{user.email}</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center">
                <Users className="w-6 h-6 text-slate-400" />
              </div>
              <div>
                <p className="font-semibold text-slate-900">Guest User</p>
                <p className="text-sm text-slate-400">Not logged in</p>
              </div>
            </div>
          )}
          {user ? (
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 text-slate-500 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all duration-300"
            >
              <LogOut className="w-5 h-5" />
              <span className="text-sm font-medium">Logout</span>
            </button>
          ) : (
            <button
              onClick={() => router.push("/auth/login")}
              className="flex items-center gap-2 px-5 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl transition-all duration-300"
            >
              <span className="text-sm font-medium">Sign In</span>
            </button>
          )}
        </div>

        {/* 3D Card Container */}
        <div className="perspective-1000">
          <div
            className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl shadow-blue-900/10 border border-white/50 overflow-hidden card-3d"
            style={{
              transform: "perspective(1000px) rotateX(2deg)",
              transformOrigin: "center top",
            }}
          >
            {/* Tab Navigation */}
            <div className="flex items-center justify-center gap-8 px-6 pt-6 pb-4 border-b border-slate-100">
              {[
                { id: "messages" as TabType, label: "Messages", badge: unreadCount },
                { id: "tasks" as TabType, label: "Today's Task", badge: 0 },
                { id: "activity" as TabType, label: "Last Activity", badge: 0 },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative pb-4 text-base font-medium transition-all duration-300 flex items-center gap-2 ${
                    activeTab === tab.id
                      ? "text-slate-900"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  {tab.label}
                  {tab.badge > 0 && (
                    <span className="px-2 py-0.5 text-xs bg-rose-500 text-white rounded-full">
                      {tab.badge}
                    </span>
                  )}
                  {activeTab === tab.id && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
                  )}
                </button>
              ))}
            </div>

            {/* Messages Tab */}
            {activeTab === "messages" && (
              <div className="px-6 py-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-slate-900">Messages</h2>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllAsRead}
                      className="text-sm text-blue-500 hover:text-blue-600 font-medium"
                    >
                      Mark all as read
                    </button>
                  )}
                </div>

                {messagesLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Bell className="w-8 h-8 text-slate-400" />
                    </div>
                    <h3 className="text-lg font-medium text-slate-500">No messages</h3>
                    <p className="text-slate-400 mt-1">You're all caught up!</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {messages.map((message, index) => (
                      <div
                        key={message.id}
                        onClick={() => markAsRead(message.id)}
                        className={`p-4 rounded-2xl border transition-all duration-300 cursor-pointer animate-slide-in ${
                          message.read
                            ? "bg-white border-slate-100"
                            : "bg-blue-50/50 border-blue-100"
                        } hover:shadow-md hover:-translate-y-0.5`}
                        style={{ animationDelay: `${index * 80}ms` }}
                      >
                        <div className="flex items-start gap-3">
                          <div className="relative">
                            {message.from_user?.avatar_url ? (
                              <img
                                src={message.from_user.avatar_url}
                                alt={message.from_user.name || ""}
                                className="w-10 h-10 rounded-full"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
                                <Bell className="w-5 h-5 text-white" />
                              </div>
                            )}
                            <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white flex items-center justify-center">
                              {getMessageIcon(message.type)}
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <p className="font-semibold text-slate-900 text-sm">
                                {message.from_user?.name || "System"}
                              </p>
                              <span className="text-xs text-slate-400">
                                {formatTime(message.created_at)}
                              </span>
                            </div>
                            <p className="text-sm text-slate-600 font-medium mt-0.5">
                              {message.title}
                            </p>
                            {message.content && (
                              <p className="text-sm text-slate-400 mt-1 truncate">
                                {message.content}
                              </p>
                            )}
                          </div>
                          {!message.read && (
                            <div className="w-2 h-2 rounded-full bg-blue-500 mt-2" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tasks Tab */}
            {activeTab === "tasks" && (
              <>
                {/* Header */}
                <div className="px-6 pt-6 pb-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h1 className="text-3xl font-bold text-slate-900">Today's Task</h1>
                      <p className="text-slate-400 mt-1">{dateString}</p>
                    </div>
                    {user && (
                      <button
                        onClick={() => setShowNewTaskModal(true)}
                        className="flex items-center gap-2 px-5 py-3 bg-blue-50 hover:bg-blue-100 text-blue-600 font-medium rounded-xl transition-all duration-300 hover:scale-105 hover:shadow-lg hover:shadow-blue-500/20"
                      >
                        <Plus className="w-5 h-5" />
                        New Task
                      </button>
                    )}
                  </div>

                  {/* Filter Tabs */}
                  <div className="flex items-center gap-6 mt-6">
                    {[
                      { id: "all" as FilterType, label: "All" },
                      { id: "open" as FilterType, label: "Open" },
                      { id: "closed" as FilterType, label: "Closed" },
                      { id: "archived" as FilterType, label: "Archived" },
                    ].map((f, index) => (
                      <button
                        key={f.id}
                        onClick={() => setFilter(f.id)}
                        className={`flex items-center gap-2 text-base font-medium transition-all duration-300 ${
                          filter === f.id
                            ? "text-blue-600"
                            : "text-slate-400 hover:text-slate-600"
                        }`}
                      >
                        {f.label}
                        <span
                          className={`px-2 py-0.5 text-sm rounded-full transition-all duration-300 ${
                            filter === f.id
                              ? "bg-blue-100 text-blue-600"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {counts[f.id]}
                        </span>
                        {index === 0 && <span className="ml-4 w-px h-5 bg-slate-200" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Task List */}
                <div className="px-6 pb-6 space-y-4">
                  {todosLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
                    </div>
                  ) : filteredTodos.length === 0 ? (
                    <div className="text-center py-12">
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        {filter === "archived" ? (
                          <Archive className="w-8 h-8 text-slate-400" />
                        ) : (
                          <CircleCheck className="w-8 h-8 text-slate-400" />
                        )}
                      </div>
                      <h3 className="text-lg font-medium text-slate-500">
                        {filter === "archived"
                          ? "No archived tasks"
                          : filter === "closed"
                          ? "No completed tasks"
                          : "No open tasks"}
                      </h3>
                      <p className="text-slate-400 mt-1">
                        {filter === "open" && user
                          ? "Create a new task to get started"
                          : filter === "open" && !user
                          ? "Sign in to create tasks"
                          : "Tasks will appear here"}
                      </p>
                    </div>
                  ) : (
                    filteredTodos.map((todo, index) => (
                      <div
                        key={todo.id}
                        className="animate-slide-in"
                        style={{ animationDelay: `${index * 80}ms` }}
                      >
                        <div
                          className={`group bg-white rounded-2xl p-5 shadow-lg shadow-slate-200/50 border border-slate-100 hover:shadow-xl hover:shadow-blue-100/50 transition-all duration-300 hover:-translate-y-1 ${
                            todo.completed ? "opacity-70" : ""
                          }`}
                        >
                          <div className="flex items-start gap-4">
                            <div className="flex-1">
                              <div className="flex items-start justify-between">
                                <div className="flex-1">
                                  <h3
                                    className={`text-lg font-semibold transition-all duration-300 ${
                                      todo.completed
                                        ? "text-slate-400 line-through"
                                        : "text-slate-900"
                                    }`}
                                  >
                                    {todo.title}
                                  </h3>
                                  <p className="text-slate-400 text-sm mt-1">{todo.project}</p>
                                </div>

                                {/* Action buttons - show on hover */}
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                  <button
                                    onClick={() => handleEditTodo(todo)}
                                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-blue-100 flex items-center justify-center text-slate-400 hover:text-blue-500 transition-all"
                                    title="Edit"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  {!todo.archived && (
                                    <button
                                      onClick={() => handleArchiveTodo(todo.id)}
                                      className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-amber-100 flex items-center justify-center text-slate-400 hover:text-amber-500 transition-all"
                                      title="Archive"
                                    >
                                      <Archive className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => handleDeleteTodo(todo.id)}
                                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-rose-100 flex items-center justify-center text-slate-400 hover:text-rose-500 transition-all"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              {/* Image attachment */}
                              {todo.image_url && (
                                <div className="mt-3">
                                  <img
                                    src={todo.image_url}
                                    alt="Attachment"
                                    className="w-full h-32 object-cover rounded-xl border border-slate-100"
                                  />
                                </div>
                              )}

                              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
                                <div className="flex items-center gap-2 text-sm text-slate-400">
                                  <span className="font-medium text-slate-500">
                                    {formatScheduledDate(todo.scheduled_date)}
                                  </span>
                                  <span>
                                    {todo.start_time?.slice(0, 5)} - {todo.end_time?.slice(0, 5)}
                                  </span>
                                </div>

                                {/* Assignees */}
                                <div className="flex items-center -space-x-2">
                                  {(todo.assignees || []).slice(0, 3).map((assignee, i) => (
                                    <img
                                      key={assignee.id}
                                      src={assignee.avatar_url || `https://i.pravatar.cc/100?u=${assignee.id}`}
                                      alt={assignee.name || ""}
                                      className="w-8 h-8 rounded-full border-2 border-white shadow-sm hover:scale-110 hover:z-10 transition-transform duration-200"
                                      style={{ zIndex: (todo.assignees?.length || 0) - i }}
                                    />
                                  ))}
                                  {(todo.assignees?.length || 0) > 3 && (
                                    <div className="w-8 h-8 rounded-full bg-blue-500 border-2 border-white flex items-center justify-center text-white text-xs font-medium shadow-sm">
                                      +{(todo.assignees?.length || 0) - 3}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Checkbox */}
                            <button
                              onClick={() => handleToggleTodo(todo.id)}
                              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                                todo.completed
                                  ? "bg-blue-500 text-white shadow-lg shadow-blue-500/30"
                                  : "bg-slate-100 text-slate-300 hover:bg-blue-50 hover:text-blue-400"
                              }`}
                            >
                              {todo.completed ? (
                                <Check className="w-5 h-5" />
                              ) : (
                                <Circle className="w-5 h-5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {/* Activity Tab */}
            {activeTab === "activity" && (
              <div className="px-6 py-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-slate-900">Recent Activity</h2>
                  <span className="text-sm text-slate-400">Last 7 days</span>
                </div>

                {activitiesLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
                  </div>
                ) : activities.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Clock className="w-8 h-8 text-slate-400" />
                    </div>
                    <h3 className="text-lg font-medium text-slate-500">No recent activity</h3>
                    <p className="text-slate-400 mt-1">Activity will appear here</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {activities.map((activity, index) => (
                      <div
                        key={activity.id}
                        className="flex items-start gap-4 p-3 rounded-xl hover:bg-slate-50 transition-colors animate-slide-in"
                        style={{ animationDelay: `${index * 80}ms` }}
                      >
                        <div className="relative">
                          <img
                            src={activity.user?.avatar_url || `https://i.pravatar.cc/100?u=${activity.user_id}`}
                            alt={activity.user?.name || ""}
                            className="w-10 h-10 rounded-full"
                          />
                          <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white flex items-center justify-center shadow-sm">
                            {getActivityIcon(activity.type)}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-slate-900">
                            <span className="font-semibold">
                              {activity.user?.name || "Someone"}
                            </span>{" "}
                            {activity.type === "completed" && "completed"}
                            {activity.type === "created" && "created"}
                            {activity.type === "edited" && "edited"}
                            {activity.type === "deleted" && "deleted"}
                            {activity.type === "joined" && "joined"}
                            {activity.type === "archived" && "archived"}{" "}
                            <span className="font-medium">{activity.title}</span>
                          </p>
                          {activity.project && (
                            <p className="text-xs text-slate-400 mt-0.5">
                              in {activity.project}
                            </p>
                          )}
                        </div>
                        <span className="text-xs text-slate-400 whitespace-nowrap">
                          {formatTime(activity.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Task Modal */}
      {showNewTaskModal && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowNewTaskModal(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 animate-flip-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-slate-900">New Task</h2>
              <button
                onClick={() => setShowNewTaskModal(false)}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Task Title
                </label>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Enter task title..."
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Project
                </label>
                <input
                  type="text"
                  value={newTaskProject}
                  onChange={(e) => setNewTaskProject(e.target.value)}
                  placeholder="Enter project name..."
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Attachment
                </label>
                {newTaskImage ? (
                  <div className="relative">
                    <img
                      src={newTaskImage}
                      alt="Attachment preview"
                      className="w-full h-40 object-cover rounded-xl border border-slate-200"
                    />
                    <button
                      onClick={() => setNewTaskImage(null)}
                      className="absolute top-2 right-2 w-8 h-8 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center text-white transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-32 bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 hover:border-blue-300 transition-all">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleNewTaskImageUpload}
                      className="hidden"
                      disabled={imageUploading}
                    />
                    {imageUploading ? (
                      <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                    ) : (
                      <>
                        <ImagePlus className="w-8 h-8 text-slate-400 mb-2" />
                        <span className="text-sm text-slate-400">Click to upload image</span>
                        <span className="text-xs text-slate-300 mt-1">Max 5MB</span>
                      </>
                    )}
                  </label>
                )}
              </div>

              <button
                onClick={handleAddTodo}
                disabled={!newTaskTitle.trim() || isSubmitting || imageUploading}
                className="w-full py-4 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-medium rounded-xl transition-all duration-300 hover:shadow-lg hover:shadow-blue-500/30 disabled:shadow-none mt-6 flex items-center justify-center gap-2"
              >
                {isSubmitting && <Loader2 className="w-5 h-5 animate-spin" />}
                {isSubmitting ? "Creating..." : "Create Task"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Task Modal */}
      {editingTodo && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setEditingTodo(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 animate-flip-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-slate-900">Edit Task</h2>
              <button
                onClick={() => setEditingTodo(null)}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Task Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Enter task title..."
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Project
                </label>
                <input
                  type="text"
                  value={editProject}
                  onChange={(e) => setEditProject(e.target.value)}
                  placeholder="Enter project name..."
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Scheduled Date
                </label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={editStartTime}
                    onChange={(e) => setEditStartTime(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={editEndTime}
                    onChange={(e) => setEditEndTime(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Attachment
                </label>
                {editImage ? (
                  <div className="relative">
                    <img
                      src={editImage}
                      alt="Attachment preview"
                      className="w-full h-40 object-cover rounded-xl border border-slate-200"
                    />
                    <button
                      onClick={() => setEditImage(null)}
                      className="absolute top-2 right-2 w-8 h-8 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center text-white transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-32 bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 hover:border-blue-300 transition-all">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleEditImageUpload}
                      className="hidden"
                      disabled={imageUploading}
                    />
                    {imageUploading ? (
                      <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                    ) : (
                      <>
                        <ImagePlus className="w-8 h-8 text-slate-400 mb-2" />
                        <span className="text-sm text-slate-400">Click to upload image</span>
                        <span className="text-xs text-slate-300 mt-1">Max 5MB</span>
                      </>
                    )}
                  </label>
                )}
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setEditingTodo(null)}
                  className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-xl transition-all duration-300"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  disabled={!editTitle.trim() || isSubmitting || imageUploading}
                  className="flex-1 py-4 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-medium rounded-xl transition-all duration-300 hover:shadow-lg hover:shadow-blue-500/30 disabled:shadow-none flex items-center justify-center gap-2"
                >
                  {isSubmitting && <Loader2 className="w-5 h-5 animate-spin" />}
                  {isSubmitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
