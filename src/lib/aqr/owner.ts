const OWNER_EMAIL = "jesusmariogonz@gmail.com";

export function isOwner(email: string | undefined | null): boolean {
  return email === OWNER_EMAIL;
}
