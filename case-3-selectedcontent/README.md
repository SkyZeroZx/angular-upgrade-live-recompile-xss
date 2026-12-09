# Case 3: `<selectedcontent>`, no application JavaScript

Same window as cases 1 and 2, but the writer is the browser. The app adds no JavaScript beyond
loading its data: no custom element, no `innerHTML`, no library.

A customizable `<select>` copies the selected `<option>`'s content into `<selectedcontent>` as soon
as that element is connected. The legacy chip that the new field reuses contains exactly that
element:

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

The option labels are rendered with `{{ u.name }}`, so they are escaped text. The task selects its
owner, and one change-detection pass later the chip appears.

## Run

With `node backend.mjs` running from the repo root:

```bash
npm install
npm start
```

http://localhost:4303/ alerts `localhost` twice on load, without anyone touching the select. The
control is at http://localhost:4303/twin.html.

## Measured

`@angular/upgrade` 22.3.2, AngularJS 1.8.3, Chrome 156.0.8078.79 headless, three loads per row (the
same counts as on Chrome 158.0.8127.89):

| Page                                | Alerts | `<selectedcontent>` holds            |
| ----------------------------------- | ------ | ------------------------------------ |
| hybrid, stored value                | 2      | nothing (the expression ran)         |
| control, same value, same selection | 0      | `{{constructor.constructor('…')()}}` |
| hybrid, `BENIGN=1`                  | 0      | `Mallory`                            |

```bash
node tools/check.mjs --url http://localhost:4303 --text selectedcontent --text select --reps 3 --settle 3000
node tools/check.mjs --url http://localhost:4303/twin.html --text selectedcontent --reps 3 --settle 3000
```

In every row the `<select>` itself shows the labels as text: `Ada Lovelace`, then the literal
`{{constructor…}}`. The only difference is what happens to the copy the browser makes.

## Requirements

- Customizable `<select>`. On Chrome 156.0.8078.79 `window.HTMLSelectedContentElement` exists and the
  copy happens without any CSS (`appearance: base-select` is not needed). A browser without
  customizable `<select>` can't run this case. Only Chrome was tested.
- The attacker's option has to be the selected one when the chip is created. That holds if their row
  is first, or if the selection was applied in an earlier change-detection pass, as in this app.
  Selecting in the same pass with the attacker second gives 0.

## Not what PR #72235 fixed

PR #72235 (GHSA-xv7p-c2jx-4fj7) changed only how `downgradeComponent()` compiles a downgraded host's
content. The downgraded `<owner-field>` here has no content; the `<selectedcontent>` is in the
template of an upgraded component, and the sink is
[`UpgradeHelper.compileHtml`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L253-L256),
reached from `UpgradeComponent.ngOnInit`. `upgrade_helper.ts` is byte-identical in 22.3.0, 22.3.2
and `main`, so the fix doesn't change this case.

## Files

- `src/legacy/owner-chip.component.ts`: the legacy chip, one native element in a static template
- `src/angular/owner-field.component.ts`: the migrated field with the customizable select
- `src/angular/owner-chip.facade.ts`: the facade from the upgrade guide
- `src/legacy/task-page.component.ts`: the legacy page
- `public/twin.html`: the pure AngularJS control
