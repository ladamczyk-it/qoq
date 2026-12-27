import { describe, expect, it, vi } from 'vitest';

import { signup } from './signup.js';

const deps = (existing: string[] = []) => {
  const emails = new Set(existing);

  return {
    users: {
      has: async (email: string) => emails.has(email),
      add: vi.fn(async (email: string) => void emails.add(email)),
    },
    mailer: { send: vi.fn(async () => undefined) },
  };
};

describe('signup', () => {
  it('returns 201 and sends the welcome email', async () => {
    const { users, mailer } = deps();

    await expect(signup('a@example.com', { users, mailer })).resolves.toEqual({ status: 201 });
    expect(mailer.send).toHaveBeenCalledWith('a@example.com', 'welcome');
  });

  it('sends nothing for a duplicate signup', async () => {
    const { users, mailer } = deps(['a@example.com']);

    await signup('a@example.com', { users, mailer });

    expect(mailer.send).not.toHaveBeenCalled();
  });
});
