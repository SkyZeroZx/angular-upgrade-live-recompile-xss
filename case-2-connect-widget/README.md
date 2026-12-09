# Case 2: copy button that renders when it connects

Same setup as case 1, but the writer is a plain web component from the design system: a copy button that labels itself
with what it copies, read from the row it sits in. No shared state, no `fetch` and no binding on the facade.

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

The legacy chip is a static template, `<span class="chip"><copy-owner></copy-owner></span>`, and the migrated list
shows the name before it:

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

Angular fills `{{ u.name }}` before it initializes the facade that comes after it in the row. So when the facade writes
the chip's template, the button copies the name Angular already rendered, and the next line compiles it.

## Steps

Start the backend from the repo root (`node backend.mjs`), then:

```
npm install
npm start
```

Open http://localhost:4302/. The alert shows up 5 times on load. Ada's row reads `Copy Ada Lovelace`. Mallory's row
shows the stored text as the name and a button that only says `Copy`, because the expression ran.

The AngularJS only version at http://localhost:4302/twin.html uses the same button with `ng-repeat`. There the button
says `Copy {{u.name}}`, AngularJS compiles the row before it fills in the name, so the button copies the template text
and nothing compiles it again. With `BENIGN=1 node backend.mjs` the hybrid shows `Copy Mallory`.

Lit, Stencil and other libraries that render a microtask or a request later are too late in this template. Under an
`ng-if` they are not, see case 4.

```bash
node tools/check.mjs --url http://localhost:4302           --text ".row:nth-of-type(2)" --reps 3
node tools/check.mjs --url http://localhost:4302/twin.html --text ".row:nth-of-type(2)" --reps 3
```

## Files

- `src/design-system/copy-owner.ts`: the button, vanilla, light DOM
- `src/legacy/doc-chip.component.ts`: the legacy chip, a static template
- `src/legacy/team-page.component.ts`: the legacy page, loads the directory
- `src/angular/row-list.component.ts`: the migrated list
- `src/angular/doc-chip.facade.ts`: the facade
- `public/twin.html`: the AngularJS only version
