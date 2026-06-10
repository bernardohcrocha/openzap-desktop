import { getDb } from "./db"

// Fixed desktop user — single-user app, no auth needed
export const DESKTOP_USER_ID = "00000000-0000-0000-0000-000000000001"

export async function initDb() {
  const db = getDb()

  // pglite is PostgreSQL-compatible, so we keep PG syntax
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS whatsapp_connections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_name TEXT NOT NULL,
      phone_number TEXT,
      status TEXT NOT NULL DEFAULT 'disconnected',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, session_name)
    );

    CREATE TABLE IF NOT EXISTS contact_lists (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      list_id UUID NOT NULL REFERENCES contact_lists(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL DEFAULT '',
      first_name TEXT,
      phone TEXT NOT NULL,
      metadata JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      connection_id UUID REFERENCES whatsapp_connections(id) ON DELETE SET NULL,
      list_id UUID NOT NULL REFERENCES contact_lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      message_template JSONB,
      min_interval_sec INT NOT NULL DEFAULT 300,
      max_interval_sec INT NOT NULL DEFAULT 600,
      status TEXT NOT NULL DEFAULT 'draft',
      scheduled_at_utc TIMESTAMPTZ,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      send_window_start_local TIME,
      send_window_end_local TIME,
      total_contacts INT NOT NULL DEFAULT 0,
      sent_count INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS message_blocks (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      position INT NOT NULL,
      original_text TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(campaign_id, position)
    );

    CREATE TABLE IF NOT EXISTS block_variations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      block_id UUID NOT NULL REFERENCES message_blocks(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS campaign_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      contact_id UUID NOT NULL REFERENCES contacts(id),
      phone TEXT NOT NULL,
      variation_id UUID REFERENCES block_variations(id),
      selected_variations JSONB NOT NULL DEFAULT '[]'::jsonb,
      assembled_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      error TEXT,
      retry_count INT NOT NULL DEFAULT 0,
      provider_message_id TEXT,
      ack_status INT NOT NULL DEFAULT 0,
      sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ai_settings (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      api_key TEXT,
      model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    INSERT INTO users (id, email, full_name, role)
    VALUES ('${DESKTOP_USER_ID}', 'user@openzap.local', 'OpenZap User', 'admin')
    ON CONFLICT (id) DO NOTHING;
  `)
}
