// Hybrid app bootstrapped with UpgradeModule, as in the upgrade guide.
import 'zone.js';
import {provideZoneChangeDetection} from '@angular/core';
import {platformBrowser} from '@angular/platform-browser';
import {downgradeComponent} from '@angular/upgrade/static';
import './design-system/owner-badge';
import {AppModule} from './angular/app.module';
import {DocPanelComponent} from './angular/doc-panel.component';
import {docPage} from './legacy/doc-page.component';
import {ownerChip} from './legacy/owner-chip.component';

declare const angular: any;

angular
  .module('docsApp', [])
  .directive('docPanel', downgradeComponent({component: DocPanelComponent}))
  .component('docPage', docPage)
  .component('ownerChip', ownerChip);

platformBrowser().bootstrapModule(AppModule, {
  applicationProviders: [provideZoneChangeDetection()],
});
