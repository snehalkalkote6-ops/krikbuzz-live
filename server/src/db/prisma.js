import { PrismaClient } from '@prisma/client';

// One shared PrismaClient instance for the backend server
export const prisma = new PrismaClient();
