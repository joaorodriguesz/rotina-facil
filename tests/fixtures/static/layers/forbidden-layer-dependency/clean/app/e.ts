import { Item } from '../domain/model';
import { parse } from '../interpreter/parse';
import { repo } from '../persistence/repo';
import { clock } from '../platform/clock';
import { preact } from 'preact';
export const e = [Item, parse, repo, clock, preact];
