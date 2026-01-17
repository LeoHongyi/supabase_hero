-- ============================================
-- 1. Create profiles table (用户资料表)
-- ============================================
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create trigger to auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', 'https://i.pravatar.cc/100?u=' || NEW.id)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- 2. Create todos table (任务表)
-- ============================================
CREATE TABLE IF NOT EXISTS todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  project TEXT DEFAULT 'Personal',
  scheduled_date DATE DEFAULT CURRENT_DATE,
  start_time TIME DEFAULT '09:00',
  end_time TIME DEFAULT '10:00',
  completed BOOLEAN DEFAULT FALSE,
  archived BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_todos_user_id ON todos(user_id);
CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed);
CREATE INDEX IF NOT EXISTS idx_todos_archived ON todos(archived);

-- ============================================
-- 3. Create todo_assignees table (任务分配表)
-- ============================================
CREATE TABLE IF NOT EXISTS todo_assignees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  todo_id UUID NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(todo_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_todo_assignees_todo_id ON todo_assignees(todo_id);
CREATE INDEX IF NOT EXISTS idx_todo_assignees_user_id ON todo_assignees(user_id);

-- ============================================
-- 4. Create message_type enum
-- ============================================
DO $$ BEGIN
  CREATE TYPE message_type AS ENUM ('mention', 'comment', 'invite', 'system');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- ============================================
-- 5. Create messages table (消息表)
-- ============================================
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  from_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  type message_type NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  content TEXT,
  read BOOLEAN DEFAULT FALSE,
  related_todo_id UUID REFERENCES todos(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_read ON messages(read);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at DESC);

-- ============================================
-- 6. Create activity_type enum
-- ============================================
DO $$ BEGIN
  CREATE TYPE activity_type AS ENUM ('completed', 'created', 'edited', 'deleted', 'joined', 'archived');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- ============================================
-- 7. Create activities table (活动记录表)
-- ============================================
CREATE TABLE IF NOT EXISTS activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type activity_type NOT NULL,
  title TEXT NOT NULL,
  project TEXT,
  target_id UUID,
  target_type TEXT DEFAULT 'todo',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activities_user_id ON activities(user_id);
CREATE INDEX IF NOT EXISTS idx_activities_created_at ON activities(created_at DESC);

-- ============================================
-- 8. Enable Row Level Security (RLS)
-- ============================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;

-- ============================================
-- 9. Create RLS Policies for profiles
-- ============================================
CREATE POLICY "Users can view all profiles"
  ON profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id);

-- ============================================
-- 10. Create RLS Policies for todos
-- ============================================
CREATE POLICY "Users can view own todos"
  ON todos FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can create own todos"
  ON todos FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own todos"
  ON todos FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can delete own todos"
  ON todos FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ============================================
-- 11. Create RLS Policies for todo_assignees
-- ============================================
CREATE POLICY "Users can view assignees of own todos"
  ON todo_assignees FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM todos
      WHERE todos.id = todo_assignees.todo_id
      AND todos.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage assignees of own todos"
  ON todo_assignees FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM todos
      WHERE todos.id = todo_assignees.todo_id
      AND todos.user_id = auth.uid()
    )
  );

-- ============================================
-- 12. Create RLS Policies for messages
-- ============================================
CREATE POLICY "Users can view own messages"
  ON messages FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can update own messages (mark as read)"
  ON messages FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can send messages"
  ON messages FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- ============================================
-- 13. Create RLS Policies for activities
-- ============================================
CREATE POLICY "Users can view all activities"
  ON activities FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can create activities"
  ON activities FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

-- ============================================
-- 14. Create function to log activity
-- ============================================
CREATE OR REPLACE FUNCTION log_activity(
  p_type activity_type,
  p_title TEXT,
  p_project TEXT DEFAULT NULL,
  p_target_id UUID DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_activity_id UUID;
BEGIN
  INSERT INTO activities (user_id, type, title, project, target_id)
  VALUES (auth.uid(), p_type, p_title, p_project, p_target_id)
  RETURNING id INTO v_activity_id;

  RETURN v_activity_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- 15. Create trigger to auto-log todo activities
-- ============================================
CREATE OR REPLACE FUNCTION log_todo_activity()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO activities (user_id, type, title, project, target_id)
    VALUES (NEW.user_id, 'created', NEW.title, NEW.project, NEW.id);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    -- Log completion
    IF OLD.completed = FALSE AND NEW.completed = TRUE THEN
      INSERT INTO activities (user_id, type, title, project, target_id)
      VALUES (NEW.user_id, 'completed', NEW.title, NEW.project, NEW.id);
    -- Log archiving
    ELSIF OLD.archived = FALSE AND NEW.archived = TRUE THEN
      INSERT INTO activities (user_id, type, title, project, target_id)
      VALUES (NEW.user_id, 'archived', NEW.title, NEW.project, NEW.id);
    -- Log editing (only if title or project changed)
    ELSIF OLD.title != NEW.title OR OLD.project != NEW.project THEN
      INSERT INTO activities (user_id, type, title, project, target_id)
      VALUES (NEW.user_id, 'edited', NEW.title, NEW.project, NEW.id);
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO activities (user_id, type, title, project, target_id)
    VALUES (OLD.user_id, 'deleted', OLD.title, OLD.project, OLD.id);
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_todo_change ON todos;
CREATE TRIGGER on_todo_change
  AFTER INSERT OR UPDATE OR DELETE ON todos
  FOR EACH ROW EXECUTE FUNCTION log_todo_activity();

-- ============================================
-- 16. Create function to update updated_at
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_todos_updated_at ON todos;
CREATE TRIGGER update_todos_updated_at
  BEFORE UPDATE ON todos
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
