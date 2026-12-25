import { EventEmitter } from 'node:events';

export const ballBus = new EventEmitter();
ballBus.setMaxListeners(0);
