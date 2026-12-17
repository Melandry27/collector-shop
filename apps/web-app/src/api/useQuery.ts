import { useCallback, useEffect, useState } from 'react';

type State<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: unknown };

/** Lecture asynchrone liée à une clé ; une réponse arrivée après un changement de clé est ignorée. */
export function useQuery<T>(key: string, load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const id = `${attempt}:${key}`;
  const [result, setResult] = useState<{ id: string; state: State<T> }>({
    id,
    state: { status: 'loading' },
  });

  useEffect(() => {
    let active = true;
    load().then(
      (data) => active && setResult({ id, state: { status: 'success', data } }),
      (error: unknown) => active && setResult({ id, state: { status: 'error', error } }),
    );
    return () => {
      active = false;
    };
    // `load` est recréée à chaque rendu : c'est `key` qui décide d'une nouvelle lecture.
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const state: State<T> = result.id === id ? result.state : { status: 'loading' };
  return { ...state, retry };
}
