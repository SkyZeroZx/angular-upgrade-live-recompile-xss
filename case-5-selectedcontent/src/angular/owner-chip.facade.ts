import {Directive, ElementRef, Injector} from '@angular/core';
import {UpgradeComponent} from '@angular/upgrade/static';

// The facade from the upgrade guide, so the new Angular field can reuse the legacy chip.
@Directive({
  selector: 'owner-chip',
  standalone: false,
})
export class OwnerChipFacade extends UpgradeComponent {
  constructor(elementRef: ElementRef, injector: Injector) {
    super('ownerChip', elementRef, injector);
  }
}
