import { describe, expect, it } from 'vitest';
import { helloWorld } from '../src/actions/hello-world';

describe('helloWorld', () => {
  it('confirms the connection without a message', () => {
    expect(helloWorld({})).toBe('Precedent is connected.');
  });

  it('echoes a message and caps its length', () => {
    expect(helloWorld({ message: ' hi ' })).toBe('Precedent is connected. You said: hi');
    expect(helloWorld({ message: 'x'.repeat(5000) }).length).toBeLessThan(300);
  });

  it('ignores input that is not text', () => {
    expect(helloWorld({ message: 42 })).toBe('Precedent is connected.');
  });
});
