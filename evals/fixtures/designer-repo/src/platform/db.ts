export const db = {
  find: async <T>(table: string, id: string): Promise<T | null> => {
    const response = await fetch(`http://db.internal/${table}/${id}`);

    return response.ok ? ((await response.json()) as T) : null;
  },
  update: async <T>(table: string, id: string, patch: Partial<T>): Promise<void> => {
    await fetch(`http://db.internal/${table}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
};
