const path = require('node:path');
require('dotenv').config({path: path.resolve(__dirname,'../../.env')});
const root = path.resolve(__dirname,'../..');
const required = (key) => {
  const value = process.env[key];
  if (!value) throw new Error(`Falta ${key}. Revisa el archivo .env de la raíz.`);
  return value;
};
const config = {
  root,
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  bindHost: process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'),
  trustProxy: process.env.TRUST_PROXY === '1',
  publicOrigin: (process.env.PUBLIC_ORIGIN || '').replace(/\/$/, ''),
  registrationEnabled: process.env.REGISTRATION_ENABLED === 'true',
  registrationInvite: process.env.REGISTRATION_INVITE_CODE || '',
  allowAdminCreation: process.env.ALLOW_ADMIN_CREATION === 'true',
  pg: {
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || 'nova_intelligence',
    user: process.env.PGUSER || 'nova_app',
    password: required('PGPASSWORD'),
    max: 12, idleTimeoutMillis: 10000,
    statement_timeout: 30000,
    ...(process.env.PGSSL === 'true' ? {ssl: {rejectUnauthorized: true, ...(process.env.PGSSL_CA ? {ca: process.env.PGSSL_CA.replace(/\\n/g,'\n')} : {})}} : {})
  },
  jwtSecret: required('JWT_SECRET'),
  serviceKey: required('NOVA_SERVICE_KEY'),
  pythonUrl: process.env.NOVA_PYTHON_URL || 'http://127.0.0.1:8001',
  uploadsPath: path.join(root,'uploads'),
  isProduction: process.env.NODE_ENV === 'production'
};
if (config.isProduction && config.publicOrigin && !config.publicOrigin.startsWith('https://')) {
  throw new Error('PUBLIC_ORIGIN debe utilizar HTTPS en producción.');
}
if (config.jwtSecret.length < 32 || config.serviceKey.length < 32 || config.jwtSecret.includes('REEMPLAZAR') || config.serviceKey.includes('REEMPLAZAR')) {
  throw new Error('JWT_SECRET y NOVA_SERVICE_KEY deben tener al menos 32 caracteres aleatorios.');
}
module.exports = config;
