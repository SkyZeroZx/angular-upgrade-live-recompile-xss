// Hybrid app bootstrapped with UpgradeModule, as in the upgrade guide.
import 'zone.js';
import {provideZoneChangeDetection} from '@angular/core';
import {platformBrowser} from '@angular/platform-browser';
import {downgradeComponent, downgradeInjectable} from '@angular/upgrade/static';
import {AppModule} from './angular/app.module';
import {DocService} from './angular/doc.service';
import {PanelComponent} from './angular/panel.component';
import {labPage} from './legacy/lab-page.component';
import {legacyCard} from './legacy/legacy-card.component';
import {ownerLine} from './legacy/owner-line.component';

declare const angular: any;

angular
  .module('docsApp', [])
  .factory('docService', downgradeInjectable(DocService) as any)
  .directive('panelNg', downgradeComponent({component: PanelComponent}))
  .component('labPage', labPage)
  .component('legacyCard', legacyCard)
  .component('ownerLine', ownerLine);

platformBrowser().bootstrapModule(AppModule, {
  applicationProviders: [provideZoneChangeDetection()],
});
