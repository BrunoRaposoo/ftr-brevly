const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? "http://localhost:3333";

export interface CreateLinkResponse {
  id: string;
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: string;
}

export interface LinkItem {
  id: string;
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: string;
}

export interface ListLinksResponse {
  data: LinkItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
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

export async function listLinks(page = 1, pageSize = 10): Promise<ListLinksResponse> {
  const res = await fetch(`${BACKEND_URL}/links?page=${page}&pageSize=${pageSize}`);
  if (!res.ok) {
    throw new Error("Falha ao carregar links");
  }
  return res.json();
}

export interface IncrementAccessResponse {
  id: string;
  accessCount: number;
}

export async function resolveLink(slug: string): Promise<LinkItem> {
  const res = await fetch(`${BACKEND_URL}/links/${slug}`);
  if (!res.ok) {
    throw new Error("Link não encontrado");
  }
  return res.json();
}

export async function incrementAccess(id: string): Promise<IncrementAccessResponse> {
  const res = await fetch(`${BACKEND_URL}/links/${id}/access`, { method: "POST" });
  if (!res.ok) {
    throw new Error("Falha ao incrementar acessos");
  }
  return res.json();
}

export async function deleteLink(id: string): Promise<void> {
  const res = await fetch(`${BACKEND_URL}/links/${id}`, { method: "DELETE" });
  if (!res.ok) {
    throw new Error("Falha ao excluir link");
  }
}

export async function exportCsv(): Promise<string> {
  const res = await fetch(`${BACKEND_URL}/links/export/csv`);
  if (!res.ok) {
    throw new Error("Falha ao exportar CSV");
  }
  const body = (await res.json()) as { url: string };
  return body.url;
}
