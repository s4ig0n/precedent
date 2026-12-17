import { UserFacingError } from '../sources/client';

export interface ActionError {
  error: string;
}

/** Runs an action, turning failures into a message without exposing internal details. */
export async function runAction<T>(action: () => Promise<T>): Promise<T | ActionError> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof UserFacingError) return { error: error.message };
    console.error('Action failed', error);
    return { error: 'Something went wrong in Precedent. Try again, or check the app logs.' };
  }
}
