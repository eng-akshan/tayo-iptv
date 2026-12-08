import { isAbsolute, relative } from "path";
export function pathInside(root: string, candidate: string) {
  const rel = relative(root, candidate);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}
