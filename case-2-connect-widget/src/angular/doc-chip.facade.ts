import {Directive, ElementRef, Injector} from '@angular/core';
import {UpgradeComponent} from '@angular/upgrade/static';

// The facade from the upgrade guide, so Angular can render the legacy chip.
@Directive({
  selector: 'doc-chip',
  standalone: false,
})
export class DocChipFacade extends UpgradeComponent {
  constructor(elementRef: ElementRef, injector: Injector) {
    super('docChip', elementRef, injector);
  }
}
