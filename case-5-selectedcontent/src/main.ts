// Hybrid app bootstrapped with UpgradeModule, as in the upgrade guide.
import 'zone.js';
import {provideZoneChangeDetection} from '@angular/core';
import {platformBrowser} from '@angular/platform-browser';
import {downgradeComponent} from '@angular/upgrade/static';
import {AppModule} from './angular/app.module';
import {OwnerFieldComponent} from './angular/owner-field.component';
import {ownerChip} from './legacy/owner-chip.component';
import {taskPage} from './legacy/task-page.component';

declare const angular: any;

angular
  .module('taskApp', [])
  .directive('ownerField', downgradeComponent({component: OwnerFieldComponent}))
  .component('taskPage', taskPage)
  .component('ownerChip', ownerChip);

platformBrowser().bootstrapModule(AppModule, {
  applicationProviders: [provideZoneChangeDetection()],
});
