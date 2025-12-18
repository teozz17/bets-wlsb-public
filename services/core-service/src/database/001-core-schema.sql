-- PostgreSQL Schema para el Core System de Apuestas

--Schema
CREATE SCHEMA IF NOT EXISTS wlsb_core;
SET search_path TO wlsb_core, public;


-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- USERS y AUTH

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255),
  role VARCHAR(20) DEFAULT 'user', -- 'user', 'fiscal', 'admin'
  
  -- Para usuarios externos
  oauth_provider VARCHAR(50), -- 'google', null
  oauth_id VARCHAR(255), -- ID de Google
  
  -- Para usuarios internos (fiscales/admins)
  password_hash VARCHAR(255), -- bcrypt hash, solo para fiscales/admins
  
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  -- Constraint: fiscales DEBEN tener password, usuarios NO
  CONSTRAINT check_auth_method CHECK (
    (role = 'user' AND oauth_provider IS NOT NULL AND password_hash IS NULL) OR
    (role IN ('fiscal', 'admin') AND password_hash IS NOT NULL AND oauth_provider IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_oauth ON users(oauth_provider, oauth_id);

-- EVENTS

CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  core_event_id VARCHAR(64) UNIQUE NOT NULL,
  lso_event_id VARCHAR(20) NOT NULL,
  local_team VARCHAR(100) NOT NULL,
  visitor_team VARCHAR(100) NOT NULL,
  championship VARCHAR(100) NOT NULL,
  local_dividend DECIMAL(10,2) NOT NULL,
  draw_dividend DECIMAL(10,2) NOT NULL,
  visitor_dividend DECIMAL(10,2) NOT NULL,
  start_date TIMESTAMP NOT NULL,
  finish_date TIMESTAMP,
  status VARCHAR(20) DEFAULT 'upcoming', -- 'upcoming', 'live', 'finished', 'force_finished'
  fiscal_id UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_core_id ON events(core_event_id);
CREATE INDEX IF NOT EXISTS idx_events_lso_id ON events(lso_event_id);
CREATE INDEX IF NOT EXISTS idx_events_championship ON events(championship);
CREATE INDEX IF NOT EXISTS idx_events_start_date ON events(start_date DESC);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_finish_date ON events(finish_date) WHERE finish_date IS NOT NULL;

-- BETS

CREATE TABLE IF NOT EXISTS bets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  bet_option VARCHAR(20) NOT NULL, -- 'local', 'draw', 'visitor'
  amount DECIMAL(15,2) NOT NULL CHECK (amount > 0),
  dividend_at_bet_time DECIMAL(10,2) NOT NULL,
  potential_winning DECIMAL(15,2) NOT NULL, -- amount * dividend
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'won', 'lost', 'refunded'
  result_processed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bets_user ON bets(user_id);
CREATE INDEX IF NOT EXISTS idx_bets_event ON bets(event_id);
CREATE INDEX IF NOT EXISTS idx_bets_status ON bets(status);
CREATE INDEX IF NOT EXISTS idx_bets_created_at ON bets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bets_user_status ON bets(user_id, status);

-- WALLETS

CREATE TABLE IF NOT EXISTS wallets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  balance DECIMAL(15,2) DEFAULT 0.00 NOT NULL CHECK (balance >= 0),
  currency VARCHAR(3) DEFAULT 'USD',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);

-- WALLET TRANSACTIONS

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  transaction_type VARCHAR(20) NOT NULL, -- 'deposit', 'withdrawal', 'bet_placed', 'bet_won', 'bet_refund'
  amount DECIMAL(15,2) NOT NULL, -- Positivo para ingresos, negativo para egresos
  balance_before DECIMAL(15,2) NOT NULL,
  balance_after DECIMAL(15,2) NOT NULL,
  
  -- Referencias opcionales según tipo
  bet_id UUID, -- Si es bet_placed, bet_won, bet_refund
  payment_method VARCHAR(50), -- 'credit_card', 'bank_transfer', etc (solo para deposit)
  payment_gateway_transaction_id VARCHAR(255), -- ID del gateway externo
  payment_gateway_response TEXT, -- JSON con respuesta completa del gateway
  
  description TEXT,
  metadata JSONB, -- Datos adicionales flexibles
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (bet_id, transaction_type)
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_wallet ON wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_type ON wallet_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_date ON wallet_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_bet ON wallet_transactions(bet_id) WHERE bet_id IS NOT NULL;

-- EVENT RESULTS

CREATE TABLE IF NOT EXISTS event_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id INTEGER UNIQUE NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  fiscal_id UUID REFERENCES users(id),
  local_goals INTEGER NOT NULL CHECK (local_goals >= 0),
  visitor_goals INTEGER NOT NULL CHECK (visitor_goals >= 0),
  result VARCHAR(20) NOT NULL, -- 'local', 'draw', 'visitor'
  
  -- Estadísticas del evento
  total_bets INTEGER DEFAULT 0,
  total_winning_bets INTEGER DEFAULT 0,
  total_amount_received DECIMAL(15,2) DEFAULT 0,
  total_amount_paid DECIMAL(15,2) DEFAULT 0,
  profitability DECIMAL(15,2) DEFAULT 0, -- total_received - total_paid
  
  confirmed_at TIMESTAMP DEFAULT NOW(),
  processed_at TIMESTAMP -- Cuando se procesaron los pagos
);

CREATE INDEX IF NOT EXISTS idx_event_results_event ON event_results(event_id);
CREATE INDEX IF NOT EXISTS idx_event_results_confirmed ON event_results(confirmed_at DESC);

-- APPROVAL CRITERIA

CREATE TABLE IF NOT EXISTS dynamic_rules (
    id SERIAL PRIMARY KEY,
    field_path VARCHAR(255) NOT NULL, -- 'computed_multiplication'
    operator VARCHAR(50) NOT NULL,    -- 'GREATER_THAN', 'CONTAINS'
    value VARCHAR(255) NOT NULL,      -- Valor
    error_message TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    CONSTRAINT unique_rule_definition UNIQUE (field_path, operator, value)
);

-- VISTAS PARA REPORTES

-- Vista para reporte de rentabilidad por evento
CREATE OR REPLACE VIEW event_profitability_report AS
SELECT 
    e.id,
    e.core_event_id,
    e.lso_event_id,
    e.local_team,
    e.visitor_team,
    e.championship,
    e.start_date,
    e.finish_date,
    er.local_goals,
    er.visitor_goals,
    er.result,
    er.total_bets,
    er.total_winning_bets,
    er.total_amount_received,
    er.total_amount_paid,
    er.profitability,
    er.confirmed_at
FROM events e
INNER JOIN event_results er ON e.id = er.event_id;

-- Vista para reporte de rentabilidad semanal - extra por us
CREATE OR REPLACE VIEW weekly_profitability_report AS
SELECT 
    DATE_TRUNC('week', CURRENT_DATE) as week_start,
    COUNT(e.id) as total_events,
    COUNT(CASE WHEN e.status = 'finished' THEN 1 END) as finished_events,
    COUNT(CASE WHEN e.status IN ('upcoming', 'live') THEN 1 END) as pending_events,
    COALESCE(SUM(er.total_bets), 0) as total_bets,
    COALESCE(SUM(er.total_winning_bets), 0) as total_winning_bets,
    COALESCE(SUM(er.total_amount_received), 0) as total_amount_received,
    COALESCE(SUM(er.total_amount_paid), 0) as total_amount_paid,
    COALESCE(SUM(er.profitability), 0) as total_profitability
FROM events e
LEFT JOIN event_results er ON e.id = er.event_id
WHERE DATE_TRUNC('week', e.start_date) = DATE_TRUNC('week', CURRENT_DATE)
GROUP BY DATE_TRUNC('week', CURRENT_DATE)
ORDER BY week_start DESC;

-- Vista para eventos populares
CREATE OR REPLACE VIEW popular_events AS
SELECT 
    e.core_event_id,
    e.lso_event_id,
    e.local_team,
    e.visitor_team,
    e.championship,
    e.start_date,
    e.status,
    COUNT(b.id) as total_bets,
    SUM(b.amount) as total_bet_volume,
    COUNT(DISTINCT b.user_id) as unique_bettors,
    AVG(b.amount) as avg_bet_amount
FROM events e
LEFT JOIN bets b ON e.id = b.event_id
GROUP BY e.id, e.core_event_id, e.lso_event_id, e.local_team, e.visitor_team, e.championship, e.start_date, e.status
HAVING COUNT(b.id) > 0
ORDER BY total_bet_volume DESC;


-- DATA DE INICIO

-- Usuario demo para testing
INSERT INTO users (email, name, role, oauth_provider, oauth_id) VALUES
  ('usuario@example.com', 'Usuario Demo', 'user', 'google', 'google_12345')
ON CONFLICT (email) DO NOTHING;

-- Usuario fiscal para testing (password: 'fiscal123' hasheado con bcrypt)
-- Hash generado con: bcrypt.hash('fiscal123', 10)
INSERT INTO users (email, name, role, password_hash) VALUES
  ('fiscal@wlsb.com', 'Fiscal Demo', 'fiscal', '$2a$10$o4xVgDSbs3lwbj4WND3vpu8/sMTVEokArgjKHy8pvrKh4mPihwV76')
ON CONFLICT (email) DO NOTHING;

-- Inserta un Wallet para el usuario Fiscal con un saldo inicial de 0.00 USD.
INSERT INTO wlsb_core.wallets (user_id, balance, currency) 
VALUES (
    (SELECT id FROM users WHERE email = 'fiscal@wlsb.com'),
    0.00, 
    'USD'
) 
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO dynamic_rules (field_path, operator, value, error_message, is_active) VALUES 
-- Regla: Campeonato / Liga de posibles fraudes
('championship', 'CONTAINS', 'Copa Fraude', 'Liga detectada como fraudulenta', TRUE),

-- Regla: Multiplicación de dividendos supera 20 
('computed_multiplication', 'GREATER_THAN', '20', 'Multiplicación de dividendos excede el límite de seguridad', TRUE),

-- Regla: Algún dividendo mayor a 6 
('computed_max_dividend', 'GREATER_THAN', '6', 'Un dividendo individual excede el máximo permitido', TRUE)
ON CONFLICT (field_path, operator, value) DO NOTHING;

-- Las wallets se crean automáticamente con el trigger

-- Comentarios de documentación
COMMENT ON TABLE users IS 'Usuarios de la plataforma (apostadores y fiscales)';
COMMENT ON TABLE wallets IS 'Billeteras de usuarios - una por usuario (balance actual)';
COMMENT ON TABLE wallet_transactions IS 'Historial completo de movimientos de dinero';
COMMENT ON TABLE events IS 'Eventos deportivos validados y aceptados desde el LSO';
COMMENT ON TABLE bets IS 'Apuestas realizadas por los usuarios';
COMMENT ON TABLE event_results IS 'Resultados confirmados de eventos finalizados';
COMMENT ON TABLE dynamic_rules IS 'Criterios configurables para filtrar eventos';