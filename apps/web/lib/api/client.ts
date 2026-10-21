const DEFAULT_API_URL = "http://localhost:3002";
const DEFAULT_REVALIDATE_SECONDS = 300;

export function getApiBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_API_URL ?? process.env.API_URL ?? DEFAULT_API_URL
  );
}

type ApiFetchOptions = RequestInit & {
  revalidate?: number;
};

export class ApiRequestError extends Error {
  constructor(readonly status: number) {
    super(`API request failed: ${status}`);
  }
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { revalidate = DEFAULT_REVALIDATE_SECONDS, ...init } = options;
  const url = `${getApiBaseUrl()}${path}`;
  const inventory = path.startsWith("/public/properties");

  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...init.headers,
    },
    cache: inventory ? "no-store" : init.cache,
    next: inventory
      ? {
          tags: [
            `property-inventory:${new URL(url).searchParams.get("tenantId") ?? ""}`,
          ],
        }
      : { revalidate },
  });

  if (!response.ok) {
    throw new ApiRequestError(response.status);
  }

  return response.json() as Promise<T>;
}
