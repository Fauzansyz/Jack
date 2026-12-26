import { Base } from "../registry.js";
export interface Options {
  name: string;
  base: Base;
  addons: string[];
  install: boolean;
  git: boolean;
  dir?: string; // folder tujuan (default = name). "." = folder saat ini
  overwrite?: boolean; // kosongkan folder tujuan kalau tidak kosong (.git dipertahankan)
  onStep?: (message: string) => void; // progres, mis. untuk spinner
}
