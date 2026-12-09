// Hybrid app bootstrapped with UpgradeModule, as in the upgrade guide.
import 'zone.js';
import {provideZoneChangeDetection} from '@angular/core';
import {platformBrowser} from '@angular/platform-browser';
import {downgradeComponent} from '@angular/upgrade/static';
import './design-system/copy-owner';
import {AppModule} from './angular/app.module';
import {RowListComponent} from './angular/row-list.component';
import {docChip} from './legacy/doc-chip.component';
import {teamPage} from './legacy/team-page.component';

declare const angular: any;

angular
  .module('teamApp', [])
  .directive('rowList', downgradeComponent({component: RowListComponent}))
  .component('teamPage', teamPage)
  .component('docChip', docChip);

platformBrowser().bootstrapModule(AppModule, {
  applicationProviders: [provideZoneChangeDetection()],
});
