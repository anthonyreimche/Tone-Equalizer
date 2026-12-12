// Vite's import.meta.glob, as the tests use it: every matching file's default
// export, read when the test loads.
interface ImportMeta {
  glob<T>(pattern: string, options: { eager: true; import: "default" }): Record<string, T>;
}
