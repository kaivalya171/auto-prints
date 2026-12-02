-- ====================================================================
-- Auto Prints — Complete Production Supabase Schema & Storage Setup
-- Paste and Run ONCE inside Supabase SQL Editor
-- ====================================================================

CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL DEFAULT 'Shopkeeper',
  phone TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  pricing JSONB NOT NULL DEFAULT '{"bwPerPage":2,"colorPerPage":10,"duplexExtra":0}'::jsonb,
  upi_id TEXT NOT NULL DEFAULT '',
  upi_gateway JSONB NOT NULL DEFAULT '{"provider":"direct_upi"}'::jsonb,
  is_open BOOLEAN NOT NULL DEFAULT true,
  notice_message TEXT NOT NULL DEFAULT '',
  auto_print_enabled BOOLEAN NOT NULL DEFAULT true,
  printer_name TEXT NOT NULL DEFAULT 'Default Printer',
  printers JSONB NOT NULL DEFAULT '[]'::jsonb,
  active_printer_id TEXT NOT NULL DEFAULT '',
  bulk_discount_threshold INTEGER NOT NULL DEFAULT 0,
  bulk_discount_percent INTEGER NOT NULL DEFAULT 0,
  login_id TEXT UNIQUE,
  password_hash TEXT,
  qr_code_id TEXT UNIQUE,
  subscription_status TEXT NOT NULL DEFAULT 'active' CHECK (subscription_status IN ('active', 'suspended')),
  plan_tier TEXT NOT NULL DEFAULT 'basic' CHECK (plan_tier IN ('basic', 'pro_soundbox')),
  soundbox_enabled BOOLEAN NOT NULL DEFAULT false,
  bound_device_id TEXT,
  bound_device_name TEXT,
  device_token_hash TEXT,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shops_slug ON shops(slug);
CREATE INDEX IF NOT EXISTS idx_shops_qr_code_id ON shops(qr_code_id);
CREATE INDEX IF NOT EXISTS idx_shops_login_id ON shops(login_id);
CREATE INDEX IF NOT EXISTS idx_shops_device_token ON shops(device_token_hash);

CREATE TABLE IF NOT EXISTS print_jobs (
  id TEXT PRIMARY KEY,
  ticket_number TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  page_count INTEGER NOT NULL DEFAULT 1,
  copies INTEGER NOT NULL DEFAULT 1,
  color_mode TEXT NOT NULL DEFAULT 'bw',
  sides TEXT NOT NULL DEFAULT 'double',
  page_range TEXT NOT NULL DEFAULT 'all',
  paper_size TEXT NOT NULL DEFAULT 'A4',
  total_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'uploaded',
  payment_id TEXT,
  payment_method TEXT,
  gateway_order_no TEXT,
  gateway_provider TEXT,
  utr TEXT,
  utr_attempts INTEGER DEFAULT 0,
  utr_submitted_at TIMESTAMPTZ,
  payment_expires_at TIMESTAMPTZ,
  last_gateway_checked_at TIMESTAMPTZ,
  assigned_printer_name TEXT,
  progress_percent INTEGER DEFAULT 0,
  error_message TEXT,
  customer_phone TEXT,
  checkpoint_page INTEGER,
  rerouted_to_printer TEXT,
  refund_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  printed_at TIMESTAMPTZ,
  purged_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_jobs_shop_created ON print_jobs(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_gateway_order ON print_jobs(gateway_order_no);

CREATE TABLE IF NOT EXISTS qr_sessions (
  token TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  qr_code_id TEXT NOT NULL,
  bound_cookie_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_qr_sessions_shop ON qr_sessions(shop_id);

CREATE TABLE IF NOT EXISTS agent_status (
  shop_id TEXT PRIMARY KEY REFERENCES shops(id) ON DELETE CASCADE,
  online BOOLEAN NOT NULL DEFAULT true,
  last_ping TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  printer_name TEXT NOT NULL DEFAULT 'Default Printer',
  paper_tray_percent INTEGER NOT NULL DEFAULT 100,
  toner_percent INTEGER NOT NULL DEFAULT 100,
  color_ink_percent INTEGER DEFAULT 100,
  spool_speed_ppm INTEGER NOT NULL DEFAULT 25,
  hardware_status TEXT
);

CREATE TABLE IF NOT EXISTS processed_webhook_events (
  event_id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_counters (
  name TEXT PRIMARY KEY,
  value BIGINT NOT NULL DEFAULT 0
);

INSERT INTO app_counters (name, value) VALUES ('ticket_sequence', 0)
ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE FUNCTION next_ticket_sequence()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  next_val BIGINT;
BEGIN
  UPDATE app_counters
  SET value = value + 1
  WHERE name = 'ticket_sequence'
  RETURNING value INTO next_val;

  IF next_val IS NULL THEN
    INSERT INTO app_counters (name, value) VALUES ('ticket_sequence', 1)
    ON CONFLICT (name) DO UPDATE SET value = app_counters.value + 1
    RETURNING value INTO next_val;
  END IF;

  RETURN next_val;
END;
$$;

-- Create Private Supabase Storage Bucket for Customer Print Files (Zero-Retention Auto-Purge)
INSERT INTO storage.buckets (id, name, public)
VALUES ('print-uploads', 'print-uploads', false)
ON CONFLICT (id) DO NOTHING;

-- Grant full API access to server-side service_role and block public anon table access via RLS
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.next_ticket_sequence() TO service_role;

ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.print_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processed_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_counters ENABLE ROW LEVEL SECURITY;
