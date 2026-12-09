import {NgModule} from '@angular/core';
import {BrowserModule} from '@angular/platform-browser';
import {UpgradeModule} from '@angular/upgrade/static';
import {DocPanelComponent} from './doc-panel.component';
import {OwnerChipFacade} from './owner-chip.facade';

// The default hybrid setup from the upgrade guide: UpgradeModule bootstraps AngularJS.
@NgModule({
  imports: [BrowserModule, UpgradeModule],
  declarations: [OwnerChipFacade, DocPanelComponent],
})
export class AppModule {
  constructor(private upgrade: UpgradeModule) {}

  ngDoBootstrap() {
    this.upgrade.bootstrap(document.body, ['docsApp']);
  }
}
