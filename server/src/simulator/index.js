import { prisma } from '../db/prisma.js';
import { ballBus } from '../realtime/ballBus.js';
import { createMatchSimulator } from './service.js';

export const simulator = createMatchSimulator({ prisma, ballBus });
