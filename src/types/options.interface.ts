import { Base } from "../registry.js";
export interface Options {
  name: string;
  base: Base;
  addons: string[];
  install: boolean;
  git: boolean;
}
