import { vi } from 'vitest';

// Mock server-only before any code imports it
vi.mock('server-only', () => ({}));
