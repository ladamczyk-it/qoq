export interface IUsers {
  has(email: string): Promise<boolean>;
  add(email: string): Promise<void>;
}

export interface IMailer {
  send(to: string, template: string): Promise<void>;
}

export const signup = async (
  email: string,
  { users, mailer }: { users: IUsers; mailer: IMailer }
): Promise<{ status: number }> => {
  if (await users.has(email)) {
    return { status: 409 };
  }

  await users.add(email);
  await mailer.send(email, 'welcome');

  return { status: 201 };
};
