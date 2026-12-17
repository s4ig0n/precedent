import { vi } from 'vitest';

// The real package can only be imported inside the Forge runtime.
vi.mock('@forge/llm', () => ({ chat: vi.fn(), list: vi.fn() }));
