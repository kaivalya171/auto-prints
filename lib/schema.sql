-- ====================================================================
-- Auto Prints — Commercial Production PostgreSQL Schema (Supabase/Neon)
-- ====================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. SHOPS TABLE
CREATE TABLE IF NOT EXISTS shops (
    id VARCHAR(64) PRIMARY KEY DEFAULT ('shop_' || substr(md5(random()::text), 1, 8)),
    slug VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    owner_name VARCHAR(255) NOT NULL DEFAULT 'Shopkeeper',
    phone VARCHAR(32) NOT NULL DEFAULT '+91 99999 00000',
    location VARCHAR(255) NOT NULL,
    pricing_bw NUMERIC(6,2) NOT NULL DEFAULT 2.00,
    pricing_color NUMERIC(6,2) NOT NULL DEFAULT 10.00,
    pricing_duplex NUMERIC(6,2) NOT NULL DEFAULT 0.00,
    upi_id VARCHAR(128) NOT NULL,
    login_id VARCHAR(64) UNIQUE,
    password_hash TEXT,
    qr_code_id VARCHAR(64) UNIQUE,
    subscription_status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (subscription_status IN ('active', 'suspended')),
    plan_tier VARCHAR(24) NOT NULL DEFAULT 'basic' CHECK (plan_tier IN ('basic', 'pro_soundbox')),
    soundbox_enabled BOOLEAN NOT NULL DEFAULT false,
    bound_device_id VARCHAR(128),
    bound_device_name VARCHAR(128),
    device_token_hash TEXT,
    is_open BOOLEAN NOT NULL DEFAULT true,
    auto_print_enabled BOOLEAN NOT NULL DEFAULT true,
    active_printer_id VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_shops_slug ON shops(slug);

-- 2. PRINTERS FLEET TABLE
CREATE TABLE IF NOT EXISTS printers (
    id VARCHAR(64) PRIMARY KEY,
    shop_id VARCHAR(64) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    model VARCHAR(255) NOT NULL,
    type VARCHAR(32) NOT NULL CHECK (type IN ('laser_bw', 'inkjet_color', 'heavy_duplex')),
    is_online BOOLEAN NOT NULL DEFAULT true,
    paper_tray_percent INT NOT NULL DEFAULT 100 CHECK (paper_tray_percent BETWEEN 0 AND 100),
    toner_percent INT NOT NULL DEFAULT 100 CHECK (toner_percent BETWEEN 0 AND 100),
    color_ink_percent INT DEFAULT 100 CHECK (color_ink_percent BETWEEN 0 AND 100),
    speed_ppm INT NOT NULL DEFAULT 25,
    status VARCHAR(32) NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'low_supplies', 'out_of_toner', 'paper_jam', 'offline')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_printers_shop ON printers(shop_id);

-- 3. PRINT JOBS TABLE
CREATE TABLE IF NOT EXISTS print_jobs (
    id VARCHAR(64) PRIMARY KEY,
    ticket_number VARCHAR(16) NOT NULL,
    shop_id VARCHAR(64) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_url TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    page_count INT NOT NULL DEFAULT 1,
    copies INT NOT NULL DEFAULT 1,
    color_mode VARCHAR(16) NOT NULL DEFAULT 'bw' CHECK (color_mode IN ('bw', 'color')),
    sides VARCHAR(16) NOT NULL DEFAULT 'single' CHECK (sides IN ('single', 'double')),
    paper_size VARCHAR(16) NOT NULL DEFAULT 'A4' CHECK (paper_size IN ('A4', 'A3', 'Legal')),
    page_range VARCHAR(64) NOT NULL DEFAULT 'all',
    total_price NUMERIC(8,2) NOT NULL DEFAULT 0.00,
    discount_amount NUMERIC(8,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(32) NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded', 'under_review', 'paid', 'printing', 'completed', 'failed', 'paused', 'refunded', 'expired')),
    payment_method VARCHAR(64) DEFAULT 'UPI',
    gateway_order_no VARCHAR(128),
    gateway_provider VARCHAR(32) DEFAULT 'direct_upi',
    utr VARCHAR(32),
    assigned_printer_name VARCHAR(255),
    rerouted_to_printer VARCHAR(255),
    checkpoint_page INT,
    refund_reason TEXT,
    progress_percent INT DEFAULT 0,
    customer_phone VARCHAR(32),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    printed_at TIMESTAMP WITH TIME ZONE,
    purged_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_jobs_shop ON print_jobs(shop_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON print_jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_ticket ON print_jobs(ticket_number);
CREATE INDEX IF NOT EXISTS idx_jobs_created ON print_jobs(created_at DESC);

-- 4. AGENT TELEMETRY TABLE
CREATE TABLE IF NOT EXISTS agent_telemetry (
    id SERIAL PRIMARY KEY,
    shop_id VARCHAR(64) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    online BOOLEAN NOT NULL DEFAULT true,
    printer_name VARCHAR(255),
    paper_tray_percent INT,
    toner_percent INT,
    color_ink_percent INT,
    spool_speed_ppm INT,
    last_ping TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_telemetry_shop ON agent_telemetry(shop_id);

-- Initial Seed for Sharma Xerox
INSERT INTO shops (id, slug, name, owner_name, phone, location, pricing_bw, pricing_color, pricing_duplex, upi_id, is_open, auto_print_enabled, active_printer_id)
VALUES (
    'shop_1',
    'sharma-xerox',
    'Sharma Xerox & Prints',
    'Amit Sharma',
    '+91 98765 43210',
    'Gate 2, VNIT Campus, Nagpur',
    2.00,
    10.00,
    0.00,
    'sharma.xerox@okaxis',
    true,
    true,
    'prn_canon_2525'
) ON CONFLICT (slug) DO NOTHING;

INSERT INTO printers (id, shop_id, name, model, type, is_online, paper_tray_percent, toner_percent, color_ink_percent, speed_ppm, status)
VALUES
    ('prn_canon_2525', 'shop_1', 'Canon imageRUNNER 2525', 'Canon iR 2525', 'laser_bw', true, 88, 62, 100, 25, 'ready'),
    ('prn_epson_l8050', 'shop_1', 'Epson EcoTank L8050', 'Epson L8050', 'inkjet_color', true, 95, 100, 84, 12, 'ready'),
    ('prn_hp_4104', 'shop_1', 'HP LaserJet Pro MFP 4104', 'HP MFP 4104fdw', 'heavy_duplex', true, 70, 91, 100, 40, 'ready')
ON CONFLICT (id) DO NOTHING;
