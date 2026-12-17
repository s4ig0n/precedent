const MAX_ECHO_LENGTH = 200;

export interface HelloWorldPayload {
  message?: unknown;
}

/** Connectivity check: proves a client can reach the deployed app. */
export function helloWorld(payload: HelloWorldPayload = {}): string {
  const message = typeof payload.message === 'string' ? payload.message.trim() : '';
  const echo = message ? ` You said: ${message.slice(0, MAX_ECHO_LENGTH)}` : '';
  return `Precedent is connected.${echo}`;
}
