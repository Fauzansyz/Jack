export interface GenerateResult {
  target: string;
  added: Record<string, string[]>; // addon id -> file yang ditambahkan (relatif)
}
