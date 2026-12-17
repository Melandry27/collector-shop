import { setupWorker } from 'msw/browser';
import { createHandlers, createMockDb } from './handlers';

export const worker = setupWorker(...createHandlers(createMockDb(), 250));
