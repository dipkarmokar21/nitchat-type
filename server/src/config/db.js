import './env.js';
import { PrismaClient } from '@prisma/client';

// Missing configuration and connection failures must never select a partial database.
const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});
export default prisma;
