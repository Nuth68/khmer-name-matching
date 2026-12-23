export async function fetchAllIdentityRecords<T>(
  accessToken: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const loadPage = async (page: number): Promise<{ data: T[]; totalPages: number }> => {
    const response = await fetch(`/api/v1/identities/workspace?page=${page}&limit=100`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
    if (!response.ok) throw new Error(`Could not load identity records (HTTP ${response.status}).`);

    const payload = (await response.json()) as {
      data?: T[];
      meta?: { totalPages?: number };
    };
    if (!Array.isArray(payload.data) || !Number.isInteger(payload.meta?.totalPages)) {
      throw new Error("Invalid identity records response.");
    }
    return { data: payload.data, totalPages: payload.meta!.totalPages! };
  };

  const first = await loadPage(1);
  const records = [...first.data];
  for (let start = 2; start <= first.totalPages; start += 5) {
    const pages = Array.from(
      { length: Math.min(5, first.totalPages - start + 1) },
      (_, index) => start + index,
    );
    const results = await Promise.all(pages.map(loadPage));
    for (const result of results) records.push(...result.data);
  }
  return records;
}
