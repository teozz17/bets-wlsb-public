import { Client } from 'pg';
import { readFileSync } from 'fs';
import path from 'path';

export const bootstrapSchema = async () => {
  const client = new Client({
    host: process.env.DB_WRITE_HOST || 'localhost',
    port: parseInt(process.env.DB_WRITE_PORT || '5433'),
    user: process.env.DB_USER || 'wlsb',
    password: process.env.DB_PASSWORD || 'wlsb_password',
    database: process.env.DB_NAME || 'wlsb',
  });

  await client.connect();
  
  try {
    // Esto es para cargar las tablas apenas arrancamos el servidor, si ya las tenemos no pasa nada igual.
    // No las sobreescribe si ya existen, no hay drama.
    // Esquema
    console.log('[Bootstrap] Ejecutando 001-schema.sql...');
    const schema = readFileSync(path.join(__dirname, './001-core-schema.sql'), 'utf8');
    await client.query(schema);
    console.log('[Bootstrap] Schema creado');

    // Funciones y Triggers
    console.log('[Bootstrap] Ejecutando 002-functions-triggers.sql...');
    const functions = readFileSync(path.join(__dirname, './002-core-functions-triggers.sql'), 'utf8');
    await client.query(functions);
    console.log('[Bootstrap] Funciones y triggers creados');

  } catch (err: any) {
    console.error('[Bootstrap ERROR]', err.message);
  } finally {
    await client.end();
  }
};