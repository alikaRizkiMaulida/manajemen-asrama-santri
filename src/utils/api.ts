export interface ApiParseResult<T = Record<string, any>> {
  ok: boolean;
  status: number;
  data: T & { error?: string };
}

export async function readApiJson<T = Record<string, any>>(
  res: Response
): Promise<ApiParseResult<T>> {
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const data = (await res.json()) as T & { error?: string };
      return { ok: res.ok, status: res.status, data };
    } catch {
      return {
        ok: false,
        status: res.status,
        data: {
          error: `Respons JSON dari server tidak valid (HTTP ${res.status}).`,
        } as T & { error?: string },
      };
    }
  }

  let textPreview = '';
  try {
    const raw = await res.text();
    textPreview = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  } catch {
    textPreview = '';
  }

  return {
    ok: false,
    status: res.status,
    data: {
      error:
        res.status === 404
          ? 'Endpoint /api tidak ditemukan di server (HTTP 404). Pastikan vercel.json dan api/index.ts sudah ter-deploy di Vercel.'
          : `Server tidak mengembalikan respons JSON yang valid (HTTP ${res.status})${textPreview ? `: ${textPreview}` : '.'}`,
    } as T & { error?: string },
  };
}
