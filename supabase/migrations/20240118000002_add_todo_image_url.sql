-- Add image_url field to todos table for attachment support
ALTER TABLE todos
ADD COLUMN image_url TEXT;

-- Add comment for documentation
COMMENT ON COLUMN todos.image_url IS 'URL of the attached image stored in my-todo bucket';
