// Describe the module exports for TypeScript

declare module '*.css' {
  /**
   * The full text of the css file as a JavaScript string.
   */
  const content: string;
  export default content;
}

declare module '*.css?inline' {
  const content: string;
  export default content;
}