export function startServer(base?: string): Promise<{
  origin: string;
  app: string;
  requests: { pathname: string; status: number }[];
  files: () => Promise<string[]>;
  override: (name: string, body: string) => void;
  stop: () => Promise<void>;
}>;
