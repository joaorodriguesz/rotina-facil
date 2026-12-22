// import { repo } from '../persistence/repo';  (comentário: não conta)
import { calendar } from './time/calendar';
import type { Model } from '../domain/model';
export const note = "import { x } from '../ui/x'"; // texto numa string: não conta
export const a = [calendar, note] as unknown as Model;
