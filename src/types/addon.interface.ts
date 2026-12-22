export type Base = "react" | "next";
export type Category = "auth" | "database" | "styling" | "routing" | "tooling";

export interface Addon {
  id: string;
  label: string;
  category: Category;
  bases?: Base[];
  requires?: string[];
  conflicts?: string[];
  env?: string[];
  deps: Record<string, string>;
  devDeps: Record<string, string>;
}
