export function startServer(): Promise<{
  origin: string;
  app: string;
  override: (name: string, body: string) => void;
  stop: () => Promise<void>;
}>;
