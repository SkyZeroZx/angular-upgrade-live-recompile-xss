import {Component, input} from '@angular/core';

// The migrated list: the name first, then the legacy chip.
@Component({
  selector: 'row-list',
  standalone: false,
  template: `
    @for (u of rows(); track $index) {
      <div class="row">
        <span class="owner">{{ u.name }}</span>
        <doc-chip></doc-chip>
      </div>
    }
  `,
})
export class RowListComponent {
  rows = input<{id: string; name: string}[]>([]);
}
