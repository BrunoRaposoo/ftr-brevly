const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? "http://localhost:3333";

export interface CreateLinkResponse {
  id: string;
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: string;
}

export async function createLink(originalUrl: string): Promise<CreateLinkResponse> {
  const res = await fetch(`${BACKEND_URL}/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ originalUrl }),
  });
  if (!res.ok) {
    throw new Error("Falha ao criar link");
  }
  return res.json();
}
