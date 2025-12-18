-- FUNCTIONS y TRIGGERS

-- Función para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger para events
DROP TRIGGER IF EXISTS update_events_updated_at ON events;
CREATE TRIGGER update_events_updated_at BEFORE UPDATE ON events 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Trigger para users
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Trigger para wallets
DROP TRIGGER IF EXISTS update_wallets_updated_at ON wallets;
CREATE TRIGGER update_wallets_updated_at BEFORE UPDATE ON wallets 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Trigger para bets
DROP TRIGGER IF EXISTS update_bets_updated_at ON bets;
CREATE TRIGGER update_bets_updated_at BEFORE UPDATE ON bets 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Función para crear wallet automáticamente al crear usuario
CREATE OR REPLACE FUNCTION create_wallet_for_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO wallets (user_id, balance, currency)
    VALUES (NEW.id, 0.00, 'USD');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger para crear wallet
DROP TRIGGER IF EXISTS trigger_create_wallet ON users;
CREATE TRIGGER trigger_create_wallet 
    AFTER INSERT ON users
    FOR EACH ROW EXECUTE FUNCTION create_wallet_for_new_user();

-- Función para asegurarse de que un evento esté finalizado antes de ponerle resultado
CREATE OR REPLACE FUNCTION ensure_event_finished_before_result()
RETURNS TRIGGER AS $$
DECLARE
  ev_status VARCHAR(20);
BEGIN
  SELECT status INTO ev_status
  FROM events
  WHERE id = NEW.event_id;

  IF ev_status IS NULL THEN
    RAISE EXCEPTION 'El evento no existe.';
  END IF;

  IF ev_status <> 'finished' THEN
    RAISE EXCEPTION 'No se puede registrar resultado: el evento aún no está finalizado.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger para validar resultado antes de insertar
DROP TRIGGER IF EXISTS trg_event_results_before_insert ON event_results;
CREATE TRIGGER trg_event_results_before_insert
BEFORE INSERT ON event_results
FOR EACH ROW
EXECUTE FUNCTION ensure_event_finished_before_result();