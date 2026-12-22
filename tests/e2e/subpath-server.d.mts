export function startServer(): Promise<{ origin: string; app: string; stop: () => Promise<void> }>;
