import {Directive, ElementRef, Injector} from '@angular/core';
import {UpgradeComponent} from '@angular/upgrade/static';

// The facade from the upgrade guide ("Using AngularJS Component Directives from Angular Code").
@Directive({
  selector: 'legacy-card',
  standalone: false,
})
export class LegacyCardFacade extends UpgradeComponent {
  constructor(elementRef: ElementRef, injector: Injector) {
    super('legacyCard', elementRef, injector);
  }
}
