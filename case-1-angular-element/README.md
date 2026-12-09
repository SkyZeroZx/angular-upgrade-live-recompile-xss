# Case 1: Angular Element in the legacy card

A hybrid app bootstrapped with `UpgradeModule`, the default setup in the upgrade guide. The design system's owner badge
is a plain Angular component, registered with `createCustomElement()` in the same `ngDoBootstrap` that bootstraps
AngularJS:

```ts
@Component({selector: 'owner-badge-view', standalone: false, template: `{{ docs.doc()?.owner }}`})
export class OwnerBadgeViewComponent {
  docs = inject(DocService);
}
```

The legacy card uses it in a static template:

```ts
export const legacyCard = {
  template: '<span class="card">Owner: <owner-badge></owner-badge></span>',
};
```

The legacy page loads the document with `$http` and gives the owner to `DocService`, which it gets with
`downgradeInjectable()`. Then the migrated panel shows the card with `@if (doc())`, through a facade from the upgrade
guide. When the facade writes the card's template, `<owner-badge>` connects, Angular Elements renders the owner right
away (`initializeComponent()` ends in `detectChanges()`), and the next line compiles it. Both parts are Angular code.

## Steps

Start the backend from the repo root (`node backend.mjs`), then:

```
npm install
npm start
```

Open http://localhost:4301/. The alert shows up 5 times as soon as the page loads, without clicking anything, and the
card reads `Owner:` with nothing after it because the expression already ran.

The AngularJS only version is at http://localhost:4301/twin.html. Same page and data, with a plain custom element that
also renders the owner when it connects. There the card shows `Owner: {{constructor.constructor('…')()}}` and nothing
runs, because AngularJS writes the card's template into the detached `ng-if` template and compiles it there, before the
badge is connected. With `BENIGN=1 node backend.mjs` both pages show `Owner: Mallory`.

```bash
node tools/check.mjs --url http://localhost:4301           --text .card --reps 3
node tools/check.mjs --url http://localhost:4301/twin.html --text .card --reps 3
```

## Files

- `src/index.html`: the page and angular.min.js, without `ng-app`
- `src/main.ts`: the AngularJS module, `downgradeInjectable()` and `downgradeComponent()`
- `src/angular/app.module.ts`: registers the Angular Element and bootstraps AngularJS
- `src/angular/doc.service.ts`: the service both sides share
- `src/angular/owner-badge-view.component.ts`: the badge, a plain interpolation
- `src/angular/legacy-card.facade.ts`: the facade
- `src/angular/panel.component.ts`: the migrated panel, `@if (doc())`
- `src/legacy/legacy-card.component.ts`: the legacy card, a static template
- `src/legacy/lab-page.component.ts`: the legacy page, loads the document
- `public/twin.html`: the AngularJS only version
