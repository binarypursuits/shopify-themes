// Describe the module exports for TypeScript

declare module '*.html' {
  /**
   * The full text of the html file as a JavaScript string.
   */
  const content: string;
  export default content;
}

declare module '*.html?raw' {
  const content: string;
  export default content;
}