export interface GenerateResult {
  target: string;
  added: Record<string, string[]>; // addon id -> file yang ditambahkan (relatif)
  skippedScripts: string[]; // script addon yang dilewati karena namanya sudah dipakai base
  installFailed: boolean;
  installError?: string; // beberapa baris terakhir output npm kalau install gagal
  gitFailed: boolean;
}
