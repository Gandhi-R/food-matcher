
export async function postForJson<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", ...init });
  } catch {
    throw new Error("Tidak bisa terhubung ke server. Cek koneksi internet kamu.");
  }

  const text = await response.text();
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    // bukan JSON, ditangani di bawah
  }

  if (!response.ok || data === null) {
    const message = (data as { error?: string } | null)?.error;
    if (message) throw new Error(message);
    if (response.status === 504 || response.status === 408) {
      throw new Error("Server terlalu lama merespons. Coba lagi sebentar.");
    }
    throw new Error("Server sedang bermasalah. Coba lagi beberapa saat lagi.");
  }

  return data as T;
}