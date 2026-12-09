import {Component, input} from '@angular/core';

// The migrated panel. It renders the document's title and the legacy chip. The owner's name is
// never bound here, or anywhere else in the application.
@Component({
  selector: 'doc-panel',
  standalone: false,
  template: `
    @if (doc(); as d) {
      <div class="card">
        <span class="title">{{ d.title }}</span>
        <owner-chip></owner-chip>
      </div>
    }
  `,
})
export class DocPanelComponent {
  doc = input<{id: string; title: string} | undefined>(undefined);
}
