import {NgModule} from '@angular/core';
import {BrowserModule} from '@angular/platform-browser';
import {UpgradeModule} from '@angular/upgrade/static';
import {DocChipFacade} from './doc-chip.facade';
import {RowListComponent} from './row-list.component';

// The default hybrid setup from the upgrade guide: UpgradeModule bootstraps AngularJS.
@NgModule({
  imports: [BrowserModule, UpgradeModule],
  declarations: [DocChipFacade, RowListComponent],
})
export class AppModule {
  constructor(private upgrade: UpgradeModule) {}

  ngDoBootstrap() {
    this.upgrade.bootstrap(document.body, ['teamApp']);
  }
}
