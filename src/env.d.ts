/// <reference types="vite-plus/client" />

declare module "*.pegjs" {
  const parser: {
    parse(input: string): any;
    SyntaxError: typeof Error;
  };
  export default parser;
}
