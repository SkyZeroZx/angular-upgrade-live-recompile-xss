# Case 1: an Angular Element inside an upgraded legacy template

Both halves of this chain are Angular code. `@angular/elements` renders the escaped value into the
DOM, and `@angular/upgrade` hands that DOM to AngularJS's `$compile`.

The legacy card is a static template that uses the design system's badge:

```ts
export const legacyCard = {
  template: '<span class="card">Owner: <owner-badge></owner-badge></span>',
};
```

`<owner-badge>` is a plain Angular component, registered with `createCustomElement()` in the same
`ngDoBootstrap` that bootstraps AngularJS:

```ts
@Component({selector: 'owner-badge-view', standalone: false, template: `{{ docs.doc()?.owner }}`})
export class OwnerBadgeViewComponent {
  docs = inject(DocService);
}
```

The migrated panel shows the card inside `@if (doc())`, through the facade from the upgrade guide
(`LegacyCardFacade extends UpgradeComponent`). The legacy page loads the document with `$http` and
publishes the owner to `DocService`, which it gets through `downgradeInjectable()`.

## Run

With `node backend.mjs` running from the repo root:

```bash
npm install
npm start
```

http://localhost:4301/ alerts `localhost` five times on load, with no interaction, and the card reads
`Owner:` with nothing after it. The pure AngularJS control is at http://localhost:4301/twin.html.

## Measured

`@angular/upgrade` 22.3.2, AngularJS 1.8.3, Chrome 156.0.8078.79 headless, three loads per row (the
same counts as on Chrome 158.0.8127.89):

| Page                        | Alerts | Card shows                                  |
| --------------------------- | ------ | ------------------------------------------- |
| hybrid, stored value        | 5      | `Owner:`                                    |
| control, stored value       | 0      | `Owner: {{constructor.constructor('…')()}}` |
| hybrid, `BENIGN=1` backend  | 0      | `Owner: Mallory`                            |
| control, `BENIGN=1` backend | 0      | `Owner: Mallory`                            |

```bash
node tools/check.mjs --url http://localhost:4301           --text .card --reps 3
node tools/check.mjs --url http://localhost:4301/twin.html --text .card --reps 3
```

The control has the same page shape, the same value and the same late `$http` data. The control page
has no bundler, so in place of the Angular Element it uses a plain custom element that also renders
its text when it's connected. It shows the value as text and never runs it.

## Why

`compileHtml` assigns the card's template to the facade's host, which is already in the document (see
the [root README](../README.md)). That connects `<owner-badge>`, and `@angular/elements` renders on
connect: `connect()` calls `initializeComponent()`, which ends in a synchronous `detectChanges()`
([`component-factory-strategy.ts`](https://github.com/angular/angular/blob/v22.3.2/packages/elements/src/component-factory-strategy.ts)).
So by the time the next line runs, the escaped owner is a text node in the host, and `$compile` reads
it as template source.

In the control the card is inside an `ng-if`, so AngularJS keeps that markup as a detached template
and writes the card's template into it only when it compiles it (`applyDirectivesToNode`,
`$compileNode.html(directiveValue)`, `angular.js` 1.8.3 line 10495), before the linked copy is
inserted. The badge isn't connected while AngularJS compiles it, so there is nothing to interpolate
yet.

## Files

- `src/index.html`: the page, without `ng-app`; `UpgradeModule` bootstraps AngularJS
- `src/main.ts`: the AngularJS module, `downgradeInjectable()` and `downgradeComponent()`
- `src/angular/app.module.ts`: registers the Angular Element and bootstraps AngularJS
- `src/angular/doc.service.ts`: the service both sides share
- `src/angular/owner-badge-view.component.ts`: the badge, plain interpolation
- `src/angular/legacy-card.facade.ts`: the facade from the upgrade guide
- `src/angular/panel.component.ts`: the migrated panel, `@if (doc())`
- `src/legacy/legacy-card.component.ts`: the legacy card, a static template
- `src/legacy/lab-page.component.ts`: the legacy page, loads the document
- `public/twin.html`: the pure AngularJS control
