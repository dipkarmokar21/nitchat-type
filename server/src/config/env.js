import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || fileURLToPath(new URL('../../.env', import.meta.url)) });

export function validateEnvironment(env = process.env) {
  if (!env.DATABASE_URL) {
    throw new Error('Missing required configuration: DATABASE_URL');
  }
  if (!/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
    throw new Error('DATABASE_URL must identify a configured PostgreSQL database');
  }
  return env;
}

validateEnvironment();
