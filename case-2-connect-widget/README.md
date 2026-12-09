# Case 2: a vanilla light-DOM widget that renders on connect

Same window as case 1, different writer: a plain web component instead of Angular Elements. The
widget needs no shared state, no cache, no `fetch`, no `document` read and no binding on the facade
host. It reads the row it sits in:

```ts
customElements.define(
  'copy-owner',
  class extends HTMLElement {
    connectedCallback() {
      const name = this.closest('.row')?.querySelector('.owner')?.textContent ?? '';
      this.textContent = `Copy ${name}`;
      this.onclick = () => navigator.clipboard?.writeText(name);
    }
  },
);
```

It's a copy button that labels itself with what it copies. The legacy chip that uses it is a static
template, `<span class="chip"><copy-owner></copy-owner></span>`, and the migrated list puts the name
before the chip:

```ts
@Component({
  selector: 'row-list',
  template: `
    @for (u of rows(); track $index) {
      <div class="row">
        <span class="owner">{{ u.name }}</span>
        <doc-chip></doc-chip>
      </div>
    }
  `,
})
export class RowListComponent {
  rows = input<{id: string; name: string}[]>([]);
}
```

## Run

With `node backend.mjs` running from the repo root:

```bash
npm install
npm start
```

http://localhost:4302/ alerts `localhost` five times on load. Ada's row reads `Copy Ada Lovelace`.
Mallory's row shows the stored text as the name and a button that just says `Copy`, because the
expression ran and printed nothing. The control is at http://localhost:4302/twin.html.

## Measured

`@angular/upgrade` 22.3.2, AngularJS 1.8.3, Chrome 156.0.8078.79 headless, three loads per row (the
same counts as on Chrome 158.0.8127.89):

| Page                  | Alerts | Mallory's row                                    |
| --------------------- | ------ | ------------------------------------------------ |
| hybrid, stored value  | 5      | `{{constructor.constructor('…')()}}` then `Copy` |
| control, stored value | 0      | `{{constructor…}}` then `Copy {{u.name}}`        |
| hybrid, `BENIGN=1`    | 0      | `Mallory` then `Copy Mallory`                    |

```bash
node tools/check.mjs --url http://localhost:4302           --text ".row:nth-of-type(2)" --reps 3
node tools/check.mjs --url http://localhost:4302/twin.html --text ".row:nth-of-type(2)" --reps 3
```

The control's button text is the mechanism. Pure AngularJS prints `Copy {{u.name}}`, the
uninterpolated literal, because it compiles the `ng-repeat` template on detached nodes before
interpolation fills in the name. The hybrid prints `Copy Ada Lovelace`: it read text Angular had
already rendered. Both pages show the `.owner` name as plain text; what differs is what happens to
the widget's copy of it.

## Why

During the update pass Angular fills the `{{ u.name }}` text node before it gets to the `<doc-chip>`
after it, because pre-order hooks run as the template function advances past each node. So when
`DocChipFacade.ngOnInit` runs
[`compileHtml`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L253-L256),
the name is already on the page:

1. the `innerHTML` assignment connects `copy-owner`;
2. `connectedCallback` copies the rendered name into the button;
3. the next line compiles `this.element.childNodes`, button text included.

The widget reads the row around it instead of taking an input, which is less common than the
writers in cases 1 and 4, but it only uses `textContent`. Any light-DOM web component that renders
page data on connect does the same; Vue's `defineCustomElement(..., {shadowRoot: false})` and
`preact-custom-element` also render on connect. Libraries whose first render lands a microtask or a
request later (Lit, Stencil, FAST, Svelte) are not carriers *in this template*, because the compile
has already run by then. They can be when the legacy template reveals the widget with an `ng-if`,
which keeps that subtree uncompiled for as long as the condition is false. `ng-repeat` and
`ng-switch-when` keep their subtree the same way. This repo reproduces Lit under `ng-if`:
[`case-4-async-widget`](../case-4-async-widget/).

## Files

- `src/design-system/copy-owner.ts`: the widget, vanilla, light DOM
- `src/legacy/doc-chip.component.ts`: the legacy chip, a static template
- `src/legacy/team-page.component.ts`: the legacy page, loads the directory
- `src/angular/row-list.component.ts`: the migrated list
- `src/angular/doc-chip.facade.ts`: the facade from the upgrade guide
- `public/twin.html`: the pure AngularJS control
