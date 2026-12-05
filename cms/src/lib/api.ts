export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001';

export async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `Error ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || data.error || detail;
    } catch {
      // Ignorar si no es JSON
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}

