import {Injector, NgModule} from '@angular/core';
import {createCustomElement} from '@angular/elements';
import {BrowserModule} from '@angular/platform-browser';
import {UpgradeModule} from '@angular/upgrade/static';
import {LegacyCardFacade} from './legacy-card.facade';
import {OwnerBadgeViewComponent} from './owner-badge-view.component';
import {PanelComponent} from './panel.component';

// Registers the design system's Angular Element and bootstraps AngularJS in one ngDoBootstrap.
@NgModule({
  imports: [BrowserModule, UpgradeModule],
  declarations: [OwnerBadgeViewComponent, LegacyCardFacade, PanelComponent],
})
export class AppModule {
  constructor(
    private upgrade: UpgradeModule,
    private injector: Injector,
  ) {}

  ngDoBootstrap() {
    customElements.define(
      'owner-badge',
      createCustomElement(OwnerBadgeViewComponent, {injector: this.injector}),
    );

    this.upgrade.bootstrap(document.body, ['docsApp']);
  }
}
