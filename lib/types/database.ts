export type MessageType = "mention" | "comment" | "invite" | "system";
export type ActivityType = "completed" | "created" | "edited" | "deleted" | "joined" | "archived";

export interface Profile {
  id: string;
  name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Todo {
  id: string;
  user_id: string;
  title: string;
  project: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  completed: boolean;
  archived: boolean;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  // Joined data
  assignees?: Profile[];
}

export interface TodoAssignee {
  id: string;
  todo_id: string;
  user_id: string;
  created_at: string;
  // Joined data
  profile?: Profile;
}

export interface Message {
  id: string;
  user_id: string;
  from_user_id: string | null;
  type: MessageType;
  title: string;
  content: string | null;
  read: boolean;
  related_todo_id: string | null;
  created_at: string;
  // Joined data
  from_user?: Profile;
}

export interface Activity {
  id: string;
  user_id: string;
  type: ActivityType;
  title: string;
  project: string | null;
  target_id: string | null;
  target_type: string;
  created_at: string;
  // Joined data
  user?: Profile;
}

export interface CreateTodoInput {
  title: string;
  project?: string;
  scheduled_date?: string;
  start_time?: string;
  end_time?: string;
  image_url?: string;
}

export interface UpdateTodoInput {
  title?: string;
  project?: string;
  scheduled_date?: string;
  start_time?: string;
  end_time?: string;
  completed?: boolean;
  archived?: boolean;
  image_url?: string | null;
}

export interface CreateMessageInput {
  user_id: string;
  from_user_id?: string;
  type: MessageType;
  title: string;
  content?: string;
  related_todo_id?: string;
}
