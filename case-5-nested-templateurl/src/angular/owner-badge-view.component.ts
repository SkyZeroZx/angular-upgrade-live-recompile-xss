import {Component, inject} from '@angular/core';
import {DocService} from './doc.service';

// The design system's badge, registered as the <owner-badge> custom element in app.module.ts.
// Plain interpolation, nothing else.
@Component({
  selector: 'owner-badge-view',
  standalone: false,
  template: `{{ docs.doc()?.owner }}`,
})
export class OwnerBadgeViewComponent {
  docs = inject(DocService);
}
