import {Injectable, signal} from '@angular/core';

export interface Doc {
  owner: string;
}

// Shared with the legacy page through downgradeInjectable(); the page writes the owner into it.
@Injectable({providedIn: 'root'})
export class DocService {
  readonly doc = signal<Doc | null>(null);
}
