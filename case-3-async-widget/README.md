# Case 3: Lit badge that renders after its own request

Cases 1, 4 and 5 need a writer that renders while the template is inserted. This one renders later, when its own `fetch`
resolves, and it still gets compiled, because the legacy chip shows it with an `ng-if`.

The badge reads nothing from the page. It fetches the record it shows and renders it in light DOM:

```ts
export class OwnerBadge extends LitElement {
  static override properties = {owner: {state: true}};
  declare owner: string;

  override createRenderRoot() {
    return this; // light DOM instead of a shadow root
  }

  override connectedCallback() {
    super.connectedCallback();
    this.owner = '';
    fetch('http://localhost:3003/api/doc.json')
      .then((res) => res.json())
      .then((doc) => (this.owner = doc.name))
      .catch(() => {});
  }

  override render() {
    return html`Owner: ${this.owner}`;
  }
}
```

The legacy chip shows it once it has loaded the task it is for:

```ts
export const ownerChip = {
  template: '<span class="chip" ng-if="$ctrl.task"><owner-badge></owner-badge></span>',
  controller: [
    '$http',
    function (this: any, $http: any) {
      this.$onInit = () => {
        $http.get('http://localhost:3003/api/task.json').then((res: any) => (this.task = res.data));
      };
    },
  ],
};
```

Nothing in the app renders the owner's name. The legacy page passes the document to the migrated panel, and the panel
only shows its title and the chip.

`ngIf` is `transclude: 'element'`, so `$compile` takes the span out, keeps it as the template and only compiles it on
the first transclusion. The span was parsed in the page, so the badge was already connected and sent its request. That
request comes back first and Lit renders the name into the stored span. Then the chip's task arrives, `ngIf` compiles
the span, and the name is compiled with it.

## Steps

This case has its own API, on port 3003:

```
node api.mjs
npm install
npm start
```

Open http://localhost:4303/. The alert shows up 6 times on load. The badge shows `Owner: Owner: {{constructor…}}`, the
first `Owner:` is the copy AngularJS compiled, where the expression ran, and the second is the badge rendering again in
the linked copy, because Lit doesn't reuse nodes it didn't create. With `BENIGN=1 node api.mjs` it shows
`Owner: Mallory` twice for the same reason.

The AngularJS only version at http://localhost:4303/twin.html runs the same chip with the same `ng-if`, with a plain
element that also renders after its own request. It shows `Owner: {{constructor…}}` and nothing runs, since AngularJS
compiles the template while it is detached and the badge only connects after.

What matters is that the `ng-if` is still false when the facade compiles. Each of these changes one file:

- without the `ng-if`, `<span class="chip"><owner-badge></owner-badge></span>` in `src/legacy/owner-chip.component.ts`:
  0 alerts;
- with `ng-if="true"`: 0 alerts;
- with the plain element from `public/twin.html` in `src/design-system/owner-badge.ts` instead of Lit: 6 alerts, and the
  badge shows exactly the same text as the AngularJS only page.

```bash
node tools/check.mjs --url http://localhost:4303           --text .card --reps 3 --settle 3000
node tools/check.mjs --url http://localhost:4303/twin.html --text .card --reps 3 --settle 3000
```

## Files

- `api.mjs`: the API for this case, on port 3003
- `src/design-system/owner-badge.ts`: the badge, Lit, light DOM, fetches its own record
- `src/legacy/owner-chip.component.ts`: the legacy chip, a static template with an `ng-if`
- `src/legacy/doc-page.component.ts`: the legacy page, loads the document
- `src/angular/doc-panel.component.ts`: the migrated panel
- `src/angular/owner-chip.facade.ts`: the facade
- `src/angular/app.module.ts`: the hybrid setup from the upgrade guide
- `public/twin.html`: the AngularJS only version
