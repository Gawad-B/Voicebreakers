/** Lets a frame be drawn. The timeout covers a tab that is not drawing. */
export function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, 100);
    requestAnimationFrame(() => window.setTimeout(() => {
      window.clearTimeout(timer);
      resolve();
    }, 0));
  });
}
