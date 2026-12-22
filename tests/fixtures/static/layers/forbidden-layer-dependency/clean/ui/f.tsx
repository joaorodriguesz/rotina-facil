import { render } from 'preact';
import { store } from '../app/store';
import type { Item } from '../domain/model';
import type { Parsed } from '../interpreter/parse';
export const f = (i: Item, p: Parsed) => render(store, i, p);
