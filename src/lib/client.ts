/** Posts JSON and turns a non-2xx response into a thrown, displayable message. */
export async function postJson<T>(
  url: string,
  body: unknown,
): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }

  return data as T;
}

export function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
