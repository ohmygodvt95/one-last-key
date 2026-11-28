// Images are bundled by Vite in the apps; this package only needs their type.
declare module '*.webp' {
  const url: string;
  export default url;
}
