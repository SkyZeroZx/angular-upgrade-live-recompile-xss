import {NgModule} from '@angular/core';
import {BrowserModule} from '@angular/platform-browser';
import {UpgradeModule} from '@angular/upgrade/static';
import {OwnerChipFacade} from './owner-chip.facade';
import {OwnerFieldComponent} from './owner-field.component';

@NgModule({
  imports: [BrowserModule, UpgradeModule],
  declarations: [OwnerChipFacade, OwnerFieldComponent],
})
export class AppModule {
  constructor(private upgrade: UpgradeModule) {}

  ngDoBootstrap() {
    this.upgrade.bootstrap(document.body, ['taskApp']);
  }
}
