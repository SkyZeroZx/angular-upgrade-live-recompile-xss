# Case 5: `<selectedcontent>`, the browser writes

Here nothing in the app writes into the chip. A customizable `<select>` copies the selected option into
`<selectedcontent>` as soon as that element is connected, and the legacy chip that the new field reuses is just that element:

```ts
export const ownerChip = {
  template: '<span class="chip"><selectedcontent></selectedcontent></span>',
};
```

```ts
@Component({
  selector: 'owner-field',
  template: `
    <label>
      Owner
      <select (change)="ownerId.set($any($event.target).value)">
        <button>
          @if (showChip()) { <owner-chip></owner-chip> }
        </button>
        @for (u of users(); track u.id) {
          <option [value]="u.id" [selected]="u.id === ownerId()">{{ u.name }}</option>
        }
      </select>
    </label>
  `,
})
export class OwnerFieldComponent { /* loads /api/users, then /api/task.json, then shows the chip */ }
```

The option labels are `{{ u.name }}`. The task selects its owner and a moment later the chip is shown, so the copy the
browser makes is in the facade's element when the next line compiles.

## Steps

Start the backend from the repo root (`node backend.mjs`), then:

```
npm install
npm start
```

Open http://localhost:4305/. The alert shows up twice on load, without touching the select. `<selectedcontent>` ends
up empty because the expression ran, while the select itself shows the labels as text.

The AngularJS only version at http://localhost:4305/twin.html has the same select, chip and selection, and there
`<selectedcontent>` shows the stored text. With `BENIGN=1 node backend.mjs` the hybrid shows `Mallory`.

It needs a browser with customizable `<select>` (`window.HTMLSelectedContentElement`). On Chrome 156 the copy happens
without any CSS, `appearance: base-select` is not needed. The attacker's option has to be the selected one when the
chip is created, so their row is first or the selection was applied earlier, like here. Selecting in the same change
detection pass with the attacker second gives 0.

```bash
node tools/check.mjs --url http://localhost:4305 --text selectedcontent --text select --reps 3 --settle 3000
node tools/check.mjs --url http://localhost:4305/twin.html --text selectedcontent --reps 3 --settle 3000
```

## Files

- `src/legacy/owner-chip.component.ts`: the legacy chip, one native element in a static template
- `src/angular/owner-field.component.ts`: the migrated field with the customizable select
- `src/angular/owner-chip.facade.ts`: the facade
- `src/legacy/task-page.component.ts`: the legacy page
- `public/twin.html`: the AngularJS only version
