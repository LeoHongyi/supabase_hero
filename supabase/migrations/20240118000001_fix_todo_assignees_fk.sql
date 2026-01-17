-- First, ensure all users in auth.users have a profile
INSERT INTO profiles (id, name, avatar_url)
SELECT
  id,
  COALESCE(raw_user_meta_data->>'name', split_part(email, '@', 1)),
  COALESCE(raw_user_meta_data->>'avatar_url', 'https://i.pravatar.cc/100?u=' || id)
FROM auth.users
WHERE id NOT IN (SELECT id FROM profiles)
ON CONFLICT (id) DO NOTHING;

-- Clean up any orphaned activities (user_id not in profiles)
DELETE FROM activities
WHERE user_id NOT IN (SELECT id FROM profiles);

-- Clean up any orphaned todo_assignees
DELETE FROM todo_assignees
WHERE user_id NOT IN (SELECT id FROM profiles);

-- Clean up any orphaned messages
DELETE FROM messages
WHERE from_user_id IS NOT NULL
AND from_user_id NOT IN (SELECT id FROM profiles);

-- Add foreign key from todo_assignees.user_id to profiles.id
-- This allows PostgREST to detect the relationship for joins
ALTER TABLE todo_assignees
ADD CONSTRAINT todo_assignees_user_id_fkey_profiles
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- Also fix messages.from_user_id to reference profiles for the same reason
ALTER TABLE messages
ADD CONSTRAINT messages_from_user_id_fkey_profiles
FOREIGN KEY (from_user_id) REFERENCES profiles(id) ON DELETE SET NULL;

-- And activities.user_id
ALTER TABLE activities
ADD CONSTRAINT activities_user_id_fkey_profiles
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
