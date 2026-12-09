import {Component, input} from '@angular/core';

// The migrated panel: shows the legacy card once the document has loaded.
@Component({
  selector: 'panel-ng',
  standalone: false,
  template: `
    @if (doc()) {
      <legacy-card></legacy-card>
    }
  `,
})
export class PanelComponent {
  doc = input<{id?: string; title?: string} | null>(null);
}
